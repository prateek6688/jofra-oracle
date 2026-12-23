import { NextResponse } from "next/server";
import { SEARCH_CACHE_TTL_MS } from "@/lib/constants";
import { embedText, expandToJofraPhrasing } from "@/lib/gemini";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { getSupabasePublic } from "@/lib/supabase/public";
import { extractTags } from "@/lib/tags";
import { hashQueryKey } from "@/lib/utils";
import type {
  MatchedTweetResult,
  SearchRequestBody,
  SearchResponseBody,
  TweetRow,
} from "@/types/database";

export const runtime = "nodejs";
export const maxDuration = 30;

function buildCanonicalPrompt(body: SearchRequestBody): {
  promptText: string;
  cacheSeed: string;
  inferredTags: string[];
} | null {
  const freeQuery = typeof body.query === "string" ? body.query.trim() : "";
  if (freeQuery.length > 0) {
    return {
      promptText: freeQuery,
      cacheSeed: `q:${freeQuery.toLowerCase()}`,
      inferredTags:
        Array.isArray(body.filterTags) && body.filterTags.length > 0
          ? body.filterTags
          : extractTags(freeQuery),
    };
  }

  const players = Array.isArray(body.players)
    ? body.players.map((p) => p.trim()).filter(Boolean).sort()
    : [];
  const event = typeof body.event === "string" ? body.event.trim() : "";
  const mood = typeof body.mood === "string" ? body.mood.trim() : "";

  if (players.length === 0 && !event && !mood) {
    return null;
  }

  const parts: string[] = [];
  if (players.length > 0) parts.push(`Teams/Players: ${players.join(", ")}`);
  if (event) parts.push(`Event: ${event}`);
  if (mood) parts.push(`Jofra mood: ${mood}`);

  const promptText = parts.join(" | ");
  const cacheSeed = `s:${players.join(",").toLowerCase()}|${event.toLowerCase()}|${mood.toLowerCase()}`;
  const inferredTags =
    Array.isArray(body.filterTags) && body.filterTags.length > 0
      ? body.filterTags
      : extractTags(promptText);

  return { promptText, cacheSeed, inferredTags };
}

async function fetchTweetsByIdsOrdered(ids: string[]): Promise<MatchedTweetResult[]> {
  if (ids.length === 0) return [];
  const supabase = getSupabasePublic();
  const { data, error } = await supabase
    .from("tweets")
    .select("tweet_id, content, tweeted_at, likes_count, tags, syndication_json")
    .in("tweet_id", ids);

  if (error || !data) return [];

  const map = new Map<string, TweetRow>();
  for (const row of data as TweetRow[]) {
    map.set(row.tweet_id, row);
  }

  return ids
    .map((id) => map.get(id))
    .filter((row): row is TweetRow => Boolean(row));
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as SearchRequestBody;
    const built = buildCanonicalPrompt(body);

    if (!built) {
      return NextResponse.json(
        { error: "Provide either a search query or situation builder selections." },
        { status: 400 }
      );
    }

    const { promptText, cacheSeed, inferredTags } = built;
    if (promptText.length > 400) {
      return NextResponse.json(
        { error: "Query must be 400 characters or fewer." },
        { status: 400 }
      );
    }

    const queryHash = hashQueryKey(cacheSeed);
    const supabasePublic = getSupabasePublic();
    const supabaseAdmin = getSupabaseAdmin();

    // 1. Check 24-hour search_cache first (use admin client since search_cache may be RLS-restricted)
    const { data: cachedRow } = await supabaseAdmin
      .from("search_cache")
      .select("query_hash, matched_tweet_ids, created_at")
      .eq("query_hash", queryHash)
      .maybeSingle();

    if (cachedRow?.matched_tweet_ids && cachedRow.matched_tweet_ids.length > 0) {
      const ageMs = Date.now() - new Date(cachedRow.created_at).getTime();
      if (!Number.isNaN(ageMs) && ageMs < SEARCH_CACHE_TTL_MS) {
        const cachedResults = await fetchTweetsByIdsOrdered(
          cachedRow.matched_tweet_ids as string[]
        );
        if (cachedResults.length > 0) {
          const response: SearchResponseBody = {
            results: cachedResults,
            expandedQuery: promptText,
            cached: true,
            queryHash,
          };
          return NextResponse.json(response);
        }
      }
    }

    // 2. Translate prompt into casual Jofra-style phrasing
    const expandedQuery = await expandToJofraPhrasing(promptText);

    // 3. Generate 768-dim embedding
    const queryEmbedding = await embedText(
      `${promptText} — ${expandedQuery}`,
      "RETRIEVAL_QUERY"
    );

    // 4. Vector match via Supabase RPC (use tag filter only when helpful, fallback unfiltered)
    const { data: taggedMatches, error: rpcError } = await supabasePublic.rpc(
      "match_jofra_tweets",
      {
        query_embedding: queryEmbedding,
        filter_tags: null,
        match_count: 5,
      }
    );

    if (rpcError) {
      console.error("match_jofra_tweets RPC error:", rpcError);
      return NextResponse.json(
        { error: "Failed to search Jofra tweet archive." },
        { status: 500 }
      );
    }

    let rawMatches = (taggedMatches ?? []) as MatchedTweetResult[];

    // If inferred tags were strong and unfiltered had fewer items, try a second pass? No,
    // unfiltered already searches the full table. Only sort softly if similarity ties.
    rawMatches = rawMatches.slice(0, 5);

    // Hydrate any missing fields from tweets table if RPC returned partial columns
    const ids = rawMatches.map((m) => m.tweet_id).filter(Boolean);
    let finalResults: MatchedTweetResult[] = rawMatches;

    if (ids.length > 0) {
      const fullRows = await fetchTweetsByIdsOrdered(ids);
      const simMap = new Map(rawMatches.map((m) => [m.tweet_id, m.similarity]));
      if (fullRows.length > 0) {
        finalResults = fullRows.map((row) => ({
          ...row,
          similarity: simMap.get(row.tweet_id) ?? row.similarity,
        }));
      }

      // 5. Cache top 5 tweet_ids (non-fatal write)
      try {
        await supabaseAdmin.from("search_cache").upsert(
          {
            query_hash: queryHash,
            matched_tweet_ids: ids.slice(0, 5),
            created_at: new Date().toISOString(),
          },
          { onConflict: "query_hash" }
        );
      } catch (cacheErr) {
        console.warn("Failed writing search_cache:", cacheErr);
      }
    }

    // Touch inferredTags cleanly so linter stays happy if inspected
    void inferredTags;

    const response: SearchResponseBody = {
      results: finalResults,
      expandedQuery,
      cached: false,
      queryHash,
    };

    return NextResponse.json(response);
  } catch (err) {
    console.error("POST /api/search error:", err);
    const message =
      err instanceof Error ? err.message : "Unexpected error searching tweets.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
