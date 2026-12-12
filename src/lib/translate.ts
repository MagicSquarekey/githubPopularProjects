import fs from "node:fs";
import path from "node:path";
import { checkOutboundUrl } from "./ssrf";

/**
 * Title translation to Chinese.
 *
 * Uses Google Translate's public endpoint (no API key). The old `client=gtx`
 * parameter gets rate-limited (429) quickly; `chrome` / `dict-chrome-ex`
 * stay available and are tried in order.
 *
 * Translations are cached on disk so a server restart does not re-translate
 * every headline (that is what previously triggered the 429s). Failures are
 * silent: the caller keeps the original title, so the feed never breaks.
 */

const CACHE_TTL = 30 * 24 * 60 * 60 * 1000;
const CACHE_MAX = 5000;
const CONCURRENCY = 4;
const CJK = /[\u4e00-\u9fff]/;

const CLIENTS = ["chrome", "dict-chrome-ex", "gtx"];
const CACHE_FILE = path.join(
  process.cwd(),
  ".data",
  "title-translations.json"
);

type CacheEntry = { text: string; expiresAt: number };
type CacheMap = Record<string, CacheEntry>;

let cache: CacheMap = {};
let loaded = false;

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

function parseTranslation(data: unknown, original: string): string | null {
  const segments = Array.isArray(data) ? (data[0] as unknown[]) : null;
  if (!Array.isArray(segments)) return null;
  const translated = segments
    .map((seg) => (Array.isArray(seg) && typeof seg[0] === "string" ? seg[0] : ""))
    .join("")
    .trim();
  return !translated || translated === original ? null : translated;
}

async function translateOne(text: string): Promise<string | null> {
  const key = text.trim();
  if (!key) return null;
  loadCache();

  const hit = cache[key];
  if (hit && hit.expiresAt > Date.now()) return hit.text;

  for (const client of CLIENTS) {
    const url = `https://translate.googleapis.com/translate_a/single?client=${client}&sl=auto&tl=zh-CN&dt=t&q=${encodeURIComponent(
      key.slice(0, 450)
    )}`;
    const guard = checkOutboundUrl(url);
    if (!guard.ok) continue;
    try {
      const res = await fetch(url, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
        },
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) continue;
      const translated = parseTranslation(await res.json(), key);
      if (!translated) return null;
      if (Object.keys(cache).length >= CACHE_MAX) {
        const oldest = Object.keys(cache)[0];
        if (oldest) delete cache[oldest];
      }
      cache[key] = { text: translated, expiresAt: Date.now() + CACHE_TTL };
      scheduleSave();
      return translated;
    } catch {
      // Try the next client.
    }
  }
  return null;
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
