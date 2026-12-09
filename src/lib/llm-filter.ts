/**
 * LLM relevance filter for AI news.
 *
 * The feed intentionally keeps only large-language-model news. General AI
 * industry stories (data centres, cooling, chip fabs, funding roundups) are
 * dropped unless they also mention a concrete LLM term.
 *
 * Rules:
 *   - a "strong" LLM term (model names, LLM jargon) always keeps the item;
 *   - a "weak" term (e.g. "AI model", "chatbot") keeps it only when the item
 *     has no infrastructure negative term;
 *   - everything else is filtered out.
 */

const STRONG_TERMS: RegExp[] = [
  /\bllms?\b/i,
  /large language model/i,
  /language models?/i,
  /\bgpt(-?\d[\w.]*)?\b/i,
  /chatgpt/i,
  /\bopenai\b/i,
  /\banthropic\b/i,
  /\bclaude\b/i,
  /\bgemini\b/i,
  /\bllama\b/i,
  /\bmistral\b/i,
  /\bqwen\b/i,
  /\bdeepseek\b/i,
  /\bkimi\b/i,
  /\bgrok\b/i,
  /\bperplexity\b/i,
  /\bo[134]\b/i,
  /reasoning models?/i,
  /chatbots?/i,
  /chat bots?/i,
  /ai agents?/i,
  /agentic/i,
  /agent framework/i,
  /\brag\b/i,
  /retrieval[- ]augmented/i,
  /prompt engineering/i,
  /prompt injection/i,
  /system prompt/i,
  /fine[- ]?tun/i,
  /embeddings?/i,
  /\btransformer(s)?\b/i,
  /context window/i,
  /tokeni[sz]er/i,
  /\btokens?\b/i,
  /multimodal/i,
  /foundation models?/i,
  /open[- ]weights?/i,
  /mixture of experts/i,
  /\bmoe\b/i,
  /hallucinat/i,
  /jailbreak/i,
  /\brlhf\b/i,
  /instruction tuning/i,
  /model training/i,
  /model release/i,
  /llmops/i,
  /model context protocol/i,
  /mcp server/i,
  /大模型|大语言模型|语言模型|智能体|提示词|微调|推理模型|多模态|生成式|上下文窗口|词元|幻觉|对齐|开源模型|模型发布|模型训练|对话模型|聊天机器人|千问|通义|文心|豆包|混元|智谱|月之暗面|克劳德|人择/i,
];

const WEAK_TERMS: RegExp[] = [
  /ai models?/i,
  /generative ai/i,
  /\bgen ?ai\b/i,
  /\bcopilot\b/i,
  /\bai assistant/i,
  /\bai coding\b/i,
];

const HARD_NEGATIVE: RegExp[] = [
  /data cent(er|re)/i,
  /数据中心/i,
  /cooling/i,
  /冷却|液冷|机房/i,
  /semiconductor/i,
  /半导体|晶圆|芯片制造|晶圆厂/i,
  /\bchip(s)?\b/i,
  /\bfab\b/i,
  // Non-LLM model domains: image/video generators, AI science, edge AI.
  /image generation|image model|image generator|text[- ]to[- ]image/i,
  /图像生成|图像模型|文生图|绘图|绘画/i,
  /video generation|text[- ]to[- ]video|视频生成/i,
  /drug discovery|抗衰老|药物发现|蛋白质折叠/i,
  /edge ai|边缘计算|edge computing/i,
  /world model|世界模型/i,
];

const SOFT_NEGATIVE: RegExp[] = [
  /\bipo\b|股票|股价|融资|筹资|估值|收购|并购/i,
  /\b(raises?|raised|funding|valuation|acquisition|acquires?)\b/i,
];

export function isLlmRelated(title: string, summary?: string | null): boolean {
  const text = `${title} ${summary ?? ""}`.trim();
  if (!text) return false;

  // Non-LLM topics or business/finance framing in the headline are a hard
  // veto — even if the body mentions a model (e.g. "Nano Banana 3 image
  // model", "Anthropic IPO stock picks").
  if (HARD_NEGATIVE.some((re) => re.test(title))) return false;
  if (SOFT_NEGATIVE.some((re) => re.test(title))) return false;

  if (STRONG_TERMS.some((re) => re.test(text))) return true;
  if (HARD_NEGATIVE.some((re) => re.test(text))) return false;
  if (SOFT_NEGATIVE.some((re) => re.test(text))) return false;
  return WEAK_TERMS.some((re) => re.test(text));
}
