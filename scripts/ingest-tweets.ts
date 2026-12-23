import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();

import fs from "fs";
import path from "path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { GoogleGenAI } from "@google/genai";
import { extractTags } from "../src/lib/tags";

const DATA_DIR = path.resolve(process.cwd(), "data");
const BATCH_SIZE = 50;
const BATCH_DELAY_MS = 2000;
const EXISTING_IDS_PAGE_SIZE = 1000;
const EMBEDDING_MODEL = "gemini-embedding-001";
const EMBEDDING_DIMENSIONS = 768;

interface ApifyTweet {
  type?: string;
  id?: string | number;
  id_str?: string;
  tweet_id?: string;
  text?: string;
  fullText?: string;
  full_text?: string;
  createdAt?: string;
  created_at?: string;
  likeCount?: number;
  favorite_count?: number;
  likes_count?: number;
  retweetCount?: number;
  replyCount?: number;
  quoteCount?: number;
  isRetweet?: boolean;
  retweeted?: boolean;
  retweetedStatus?: unknown;
  retweeted_status?: unknown;
  isReply?: boolean;
  inReplyToId?: string | null;
  inReplyToStatusId?: string | null;
  in_reply_to_status_id?: string | null;
  in_reply_to_status_id_str?: string | null;
  inReplyToUserId?: string | null;
  inReplyToUsername?: string | null;
  author?: {
    id?: string;
    username?: string;
    userName?: string;
    name?: string;
  };
}

interface CleanTweet {
  tweet_id: string;
  content: string;
  tweeted_at: string | null;
  likes_count: number;
  tags: string[];
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
}

function stripUrls(text: string): string {
  return text.replace(/https?:\/\/\S+/gi, "").replace(/\s+/g, " ").trim();
}

function parseDateSafe(raw?: string): string | null {
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function loadTweetsFromDataDir(dir: string): { files: string[]; records: ApifyTweet[] } {
  if (!fs.existsSync(dir)) {
    throw new Error(`Directory not found: ${dir}`);
  }

  const files = fs
    .readdirSync(dir)
    .filter((file) => file.toLowerCase().endsWith(".json"))
    .sort()
    .map((file) => path.join(dir, file));

  if (files.length === 0) {
    throw new Error(`No .json files found in ${dir}`);
  }

  const records: ApifyTweet[] = [];

  for (const filePath of files) {
    const rawContent = fs.readFileSync(filePath, "utf-8");
    const parsedJson = JSON.parse(rawContent) as
      | ApifyTweet[]
      | { tweets?: ApifyTweet[]; data?: ApifyTweet[]; items?: ApifyTweet[] };

    const list: ApifyTweet[] = Array.isArray(parsedJson)
      ? parsedJson
      : Array.isArray(parsedJson.tweets)
        ? parsedJson.tweets
        : Array.isArray(parsedJson.data)
          ? parsedJson.data
          : Array.isArray(parsedJson.items)
            ? parsedJson.items
            : [];

    console.log(
      `  Loaded ${list.length} records from ${path.relative(process.cwd(), filePath)}`
    );
    records.push(...list);
  }

  return { files, records };
}

function normalizeApifyTweet(raw: ApifyTweet): CleanTweet | null {
  // Skip non-tweet Apify status/error records if present
  if (raw.type && raw.type !== "tweet") {
    return null;
  }

  // Filter strictly to tweets authored by @JofraArcher (Apify exports can include
  // quoted tweets from other accounts alongside Jofra's timeline).
  const authorHandle = raw.author?.userName ?? raw.author?.username;
  if (authorHandle && authorHandle.toLowerCase() !== "jofraarcher") {
    return null;
  }

  const idRaw = raw.id_str ?? raw.id ?? raw.tweet_id;
  if (idRaw === undefined || idRaw === null) return null;
  const tweetId = String(idRaw).trim();
  if (!/^\d+$/.test(tweetId)) return null;

  const textRaw = raw.fullText ?? raw.full_text ?? raw.text ?? "";
  const content = decodeHtmlEntities(textRaw).replace(/\s+/g, " ").trim();
  if (!content) return null;

  // Filter out retweets
  if (
    raw.isRetweet === true ||
    Boolean(raw.retweetedStatus) ||
    Boolean(raw.retweeted_status) ||
    /^RT\s+@/i.test(content)
  ) {
    return null;
  }

  // Filter out true replies.
  // Note: Apify exports include explicit `isReply: false` for public mention tweets
  // like "@Eoin16 happy retirement legend", so we only drop "@"-prefixed tweets
  // when `isReply` is missing/undefined.
  const hasReplyMetadata =
    Boolean(raw.inReplyToId) ||
    Boolean(raw.inReplyToStatusId) ||
    Boolean(raw.in_reply_to_status_id) ||
    Boolean(raw.in_reply_to_status_id_str) ||
    Boolean(raw.inReplyToUserId) ||
    Boolean(raw.inReplyToUsername);

  if (
    raw.isReply === true ||
    hasReplyMetadata ||
    (raw.isReply === undefined && content.startsWith("@"))
  ) {
    return null;
  }

  // Filter out empty or link-only tweets
  const textWithoutUrls = stripUrls(content);
  if (textWithoutUrls.length < 2) {
    return null;
  }

  const likesRaw = raw.likeCount ?? raw.favorite_count ?? raw.likes_count ?? 0;
  const likesCount = Number.isFinite(Number(likesRaw))
    ? Math.max(0, Math.round(Number(likesRaw)))
    : 0;

  return {
    tweet_id: tweetId,
    content,
    tweeted_at: parseDateSafe(raw.createdAt ?? raw.created_at),
    likes_count: likesCount,
    tags: extractTags(textWithoutUrls),
  };
}

async function embedBatchWithRetry(
  ai: GoogleGenAI,
  texts: string[],
  attempt = 1
): Promise<number[][]> {
  try {
    const response = await ai.models.embedContent({
      model: EMBEDDING_MODEL,
      contents: texts,
      config: {
        outputDimensionality: EMBEDDING_DIMENSIONS,
        taskType: "RETRIEVAL_DOCUMENT",
      },
    });

    const embeddings = response.embeddings;
    if (!embeddings || embeddings.length !== texts.length) {
      throw new Error(
        `Expected ${texts.length} embeddings, received ${embeddings?.length ?? 0}`
      );
    }

    return embeddings.map((item, idx) => {
      const vals = item.values;
      if (!vals || vals.length !== EMBEDDING_DIMENSIONS) {
        throw new Error(
          `Embedding at index ${idx} has invalid dimension ${vals?.length ?? 0}`
        );
      }
      return vals;
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const isRateLimit =
      msg.includes("429") ||
      msg.toLowerCase().includes("quota") ||
      msg.toLowerCase().includes("resource_exhausted") ||
      msg.toLowerCase().includes("rate");

    if (isRateLimit && attempt <= 5) {
      const waitMs = Math.min(60_000, 5_000 * attempt * attempt);
      console.warn(
        `Rate limited (attempt ${attempt}/5). Waiting ${waitMs / 1000}s before retrying...`
      );
      await sleep(waitMs);
      return embedBatchWithRetry(ai, texts, attempt + 1);
    }

    throw err;
  }
}

async function fetchExistingTweetIds(
  supabase: SupabaseClient
): Promise<Set<string>> {
  const existingIds = new Set<string>();
  let from = 0;

  while (true) {
    const to = from + EXISTING_IDS_PAGE_SIZE - 1;
    const { data, error } = await supabase
      .from("tweets")
      .select("tweet_id")
      .range(from, to);

    if (error) {
      throw new Error(
        `Failed fetching existing tweet_ids (range ${from}-${to}): ${error.message}`
      );
    }

    if (!data || data.length === 0) {
      break;
    }

    for (const row of data) {
      if (row.tweet_id !== undefined && row.tweet_id !== null) {
        existingIds.add(String(row.tweet_id));
      }
    }

    if (data.length < EXISTING_IDS_PAGE_SIZE) {
      break;
    }

    from += EXISTING_IDS_PAGE_SIZE;
  }

  return existingIds;
}

async function main() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseSecret = process.env.SUPABASE_SECRET_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;

  if (!supabaseUrl || !supabaseSecret || !geminiKey) {
    throw new Error(
      "Missing required env vars in .env.local: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY, GEMINI_API_KEY"
    );
  }

  const supabase = createClient(supabaseUrl, supabaseSecret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // 1. Fetch all existing tweet_ids from Supabase (paginated by 1,000)
  console.log("Fetching existing tweet_ids from Supabase...");
  const existingTweetIds = await fetchExistingTweetIds(supabase);
  console.log(
    `Found ${existingTweetIds.size} existing tweet(s) already in Supabase.`
  );

  // 2. Read and merge all .json files in data/
  console.log(`Scanning ${DATA_DIR} for Apify JSON exports...`);
  const { files, records: rawTweets } = loadTweetsFromDataDir(DATA_DIR);
  console.log(
    `Merged ${rawTweets.length} total raw records across ${files.length} file(s).`
  );

  const byId = new Map<string, CleanTweet>();
  const seenTexts = new Set<string>();
  let droppedFilter = 0;
  let droppedDuplicateId = 0;
  let droppedDuplicateText = 0;

  for (const raw of rawTweets) {
    const clean = normalizeApifyTweet(raw);
    if (!clean) {
      droppedFilter++;
      continue;
    }

    if (byId.has(clean.tweet_id)) {
      // Keep the record with higher likes_count if duplicated across exports
      const existing = byId.get(clean.tweet_id)!;
      if (clean.likes_count > existing.likes_count) {
        byId.set(clean.tweet_id, clean);
      }
      droppedDuplicateId++;
      continue;
    }

    const textKey = stripUrls(clean.content).toLowerCase();
    if (seenTexts.has(textKey)) {
      droppedDuplicateText++;
      continue;
    }

    seenTexts.add(textKey);
    byId.set(clean.tweet_id, clean);
  }

  const uniqueLocalTweets = Array.from(byId.values());

  // 3. Filter out any tweet_id that already exists in Supabase
  const cleanedTweets = uniqueLocalTweets.filter(
    (tweet) => !existingTweetIds.has(tweet.tweet_id)
  );
  const skippedExisting = uniqueLocalTweets.length - cleanedTweets.length;

  console.log(
    `Local unique tweets: ${uniqueLocalTweets.length} ` +
      `(dropped ${droppedFilter} RTs/replies/empty/link-only, ` +
      `${droppedDuplicateId} duplicate IDs, ${droppedDuplicateText} duplicate texts).`
  );
  console.log(
    `Skipped ${skippedExisting} existing tweet(s) already in Supabase; ` +
      `${cleanedTweets.length} new tweet(s) to embed and upsert.`
  );

  if (cleanedTweets.length === 0) {
    console.log("Nothing new to ingest — skipping Gemini embeddings.");
    return;
  }

  const ai = new GoogleGenAI({ apiKey: geminiKey });

  const totalBatches = Math.ceil(cleanedTweets.length / BATCH_SIZE);
  let upsertedTotal = 0;

  for (let i = 0; i < cleanedTweets.length; i += BATCH_SIZE) {
    const batchIndex = Math.floor(i / BATCH_SIZE) + 1;
    const batch = cleanedTweets.slice(i, i + BATCH_SIZE);
    const textsForEmbedding = batch.map((t) => stripUrls(t.content));

    console.log(
      `[Batch ${batchIndex}/${totalBatches}] Embedding ${batch.length} tweets...`
    );

    const vectors = await embedBatchWithRetry(ai, textsForEmbedding);

    const payload = batch.map((tweet, idx) => ({
      tweet_id: tweet.tweet_id,
      content: tweet.content,
      tweeted_at: tweet.tweeted_at,
      likes_count: tweet.likes_count,
      tags: tweet.tags,
      embedding: vectors[idx],
    }));

    const { error } = await supabase
      .from("tweets")
      .upsert(payload, { onConflict: "tweet_id" });

    if (error) {
      throw new Error(`Supabase upsert failed on batch ${batchIndex}: ${error.message}`);
    }

    upsertedTotal += batch.length;
    console.log(
      `[Batch ${batchIndex}/${totalBatches}] Upserted ${upsertedTotal}/${cleanedTweets.length} tweets.`
    );

    if (i + BATCH_SIZE < cleanedTweets.length) {
      await sleep(BATCH_DELAY_MS);
    }
  }

  console.log(`Done! Successfully ingested ${upsertedTotal} tweets into Supabase.`);
}

main().catch((err) => {
  console.error("Ingestion failed:", err);
  process.exit(1);
});
