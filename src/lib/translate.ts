import { checkOutboundUrl } from "./ssrf";

/**
 * Title translation to Chinese.
 *
 * Uses Google Translate's public gtx endpoint (no API key). Translations are
 * cached in memory for 7 days, so a refresh only translates headlines that
 * were not seen before. Failures are silent: the caller keeps the original
 * title, so the feed never breaks because translation is unavailable.
 */

const CACHE_TTL = 7 * 24 * 60 * 60 * 1000;
const CACHE_MAX = 3000;
const CONCURRENCY = 6;
const CJK = /[\u4e00-\u9fff]/;

const cache = new Map<string, { text: string; expiresAt: number }>();

export function hasChinese(text: string): boolean {
  return CJK.test(text);
}

async function translateOne(text: string): Promise<string | null> {
  const key = text.trim();
  if (!key) return null;

  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.text;

  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=zh-CN&dt=t&q=${encodeURIComponent(
    key.slice(0, 450)
  )}`;
  const guard = checkOutboundUrl(url);
  if (!guard.ok) return null;

  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; githubPopularProjects/1.0)" },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as unknown;
    // Shape: [ [ ["译文","原文",...], ... ], null, "en", ... ]
    const segments = Array.isArray(data) ? (data[0] as unknown[]) : null;
    if (!Array.isArray(segments)) return null;
    const translated = segments
      .map((seg) => (Array.isArray(seg) && typeof seg[0] === "string" ? seg[0] : ""))
      .join("")
      .trim();
    if (!translated || translated === key) return null;

    if (cache.size >= CACHE_MAX) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    cache.set(key, { text: translated, expiresAt: Date.now() + CACHE_TTL });
    return translated;
  } catch {
    return null;
  }
}

async function mapLimit<T>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<void>
): Promise<void> {
  let next = 0;
  const workers = Array.from(
    { length: Math.min(limit, items.length) },
    async () => {
      while (true) {
        const index = next++;
        if (index >= items.length) return;
        await fn(items[index]);
      }
    }
  );
  await Promise.all(workers);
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
