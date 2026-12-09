import * as cheerio from "cheerio";
import { cacheGet, cacheSet } from "./cache";
import { isModelRelated } from "./model-filter";
import { NEWS_SOURCES, type NewsSource } from "./news-sources";
import { checkOutboundUrl } from "./ssrf";
import { addChineseTitles } from "./translate";

export type NewsItem = {
  id: string;
  title: string;
  /** Chinese translation of the title (null when the title is already Chinese). */
  titleZh?: string | null;
  url: string;
  summary: string | null;
  sourceId: string;
  sourceName: string;
  group: string;
  publishedAt: string;
  score?: number | null;
  comments?: number | null;
};

export type NewsSourceStatus = {
  id: string;
  name: string;
  group: string;
  ok: boolean;
  count: number;
  error?: string;
};

export type NewsResult = {
  items: NewsItem[];
  sources: NewsSourceStatus[];
  fetchedAt: string;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const CACHE_TTL = 10 * 60 * 1000;
const CACHE_KEY = "ai-news";
const MAX_ITEMS = 80;
const PER_SOURCE_LIMIT = 12;
const SUMMARY_LIMIT = 240;

function stripHtml(input: string): string {
  return input
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/gi, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function truncate(text: string, limit = SUMMARY_LIMIT): string {
  if (text.length <= limit) return text;
  return `${text.slice(0, limit).trimEnd()}…`;
}

async function fetchText(url: string, timeoutMs = 12_000): Promise<string> {
  const guard = checkOutboundUrl(url);
  if (!guard.ok) throw new Error(guard.reason);
  const res = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (compatible; githubPopularProjects/1.0; +https://github.com/MagicSquarekey/githubPopularProjects)",
      Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, */*",
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

/** Parse RSS 2.0 and Atom feeds into raw items. */
function parseFeed(xml: string, source: NewsSource): NewsItem[] {
  const $ = cheerio.load(xml, { xmlMode: true });
  const items: NewsItem[] = [];
  const push = (
    title: string,
    link: string,
    summary: string,
    dateText: string,
    sourceName?: string
  ) => {
    const t = stripHtml(title);
    if (!t) return;
    const url = link.trim();
    if (!url) return;
    const published = Date.parse(dateText);
    if (!Number.isFinite(published)) return;
    const name = (sourceName || source.name).trim() || source.name;
    const cleanTitle = name && t.endsWith(` - ${name}`) ? t.slice(0, -(name.length + 3)) : t;
    items.push({
      id: `${source.id}:${url}`,
      title: cleanTitle,
      url,
      summary: summary ? truncate(stripHtml(summary)) : null,
      sourceId: source.id,
      sourceName: name,
      group: source.group,
      publishedAt: new Date(published).toISOString(),
    });
  };

  // RSS 2.0
  $("item").each((_, el) => {
    const node = $(el);
    const link =
      node.find("link").first().text() ||
      node.find("guid").first().text();
    const date =
      node.find("pubDate").first().text() ||
      node.find("dc\\:date").first().text() ||
      node.find("date").first().text();
    push(
      node.find("title").first().text(),
      link,
      node.find("description").first().text() || node.find("content\\:encoded").first().text(),
      date,
      node.find("source").first().text()
    );
  });

  // Atom
  if (items.length === 0) {
    $("entry").each((_, el) => {
      const node = $(el);
      const link =
        node.find('link[rel="alternate"]').attr("href") ||
        node.find("link").first().attr("href") ||
        node.find("id").first().text();
      const date =
        node.find("published").first().text() ||
        node.find("updated").first().text();
      push(
        node.find("title").first().text(),
        link || "",
        node.find("summary").first().text() || node.find("content").first().text(),
        date
      );
    });
  }

  return items;
}

async function fetchHackerNews(source: NewsSource, sinceSec: number): Promise<NewsItem[]> {
  const url = `https://hn.algolia.com/api/v1/search_by_date?tags=story&query=${encodeURIComponent(
    source.query ?? "AI"
  )}&numericFilters=created_at_i%3E${sinceSec}&hitsPerPage=30`;
  const guard = checkOutboundUrl(url);
  if (!guard.ok) throw new Error(guard.reason);
  const res = await fetch(url, {
    headers: { "User-Agent": "githubPopularProjects/1.0" },
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = (await res.json()) as {
    hits?: {
      objectID: string;
      title?: string | null;
      url?: string | null;
      created_at_i?: number;
      points?: number | null;
      num_comments?: number | null;
    }[];
  };
  return (json.hits ?? [])
    .filter((h) => h.title && h.created_at_i)
    .map((h) => ({
      id: `${source.id}:${h.objectID}`,
      title: stripHtml(h.title as string),
      url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`,
      summary: null,
      sourceId: source.id,
      sourceName: source.name,
      group: source.group,
      publishedAt: new Date((h.created_at_i as number) * 1000).toISOString(),
      score: h.points ?? null,
      comments: h.num_comments ?? null,
    }));
}

async function fetchReddit(source: NewsSource): Promise<NewsItem[]> {
  const url = `https://www.reddit.com/r/${encodeURIComponent(
    source.subreddit ?? "MachineLearning"
  )}/top.json?t=day&limit=25`;
  const guard = checkOutboundUrl(url);
  if (!guard.ok) throw new Error(guard.reason);
  const res = await fetch(url, {
    headers: {
      "User-Agent": "githubPopularProjects/1.0 (AI news aggregator)",
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = (await res.json()) as {
    data?: {
      children?: {
        data: {
          id: string;
          title: string;
          url?: string;
          permalink?: string;
          selftext?: string;
          created_utc?: number;
          score?: number | null;
          num_comments?: number | null;
          stickied?: boolean;
          over_18?: boolean;
        };
      }[];
    };
  };
  return (json.data?.children ?? [])
    .map((c) => c.data)
    .filter((d) => d.title && d.created_utc && !d.stickied && !d.over_18)
    .map((d) => ({
      id: `${source.id}:${d.id}`,
      title: stripHtml(d.title),
      url: d.url || `https://www.reddit.com${d.permalink ?? ""}`,
      summary: d.selftext ? truncate(stripHtml(d.selftext)) : null,
      sourceId: source.id,
      sourceName: `r/${source.subreddit}`,
      group: source.group,
      publishedAt: new Date((d.created_utc as number) * 1000).toISOString(),
      score: d.score ?? null,
      comments: d.num_comments ?? null,
    }));
}

function normalizeKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/^https?:\/\/(www\.)?/, "")
    .replace(/[?#].*$/, "")
    .replace(/\/+$/, "")
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "");
}

/**
 * Fetch every AI news source, keep only the last 24 hours, de-duplicate
 * (same story often appears in Google News + the original feed), and sort
 * newest first. Cached for 10 minutes to be polite to the sources.
 */
export async function fetchAiNews(force = false): Promise<NewsResult> {
  if (!force) {
    const cached = cacheGet<NewsResult>(CACHE_KEY);
    if (cached) return cached;
  }

  const now = Date.now();
  const since = now - DAY_MS;
  const sinceSec = Math.floor(since / 1000);

  const settled = await Promise.allSettled(
    NEWS_SOURCES.map(async (source) => {
      let items: NewsItem[] = [];
      if (source.kind === "rss" && source.url) {
        items = parseFeed(await fetchText(source.url), source);
      } else if (source.kind === "hn") {
        items = await fetchHackerNews(source, sinceSec);
      } else if (source.kind === "reddit") {
        items = await fetchReddit(source);
      }
      return items.filter((item) => {
        const t = Date.parse(item.publishedAt);
        return (
          Number.isFinite(t) &&
          t >= since &&
          t <= now + 60_000 &&
          isModelRelated(item.title, item.summary)
        );
      });
    })
  );

  const statuses: NewsSourceStatus[] = [];
  const seenUrls = new Set<string>();
  const seenTitles = new Set<string>();
  const merged: NewsItem[] = [];

  settled.forEach((result, index) => {
    const source = NEWS_SOURCES[index];
    if (result.status === "rejected") {
      statuses.push({
        id: source.id,
        name: source.name,
        group: source.group,
        ok: false,
        count: 0,
        error: result.reason instanceof Error ? result.reason.message : String(result.reason),
      });
      return;
    }
    const fresh = result.value
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
      .slice(0, PER_SOURCE_LIMIT);
    statuses.push({
      id: source.id,
      name: source.name,
      group: source.group,
      ok: true,
      count: fresh.length,
    });
    for (const item of fresh) {
      const urlKey = normalizeKey(item.url);
      const titleKey = normalizeKey(item.title);
      if ((urlKey && seenUrls.has(urlKey)) || (titleKey && seenTitles.has(titleKey))) continue;
      if (urlKey) seenUrls.add(urlKey);
      if (titleKey) seenTitles.add(titleKey);
      merged.push(item);
    }
  });

  merged.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  const items = merged.slice(0, MAX_ITEMS);

  // Translate non-Chinese headlines before caching so every response is
  // ready to read in Chinese. Failures leave the original title intact.
  await addChineseTitles(items);

  const result: NewsResult = {
    items,
    sources: statuses,
    fetchedAt: new Date(now).toISOString(),
  };
  cacheSet(CACHE_KEY, result, CACHE_TTL);
  return result;
}
