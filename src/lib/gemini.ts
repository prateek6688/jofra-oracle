import { GoogleGenAI } from "@google/genai";

let cachedClient: GoogleGenAI | null = null;

export const EMBEDDING_MODEL = "gemini-embedding-001";
export const GENERATION_MODEL = "gemini-3.5-flash-lite";
export const EMBEDDING_DIMENSIONS = 768;

export function getGeminiClient(): GoogleGenAI {
  if (cachedClient) return cachedClient;
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Missing GEMINI_API_KEY environment variable");
  }
  cachedClient = new GoogleGenAI({ apiKey });
  return cachedClient;
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("```")) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
  }
  return trimmed;
}

function parseJsonSafe<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(stripJsonFences(raw)) as T;
  } catch {
    return fallback;
  }
}

/**
 * Generates a single 768-dim embedding vector using gemini-embedding-001.
 */
export async function embedText(
  text: string,
  taskType: "RETRIEVAL_QUERY" | "RETRIEVAL_DOCUMENT" = "RETRIEVAL_QUERY"
): Promise<number[]> {
  const ai = getGeminiClient();
  const response = await ai.models.embedContent({
    model: EMBEDDING_MODEL,
    contents: text,
    config: {
      outputDimensionality: EMBEDDING_DIMENSIONS,
      taskType,
    },
  });

  const values = response.embeddings?.[0]?.values;
  if (!values || values.length !== EMBEDDING_DIMENSIONS) {
    throw new Error(
      `Unexpected embedding length: got ${values?.length ?? 0}, expected ${EMBEDDING_DIMENSIONS}`
    );
  }
  return values;
}

/**
 * Generates 768-dim embeddings for a batch of texts (up to 50 per batch recommended).
 */
export async function embedBatch(
  texts: string[],
  taskType: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY" = "RETRIEVAL_DOCUMENT"
): Promise<number[][]> {
  if (texts.length === 0) return [];
  const ai = getGeminiClient();

  const response = await ai.models.embedContent({
    model: EMBEDDING_MODEL,
    contents: texts,
    config: {
      outputDimensionality: EMBEDDING_DIMENSIONS,
      taskType,
    },
  });

  const embeddings = response.embeddings;
  if (!embeddings || embeddings.length !== texts.length) {
    throw new Error(
      `Batch embedding count mismatch: got ${embeddings?.length ?? 0}, expected ${texts.length}`
    );
  }

  return embeddings.map((e, idx) => {
    const values = e.values;
    if (!values || values.length !== EMBEDDING_DIMENSIONS) {
      throw new Error(
        `Invalid embedding at index ${idx}: length ${values?.length ?? 0}`
      );
    }
    return values;
  });
}

/**
 * Translates a formal cricket prompt or structured situation into casual,
 * short Jofra Archer-style phrasing for better vector similarity search.
 */
export async function expandToJofraPhrasing(input: string): Promise<string> {
  const ai = getGeminiClient();
  const prompt = `You know Jofra Archer's iconic 2013-2018 Twitter style: ultra-short, deadpan, casual Barbadian/cricket-fan slang, dry reactions, one-liners like "Finch goes", "2 for 10 :/", "rain again", "umpire blind", "3 weeks at home isn't enough", "I'm going back to sleep", "safe flight", "scripted".

Translate the following cricket moment into 2-3 short, casual Jofra-style search phrases (plain text, separated by " | ", max 25 words total, no quotes, no commentary):

Moment: ${input}`;

  const response = await ai.models.generateContent({
    model: GENERATION_MODEL,
    contents: prompt,
    config: {
      temperature: 0.7,
      maxOutputTokens: 80,
    },
  });

  const text = response.text?.trim();
  return text && text.length > 0 ? text : input;
}

export interface ArticleAnalysisResult {
  importance_score: number;
  is_duplicate_story: boolean;
  jofra_search_phrases: string;
  filter_tags: string[];
}

/**
 * Scores a fresh cricket RSS article, checks if it duplicates a recent headline,
 * and produces Jofra-style search phrases for pgvector matching.
 */
export async function analyzeRssArticle(params: {
  headline: string;
  summary: string;
  sourceName: string;
  recentHeadlines: string[];
}): Promise<ArticleAnalysisResult> {
  const ai = getGeminiClient();
  const recentList =
    params.recentHeadlines.length > 0
      ? params.recentHeadlines.map((h, i) => `${i + 1}. ${h}`).join("\n")
      : "(none yet)";

  const prompt = `You are the editor of "Jofra Oracle", matching breaking cricket news to Jofra Archer's eerily prophetic old tweets.

Analyze this new article:
Source: ${params.sourceName}
Headline: ${params.headline}
Summary: ${params.summary || "N/A"}

Recent headlines already published in the last 24h:
${recentList}

Return ONLY valid JSON with this exact shape:
{
  "importance_score": <integer 1-10; 9-10 for huge international matches, World Cup, Ashes, major collapses, Virat/Rohit/Dhoni/IPL blockbusters; 5-7 for standard series news; 1-4 for minor domestic previews>,
  "is_duplicate_story": <boolean; true if this covers essentially the exact same match event or breaking story as one of the recent headlines>,
  "jofra_search_phrases": "<2-3 short casual Jofra Archer-style tweet fragments separated by ' | ', max 25 words>",
  "filter_tags": [<0 to 2 matching tags from: "rain","collapse","umpire","kohli","rohit","dhoni","smith","bumrah","ipl","injury","catch","sleep","script","worldcup">]
}`;

  const response = await ai.models.generateContent({
    model: GENERATION_MODEL,
    contents: prompt,
    config: {
      temperature: 0.3,
      responseMimeType: "application/json",
    },
  });

  const fallback: ArticleAnalysisResult = {
    importance_score: 5,
    is_duplicate_story: false,
    jofra_search_phrases: params.headline,
    filter_tags: [],
  };

  const parsed = parseJsonSafe<Partial<ArticleAnalysisResult>>(
    response.text ?? "",
    fallback
  );

  const clampedScore = Math.max(
    1,
    Math.min(10, Math.round(Number(parsed.importance_score) || 5))
  );

  const allowedTags = new Set([
    "rain",
    "collapse",
    "umpire",
    "kohli",
    "rohit",
    "dhoni",
    "smith",
    "bumrah",
    "ipl",
    "injury",
    "catch",
    "sleep",
    "script",
    "worldcup",
  ]);

  const filterTags = Array.isArray(parsed.filter_tags)
    ? parsed.filter_tags
        .filter((t): t is string => typeof t === "string" && allowedTags.has(t))
        .slice(0, 2)
    : [];

  return {
    importance_score: clampedScore,
    is_duplicate_story: Boolean(parsed.is_duplicate_story),
    jofra_search_phrases:
      typeof parsed.jofra_search_phrases === "string" &&
      parsed.jofra_search_phrases.trim().length > 0
        ? parsed.jofra_search_phrases.trim()
        : params.headline,
    filter_tags: filterTags,
  };
}

export interface CuratedMatchResult {
  best_tweet_id: string;
  runner_up_tweet_ids: string[];
  match_caption: string;
}

/**
 * Picks the funniest/most uncanny Jofra tweet + 2 runner-ups and writes a
 * witty 1-line Cricket-Twitter caption.
 */
export async function pickFunniestTweetMatch(params: {
  headline: string;
  summary: string;
  candidates: Array<{
    tweet_id: string;
    content: string;
    tweeted_at: string | null;
  }>;
}): Promise<CuratedMatchResult> {
  const { candidates } = params;
  if (candidates.length === 0) {
    throw new Error("No candidate tweets available for curation");
  }

  const fallback: CuratedMatchResult = {
    best_tweet_id: candidates[0].tweet_id,
    runner_up_tweet_ids: candidates.slice(1, 3).map((c) => c.tweet_id),
    match_caption: "Jofra really saw this coming years ago.",
  };

  if (candidates.length === 1) {
    return fallback;
  }

  const ai = getGeminiClient();
  const formattedCandidates = candidates
    .map(
      (c, i) =>
        `${i + 1}. ID=${c.tweet_id} (${c.tweeted_at ? c.tweeted_at.slice(0, 10) : "archive"}): "${c.content.replace(/\s+/g, " ")}"`
    )
    .join("\n");

  const prompt = `You are the meme curator for "Jofra Oracle" (Cricket Twitter account famous for matching breaking news to Jofra Archer's eerie old tweets).

News headline: ${params.headline}
Summary: ${params.summary || "N/A"}

Candidate Jofra Archer tweets:
${formattedCandidates}

Pick the SINGLE funniest, most uncanny "prophecy" match as best_tweet_id, and 2 distinct runner_up_tweet_ids from the list above.
Write a crisp, witty 1-line match_caption (max 16 words, punchy Cricket Twitter tone, no hashtags).

Return ONLY valid JSON:
{
  "best_tweet_id": "<exact ID from list>",
  "runner_up_tweet_ids": ["<ID>", "<ID>"],
  "match_caption": "<witty 1-liner>"
}`;

  const response = await ai.models.generateContent({
    model: GENERATION_MODEL,
    contents: prompt,
    config: {
      temperature: 0.7,
      responseMimeType: "application/json",
    },
  });

  const parsed = parseJsonSafe<Partial<CuratedMatchResult>>(
    response.text ?? "",
    fallback
  );

  const validIds = new Set(candidates.map((c) => c.tweet_id));
  const bestId =
    parsed.best_tweet_id && validIds.has(parsed.best_tweet_id)
      ? parsed.best_tweet_id
      : candidates[0].tweet_id;

  const runnerUps: string[] = [];
  if (Array.isArray(parsed.runner_up_tweet_ids)) {
    for (const id of parsed.runner_up_tweet_ids) {
      if (id !== bestId && validIds.has(id) && !runnerUps.includes(id)) {
        runnerUps.push(id);
      }
      if (runnerUps.length === 2) break;
    }
  }
  // Top up runner-ups if needed
  for (const c of candidates) {
    if (runnerUps.length >= 2) break;
    if (c.tweet_id !== bestId && !runnerUps.includes(c.tweet_id)) {
      runnerUps.push(c.tweet_id);
    }
  }

  return {
    best_tweet_id: bestId,
    runner_up_tweet_ids: runnerUps,
    match_caption:
      typeof parsed.match_caption === "string" && parsed.match_caption.trim()
        ? parsed.match_caption.trim()
        : fallback.match_caption,
  };
}
