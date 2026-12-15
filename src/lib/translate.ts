import fs from "node:fs";
import path from "node:path";
import { Agent, fetch as undiciFetch } from "undici";
import { checkOutboundUrl } from "./ssrf";

/**
 * Title translation to Chinese.
 *
 * Google's public translate endpoint is tried first (client=chrome, then
 * dict-chrome-ex, then gtx). When Google blocks the IP (302 -> google.com/sorry
 * or 429), we relay the same Google URL through Jina Reader (r.jina.ai), which
 * fetches from its own IP, and finally fall back to MyMemory (direct, no proxy).
 *
 * Translations are persisted to .data/title-translations.json so restarts do
 * not re-translate every headline. Failures are silent: the caller keeps the
 * original title, so the feed never breaks.
 */

const CACHE_TTL = 30 * 24 * 60 * 60 * 1000;
const CACHE_MAX = 5000;
const CONCURRENCY = 3;
const CJK = /[\u4e00-\u9fff]/;

const CLIENTS = ["chrome", "dict-chrome-ex", "gtx"];
const CACHE_FILE = path.join(process.cwd(), ".data", "title-translations.json");

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";

type CacheEntry = { text: string; expiresAt: number };
type CacheMap = Record<string, CacheEntry>;

let cache: CacheMap = {};
let loaded = false;
let directBlockedUntil = 0;
let relayBlockedUntil = 0;

/** Dispatcher that bypasses the global proxy (MyMemory works directly). */
const directAgent = new Agent();

function loadCache(): void {
  if (loaded) return;
  loaded = true;
  try {
    if (fs.existsSync(CACHE_FILE)) {
      cache = JSON.parse(fs.readFileSync(CACHE_FILE, "utf8")) as CacheMap;
    }
  } catch {
    cache = {};
  }
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleSave(): void {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      fs.mkdirSync(path.dirname(CACHE_FILE), { recursive: true });
      const now = Date.now();
      const fresh: CacheMap = {};
      for (const [k, v] of Object.entries(cache)) {
        if (v.expiresAt > now) fresh[k] = v;
      }
      fs.writeFileSync(CACHE_FILE, JSON.stringify(fresh), "utf8");
    } catch {
      // Cache is best-effort; never break the feed over a disk error.
    }
  }, 3000);
}

export function hasChinese(text: string): boolean {
  return CJK.test(text);
}

function parseGooglePayload(data: unknown, original: string): string | null {
  const segments = Array.isArray(data) ? (data[0] as unknown[]) : null;
  if (!Array.isArray(segments)) return null;
  const translated = segments
    .map((seg) => (Array.isArray(seg) && typeof seg[0] === "string" ? seg[0] : ""))
    .join("")
    .trim();
  return !translated || translated === original ? null : translated;
}

function googleUrl(client: string, text: string): string {
  return `https://translate.googleapis.com/translate_a/single?client=${client}&sl=auto&tl=zh-CN&dt=t&q=${encodeURIComponent(
    text.slice(0, 450)
  )}`;
}

/** Direct request to Google Translate. Returns null when blocked/unavailable. */
async function tryDirect(text: string): Promise<string | null> {
  if (Date.now() < directBlockedUntil) return null;
  for (const client of CLIENTS) {
    const url = googleUrl(client, text);
    const guard = checkOutboundUrl(url);
    if (!guard.ok) continue;
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": BROWSER_UA },
        signal: AbortSignal.timeout(6000),
      });
      const finalUrl = res.url || "";
      if (
        res.status === 429 ||
        res.status === 403 ||
        finalUrl.includes("google.com/sorry")
      ) {
        directBlockedUntil = Date.now() + 10 * 60 * 1000;
        return null;
      }
      if (!res.ok) continue;
      const translated = parseGooglePayload(await res.json(), text);
      if (translated) return translated;
    } catch {
      // Try the next client.
    }
  }
  return null;
}

/** Relay the Google Translate URL through Jina Reader (fetches from its IP). */
async function tryRelay(text: string): Promise<string | null> {
  if (Date.now() < relayBlockedUntil) return null;
  for (const client of CLIENTS.slice(0, 2)) {
    const target = `https://r.jina.ai/${googleUrl(client, text)}`;
    const guard = checkOutboundUrl(target);
    if (!guard.ok) continue;
    try {
      const res = await fetch(target, {
        headers: { "User-Agent": BROWSER_UA, Accept: "text/plain" },
        signal: AbortSignal.timeout(15000),
      });
      if (res.status === 429) {
        relayBlockedUntil = Date.now() + 5 * 60 * 1000;
        return null;
      }
      if (!res.ok) continue;
      const body = await res.text();
      const start = body.indexOf("[[[");
      if (start < 0) continue;
      const jsonText = body.slice(start).trim();
      try {
        const translated = parseGooglePayload(JSON.parse(jsonText), text);
        if (translated) return translated;
      } catch {
        // Malformed payload from relay; try next client.
      }
    } catch {
      // Relay failed; try next.
    }
  }
  return null;
}

/** Last resort: MyMemory direct connection (no proxy). */
async function tryMyMemory(text: string): Promise<string | null> {
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
    text.slice(0, 450)
  )}&langpair=en|zh-CN`;
  const guard = checkOutboundUrl(url);
  if (!guard.ok) return null;
  try {
    const res = await undiciFetch(url, {
      headers: { "User-Agent": BROWSER_UA },
      signal: AbortSignal.timeout(8000),
      dispatcher: directAgent,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      responseData?: { translatedText?: string };
    };
    const translated = json.responseData?.translatedText?.trim() ?? "";
    if (!translated || /MYMEMORY WARNING/i.test(translated)) return null;
    if (translated.toLowerCase() === text.trim().toLowerCase()) return null;
    return translated;
  } catch {
    return null;
  }
}

async function translateOne(text: string): Promise<string | null> {
  const key = text.trim();
  if (!key) return null;
  loadCache();

  const hit = cache[key];
  if (hit && hit.expiresAt > Date.now()) return hit.text;

  const translated =
    (await tryDirect(key)) ??
    (await tryRelay(key)) ??
    (await tryMyMemory(key));
  if (!translated) return null;

  if (Object.keys(cache).length >= CACHE_MAX) {
    const oldest = Object.keys(cache)[0];
    if (oldest) delete cache[oldest];
  }
  cache[key] = { text: translated, expiresAt: Date.now() + CACHE_TTL };
  scheduleSave();
  return translated;
}

async function mapLimit<T>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<void>
): Promise<void> {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (true) {
        const index = next++;
        if (index >= items.length) return;
        await fn(items[index]);
      }
    })
  );
}

/** Fill `titleZh` on items whose title is not already Chinese. */
export async function addChineseTitles<
  T extends { title: string; titleZh?: string | null }
>(items: T[]): Promise<void> {
  const targets = items.filter(
    (item) => !hasChinese(item.title) && item.title.trim().length > 1
  );
  await mapLimit(targets, CONCURRENCY, async (item) => {
    const zh = await translateOne(item.title);
    if (zh) item.titleZh = zh;
  });
}
