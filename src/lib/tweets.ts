import { getTweet as getReactTweet } from "react-tweet/api";
import type { SyndicationTweet } from "@/types/database";
import { getSupabaseAdmin } from "./supabase/admin";
import { getSupabasePublic } from "./supabase/public";
import { JOFRA_HANDLE } from "./constants";
import { getTweetUrl } from "./utils";

interface FxTwitterPayload {
  id?: string;
  url?: string;
  text?: string;
  created_at?: string;
  created_timestamp?: number;
  likes?: number;
  retweets?: number;
  reposts?: number;
  replies?: number;
  author?: {
    name?: string;
    screen_name?: string;
    avatar_url?: string;
  };
  media?: {
    photos?: Array<{ url?: string }>;
  };
}

interface FxTwitterResponse {
  code?: number;
  message?: string;
  /** v2 endpoint (/2/status/{id}) returns `status` */
  status?: FxTwitterPayload;
  /** v1 endpoint (/{handle}/status/{id}) returns `tweet` */
  tweet?: FxTwitterPayload;
  author?: FxTwitterPayload["author"];
}

function fromReactTweet(tweet: Awaited<ReturnType<typeof getReactTweet>>): SyndicationTweet | null {
  if (!tweet) return null;
  const mediaUrls =
    tweet.mediaDetails
      ?.map((m) => m.media_url_https)
      .filter((u): u is string => Boolean(u)) ?? [];

  return {
    id: tweet.id_str,
    text: tweet.text,
    created_at: tweet.created_at,
    likes_count: tweet.favorite_count ?? 0,
    replies_count: tweet.conversation_count ?? 0,
    author_name: tweet.user?.name ?? "Jofra Archer",
    author_handle: tweet.user?.screen_name ?? JOFRA_HANDLE,
    avatar_url: tweet.user?.profile_image_url_https,
    url: getTweetUrl(tweet.id_str, tweet.user?.screen_name ?? JOFRA_HANDLE),
    source: "react-tweet",
    media_urls: mediaUrls,
  };
}

/**
 * Fallback metadata fetcher using FxTwitter v2 public endpoint.
 */
export async function fetchFromFxTwitter(
  tweetId: string
): Promise<SyndicationTweet | null> {
  try {
    const res = await fetch(`https://api.fxtwitter.com/2/status/${tweetId}`, {
      headers: { Accept: "application/json" },
      next: { revalidate: 3600 },
    });
    if (!res.ok) return null;

    const json = (await res.json()) as FxTwitterResponse;
    const t = json.status ?? json.tweet;
    if (!t || !t.text) return null;

    const author = t.author ?? json.author;
    const createdIso = t.created_timestamp
      ? new Date(t.created_timestamp * 1000).toISOString()
      : t.created_at;

    return {
      id: t.id ?? tweetId,
      text: t.text,
      created_at: createdIso,
      likes_count: t.likes ?? 0,
      retweets_count: t.reposts ?? t.retweets ?? 0,
      replies_count: t.replies ?? 0,
      author_name: author?.name ?? "Jofra Archer",
      author_handle: author?.screen_name ?? JOFRA_HANDLE,
      avatar_url: author?.avatar_url,
      url: t.url ?? getTweetUrl(tweetId, author?.screen_name ?? JOFRA_HANDLE),
      source: "fxtwitter",
      media_urls:
        t.media?.photos?.map((p) => p.url).filter((u): u is string => Boolean(u)) ?? [],
      raw: t,
    };
  } catch {
    return null;
  }
}

/**
 * Resolves rich metadata for a tweet ID:
 * 1) Checks cached tweets.syndication_json in Supabase
 * 2) Tries react-tweet's keyless syndication API
 * 3) Falls back to https://api.fxtwitter.com/2/status/{tweet_id}
 * 4) Caches the hydrated metadata back into tweets.syndication_json
 * 5) Falls back to the stored text row in Supabase if external APIs fail
 */
export async function hydrateTweetMetadata(
  tweetId: string
): Promise<SyndicationTweet | null> {
  const supabasePublic = getSupabasePublic();

  const { data: row } = await supabasePublic
    .from("tweets")
    .select("tweet_id, content, tweeted_at, likes_count, syndication_json")
    .eq("tweet_id", tweetId)
    .maybeSingle();

  if (row?.syndication_json && (row.syndication_json as SyndicationTweet).text) {
    return row.syndication_json as SyndicationTweet;
  }

  let hydrated: SyndicationTweet | null = null;

  try {
    const rt = await getReactTweet(tweetId);
    hydrated = fromReactTweet(rt);
  } catch {
    hydrated = null;
  }

  if (!hydrated) {
    hydrated = await fetchFromFxTwitter(tweetId);
  }

  if (hydrated) {
    try {
      const supabaseAdmin = getSupabaseAdmin();
      await supabaseAdmin
        .from("tweets")
        .update({ syndication_json: hydrated })
        .eq("tweet_id", tweetId);
    } catch {
      // Non-fatal: still return hydrated metadata even if cache write fails
    }
    return hydrated;
  }

  if (row) {
    return {
      id: row.tweet_id,
      text: row.content,
      created_at: row.tweeted_at ?? undefined,
      likes_count: row.likes_count ?? 0,
      author_name: "Jofra Archer",
      author_handle: JOFRA_HANDLE,
      url: getTweetUrl(row.tweet_id),
      source: "supabase",
    };
  }

  return null;
}
