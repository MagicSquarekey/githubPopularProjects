"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale } from "@/components/LocaleProvider";
import type { MessageKey } from "@/lib/i18n";

type NewsItem = {
  id: string;
  title: string;
  url: string;
  summary: string | null;
  sourceId: string;
  sourceName: string;
  group: string;
  publishedAt: string;
  score?: number | null;
  comments?: number | null;
};

type SourceStatus = {
  id: string;
  name: string;
  group: string;
  ok: boolean;
  count: number;
  error?: string;
};

type NewsResponse = {
  items: NewsItem[];
  sources: SourceStatus[];
  fetchedAt: string;
};

const GROUP_KEYS: { value: string; key: MessageKey }[] = [
  { value: "all", key: "newsAll" },
  { value: "media", key: "newsMedia" },
  { value: "official", key: "newsOfficial" },
  { value: "community", key: "newsCommunity" },
  { value: "chinese", key: "newsChinese" },
];

export function NewsFeed() {
  const { t, locale } = useLocale();
  const [data, setData] = useState<NewsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [group, setGroup] = useState("all");

  const load = useCallback(async (fresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/news${fresh ? "?fresh=1" : ""}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? `Request failed (${res.status})`);
        return;
      }
      setData(json as NewsResponse);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  const timeAgo = (iso: string): string => {
    const diff = Date.now() - Date.parse(iso);
    const minutes = Math.max(1, Math.round(diff / 60_000));
    if (minutes < 1) return t("newsJustNow");
    if (minutes < 60) return t("newsMinutesAgo", { n: minutes });
    const hours = Math.round(minutes / 60);
    return t("newsHoursAgo", { n: hours });
  };

  const items = (data?.items ?? []).filter(
    (item) => group === "all" || item.group === group
  );
  const okSources = (data?.sources ?? []).filter((s) => s.ok).length;
  const totalSources = data?.sources.length ?? 0;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
            {t("newsTitle")}
          </h2>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
            {data
              ? `${t("newsSourcesOk", { ok: okSources, total: totalSources })} · ${t(
                  "newsUpdated",
                  { time: timeAgo(data.fetchedAt) }
                )}`
              : t("newsFetching")}
          </p>
        </div>
        <button
          type="button"
          onClick={() => load(true)}
          disabled={loading}
          className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 shadow-sm transition-colors hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800"
        >
          {t("newsRefresh")}
        </button>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-1 rounded-lg border border-gray-200 bg-white p-1 dark:border-gray-800 dark:bg-gray-900">
        {GROUP_KEYS.map((g) => (
          <button
            key={g.value}
            type="button"
            onClick={() => setGroup(g.value)}
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              group === g.value
                ? "bg-blue-600 text-white"
                : "text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800"
            }`}
          >
            {t(g.key)}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900"
            >
              <div className="mb-2 h-3 w-24 animate-pulse rounded bg-gray-200 dark:bg-gray-800" />
              <div className="mb-2 h-4 w-3/4 animate-pulse rounded bg-gray-200 dark:bg-gray-800" />
              <div className="h-3 w-full animate-pulse rounded bg-gray-100 dark:bg-gray-800/60" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center dark:border-red-900 dark:bg-red-950/40">
          <p className="text-sm font-medium text-red-700 dark:text-red-300">{error}</p>
          <button
            type="button"
            onClick={() => load(true)}
            className="mt-3 rounded-lg border border-red-300 px-4 py-1.5 text-sm text-red-700 transition-colors hover:bg-red-100 dark:border-red-800 dark:text-red-300 dark:hover:bg-red-900/40"
          >
            {t("retry")}
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-gray-200 bg-white p-12 text-center dark:border-gray-800 dark:bg-gray-900">
          <p className="text-sm text-gray-500 dark:text-gray-400">{t("newsEmpty")}</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <li
              key={item.id}
              className="rounded-xl border border-gray-200 bg-white p-4 transition-all hover:border-gray-300 hover:shadow-sm dark:border-gray-800 dark:bg-gray-900 dark:hover:border-gray-700"
            >
              <div className="mb-1.5 flex flex-wrap items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
                <span className="rounded-md bg-gray-100 px-2 py-0.5 font-medium text-gray-700 dark:bg-gray-800 dark:text-gray-300">
                  {item.sourceName}
                </span>
                <span>{timeAgo(item.publishedAt)}</span>
                {item.score != null && (
                  <span>{t("newsPoints", { n: item.score })}</span>
                )}
                {item.comments != null && (
                  <span>{t("newsComments", { n: item.comments })}</span>
                )}
              </div>
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block text-sm font-semibold leading-snug text-gray-900 hover:text-blue-600 dark:text-gray-100 dark:hover:text-blue-400"
              >
                {item.title}
              </a>
              {item.summary && (
                <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-gray-600 dark:text-gray-400">
                  {item.summary}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
