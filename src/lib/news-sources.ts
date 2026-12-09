/**
 * AI news sources.
 *
 * All sources are public and key-free. RSS feeds cover tech media and
 * official blogs; Hacker News and Reddit provide community discussion.
 * Each source is fetched independently — a dead or blocked feed only
 * removes itself, never the whole page.
 */

export type NewsSourceKind = "rss" | "hn" | "reddit";
export type NewsGroup = "media" | "official" | "community" | "chinese";

export type NewsSource = {
  id: string;
  name: string;
  kind: NewsSourceKind;
  group: NewsGroup;
  /** RSS/Atom feed URL (kind === "rss"). */
  url?: string;
  /** Hacker News search query (kind === "hn"). */
  query?: string;
  /** Subreddit name without r/ (kind === "reddit"). */
  subreddit?: string;
};

export const NEWS_SOURCES: NewsSource[] = [
  {
    id: "google-news",
    name: "Google News",
    kind: "rss",
    group: "media",
    url: "https://news.google.com/rss/search?q=artificial%20intelligence%20OR%20LLM%20OR%20OpenAI%20when%3A1d&hl=en-US&gl=US&ceid=US%3Aen",
  },
  {
    id: "techcrunch",
    name: "TechCrunch AI",
    kind: "rss",
    group: "media",
    url: "https://techcrunch.com/category/artificial-intelligence/feed/",
  },
  {
    id: "the-verge",
    name: "The Verge AI",
    kind: "rss",
    group: "media",
    url: "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml",
  },
  {
    id: "the-decoder",
    name: "The Decoder",
    kind: "rss",
    group: "media",
    url: "https://the-decoder.com/feed/",
  },
  {
    id: "marktechpost",
    name: "MarkTechPost",
    kind: "rss",
    group: "media",
    url: "https://www.marktechpost.com/feed/",
  },
  {
    id: "mit-tech-review",
    name: "MIT Technology Review",
    kind: "rss",
    group: "media",
    url: "https://www.technologyreview.com/topic/artificial-intelligence/feed",
  },
  {
    id: "openai",
    name: "OpenAI",
    kind: "rss",
    group: "official",
    url: "https://openai.com/news/rss.xml",
  },
  {
    id: "google-ai",
    name: "Google AI Blog",
    kind: "rss",
    group: "official",
    url: "https://blog.google/technology/ai/rss/",
  },
  {
    id: "huggingface",
    name: "Hugging Face",
    kind: "rss",
    group: "official",
    url: "https://huggingface.co/blog/feed.xml",
  },
  {
    id: "qbitai",
    name: "量子位",
    kind: "rss",
    group: "chinese",
    url: "https://www.qbitai.com/feed",
  },
  {
    id: "simon-willison",
    name: "Simon Willison",
    kind: "rss",
    group: "community",
    url: "https://simonwillison.net/atom/everything/",
  },
  {
    id: "hn-ai",
    name: "Hacker News · AI",
    kind: "hn",
    group: "community",
    query: "AI",
  },
  {
    id: "hn-llm",
    name: "Hacker News · LLM",
    kind: "hn",
    group: "community",
    query: "LLM",
  },
  {
    id: "wired-ai",
    name: "Wired AI",
    kind: "rss",
    group: "media",
    url: "https://www.wired.com/feed/tag/ai/latest/rss",
  },
  {
    id: "zdnet-ai",
    name: "ZDNet AI",
    kind: "rss",
    group: "media",
    url: "https://www.zdnet.com/topic/artificial-intelligence/rss.xml",
  },
  {
    id: "siliconangle-ai",
    name: "SiliconANGLE AI",
    kind: "rss",
    group: "media",
    url: "https://siliconangle.com/category/ai/feed/",
  },
  {
    id: "analytics-india",
    name: "Analytics India Magazine",
    kind: "rss",
    group: "media",
    url: "https://analyticsindiamag.com/feed/",
  },
  {
    id: "the-gradient",
    name: "The Gradient",
    kind: "rss",
    group: "media",
    url: "https://thegradient.pub/rss/",
  },
  {
    id: "github-blog-ai",
    name: "GitHub Blog · AI",
    kind: "rss",
    group: "official",
    url: "https://github.blog/ai-and-ml/feed/",
  },
  {
    id: "import-ai",
    name: "Import AI",
    kind: "rss",
    group: "community",
    url: "https://importai.substack.com/feed",
  },
  {
    id: "interconnects",
    name: "Interconnects",
    kind: "rss",
    group: "community",
    url: "https://www.interconnects.ai/feed",
  },
  {
    id: "one-useful-thing",
    name: "One Useful Thing",
    kind: "rss",
    group: "community",
    url: "https://www.oneusefulthing.org/feed",
  },
  {
    id: "latent-space",
    name: "Latent Space",
    kind: "rss",
    group: "community",
    url: "https://www.latent.space/feed",
  },
  {
    id: "tmtpost",
    name: "钛媒体",
    kind: "rss",
    group: "chinese",
    url: "https://www.tmtpost.com/rss",
  },
  {
    id: "infoq-cn",
    name: "InfoQ 中文 · AI",
    kind: "rss",
    group: "chinese",
    url: "https://www.infoq.cn/feed/ai",
  },
];
