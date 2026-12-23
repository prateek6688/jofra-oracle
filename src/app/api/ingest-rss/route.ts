import crypto from "crypto";
import { NextResponse } from "next/server";
import Parser from "rss-parser";
import { MAX_RSS_ARTICLES_PER_RUN, RSS_FEEDS } from "@/lib/constants";
import {
  analyzeRssArticle,
  embedText,
  pickFunniestTweetMatch,
} from "@/lib/gemini";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type { RssIngestSummary, TweetRow } from "@/types/database";

export const runtime = "nodejs";
export const maxDuration = 60;

interface ParsedArticle {
  guid: string;
  sourceName: string;
  url: string;
  headline: string;
  summary: string;
  publishedAt: string;
}

function isAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;

  const authHeader = request.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) return false;

  const provided = authHeader.slice("Bearer ".length).trim();
  const a = Buffer.from(provided);
  const b = Buffer.from(secret);
  if (a.length !== b.length) return false;

  return crypto.timingSafeEqual(a, b);
}

function cleanSnippet(raw?: string): string {
  if (!raw) return "";
  return raw
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 400);
}

export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parser = new Parser({
    timeout: 10_000,
    headers: {
      "User-Agent": "JofraOracleBot/1.0 (+https://vercel.app)",
      Accept: "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
    },
  });

  const supabaseAdmin = getSupabaseAdmin();
  const summary: RssIngestSummary = {
    fetched: 0,
    skippedExisting: 0,
    processed: 0,
    inserted: 0,
    errors: [],
    articles: [],
  };

  // 1. Fetch ESPNcricinfo & BBC Sport Cricket RSS feeds in parallel
  const feedResults = await Promise.allSettled(
    RSS_FEEDS.map(async (feed) => {
      const parsed = await parser.parseURL(feed.url);
      return (parsed.items ?? []).map((item): ParsedArticle | null => {
        const headline = item.title?.trim();
        const url = item.link?.trim();
        const guid = (item.guid || item.id || item.link || "").trim();
        if (!headline || !url || !guid) return null;

        const pubDateRaw = item.isoDate || item.pubDate;
        const parsedDate = pubDateRaw ? new Date(pubDateRaw) : new Date();
        const publishedAt = Number.isNaN(parsedDate.getTime())
          ? new Date().toISOString()
          : parsedDate.toISOString();

        return {
          guid,
          sourceName: feed.name,
          url,
          headline,
          summary: cleanSnippet(item.contentSnippet || item.content),
          publishedAt,
        };
      });
    })
  );

  const allArticles: ParsedArticle[] = [];
  feedResults.forEach((result, idx) => {
    if (result.status === "fulfilled") {
      for (const item of result.value) {
        if (item) allArticles.push(item);
      }
    } else {
      const reason =
        result.reason instanceof Error
          ? result.reason.message
          : String(result.reason);
      summary.errors.push(`${RSS_FEEDS[idx].name}: ${reason}`);
    }
  });

  // Sort newest first & deduplicate within the fetched batch by guid
  const uniqueByGuid = new Map<string, ParsedArticle>();
  for (const article of allArticles.sort(
    (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
  )) {
    if (!uniqueByGuid.has(article.guid)) {
      uniqueByGuid.set(article.guid, article);
    }
  }

  const dedupedArticles = Array.from(uniqueByGuid.values());
  summary.fetched = dedupedArticles.length;

  if (dedupedArticles.length === 0) {
    return NextResponse.json(summary);
  }

  // 2. Filter out articles already stored in news_reactions.article_guid
  const guids = dedupedArticles.map((a) => a.guid);
  const { data: existingRows, error: existingErr } = await supabaseAdmin
    .from("news_reactions")
    .select("article_guid")
    .in("article_guid", guids);

  if (existingErr) {
    return NextResponse.json(
      { error: `Failed checking existing articles: ${existingErr.message}` },
      { status: 500 }
    );
  }

  const existingSet = new Set(
    (existingRows ?? []).map((r) => r.article_guid as string)
  );
  const newArticles = dedupedArticles.filter((a) => !existingSet.has(a.guid));
  summary.skippedExisting = dedupedArticles.length - newArticles.length;

  const toProcess = newArticles.slice(0, MAX_RSS_ARTICLES_PER_RUN);
  if (toProcess.length === 0) {
    return NextResponse.json(summary);
  }

  // Load recent 24h headlines for duplicate story detection
  const sinceIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data: recentRows } = await supabaseAdmin
    .from("news_reactions")
    .select("headline")
    .gte("published_at", sinceIso)
    .order("published_at", { ascending: false })
    .limit(20);

  const recentHeadlines: string[] = (recentRows ?? []).map(
    (r) => r.headline as string
  );

  // 3. Process up to 3 new articles sequentially (gentle on Gemini free tier)
  for (const article of toProcess) {
    summary.processed++;
    try {
      const analysis = await analyzeRssArticle({
        headline: article.headline,
        summary: article.summary,
        sourceName: article.sourceName,
        recentHeadlines,
      });

      const queryEmbedding = await embedText(
        `${article.headline} — ${analysis.jofra_search_phrases}`,
        "RETRIEVAL_QUERY"
      );

      // Try tag-filtered vector search first if Gemini picked tags, then fall back unfiltered
      let candidates: TweetRow[] = [];
      if (analysis.filter_tags.length > 0) {
        const { data: tagged } = await supabaseAdmin.rpc("match_jofra_tweets", {
          query_embedding: queryEmbedding,
          filter_tags: analysis.filter_tags,
          match_count: 8,
        });
        candidates = (tagged ?? []) as TweetRow[];
      }

      if (candidates.length < 3) {
        const { data: unfiltered, error: rpcErr } = await supabaseAdmin.rpc(
          "match_jofra_tweets",
          {
            query_embedding: queryEmbedding,
            filter_tags: null,
            match_count: 8,
          }
        );
        if (rpcErr) throw new Error(`RPC error: ${rpcErr.message}`);
        candidates = (unfiltered ?? []) as TweetRow[];
      }

      if (candidates.length === 0) {
        summary.errors.push(
          `No matching tweets found for "${article.headline}" (is the tweets table populated?)`
        );
        continue;
      }

      const curated = await pickFunniestTweetMatch({
        headline: article.headline,
        summary: article.summary,
        candidates: candidates.map((c) => ({
          tweet_id: c.tweet_id,
          content: c.content,
          tweeted_at: c.tweeted_at,
        })),
      });

      const { error: insertErr } = await supabaseAdmin
        .from("news_reactions")
        .insert({
          article_guid: article.guid,
          source_name: article.sourceName,
          article_url: article.url,
          headline: article.headline,
          summary: article.summary || null,
          published_at: article.publishedAt,
          tweet_id: curated.best_tweet_id,
          runner_up_tweet_ids: curated.runner_up_tweet_ids,
          match_caption: curated.match_caption,
          importance_score: analysis.importance_score,
          upvotes: 0,
          is_duplicate_story: analysis.is_duplicate_story,
        });

      if (insertErr) {
        summary.errors.push(`Insert failed for "${article.headline}": ${insertErr.message}`);
        continue;
      }

      recentHeadlines.unshift(article.headline);
      summary.inserted++;
      summary.articles.push({
        headline: article.headline,
        source_name: article.sourceName,
        tweet_id: curated.best_tweet_id,
        match_caption: curated.match_caption,
        importance_score: analysis.importance_score,
        is_duplicate_story: analysis.is_duplicate_story,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      summary.errors.push(`Failed "${article.headline}": ${msg}`);
    }
  }

  return NextResponse.json(summary);
}
