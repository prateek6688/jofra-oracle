import { JofraOracleApp } from "@/components/JofraOracleApp";
import { getSupabasePublic } from "@/lib/supabase/public";
import type {
  GoldenClassicRow,
  NewsReactionRow,
  TweetRow,
} from "@/types/database";

// Revalidate homepage every 2 minutes so live RSS reactions stay fresh on free tier
export const revalidate = 120;

async function loadInitialData(): Promise<{
  topStories: NewsReactionRow[];
  liveWire: NewsReactionRow[];
  classics: GoldenClassicRow[];
  tweetCount: number;
}> {
  try {
    const supabase = getSupabasePublic();
    const twentyFourHoursAgo = new Date(
      Date.now() - 24 * 60 * 60 * 1000
    ).toISOString();

    const [
      recentNonDupRes,
      liveWireRes,
      classicsRes,
      countRes,
    ] = await Promise.all([
      supabase
        .from("news_reactions")
        .select("*")
        .eq("is_duplicate_story", false)
        .gte("published_at", twentyFourHoursAgo)
        .order("published_at", { ascending: false })
        .limit(40),
      supabase
        .from("news_reactions")
        .select("*")
        .order("published_at", { ascending: false })
        .limit(30),
      supabase
        .from("golden_classics")
        .select("*")
        .order("display_order", { ascending: true }),
      supabase.from("tweets").select("tweet_id", { count: "exact", head: true }),
    ]);

    const recentNonDup = (recentNonDupRes.data ?? []) as NewsReactionRow[];
    const topStoriesRaw = [...recentNonDup]
      .sort(
        (a, b) =>
          b.importance_score + b.upvotes - (a.importance_score + a.upvotes)
      )
      .slice(0, 5);

    const liveWireRaw = (liveWireRes.data ?? []) as NewsReactionRow[];
    const classicsRaw = (classicsRes.data ?? []) as GoldenClassicRow[];

    // Batch-fetch all referenced tweets in a single query
    const tweetIds = new Set<string>();
    for (const row of [...topStoriesRaw, ...liveWireRaw]) {
      if (row.tweet_id) tweetIds.add(row.tweet_id);
      for (const rId of row.runner_up_tweet_ids ?? []) {
        if (rId) tweetIds.add(rId);
      }
    }
    for (const classic of classicsRaw) {
      if (classic.tweet_id) tweetIds.add(classic.tweet_id);
    }

    const tweetMap = new Map<string, TweetRow>();
    if (tweetIds.size > 0) {
      const { data: tweetRows } = await supabase
        .from("tweets")
        .select("tweet_id, content, tweeted_at, likes_count, tags, syndication_json")
        .in("tweet_id", Array.from(tweetIds));

      for (const t of (tweetRows ?? []) as TweetRow[]) {
        tweetMap.set(t.tweet_id, t);
      }
    }

    const hydrateReaction = (row: NewsReactionRow): NewsReactionRow => ({
      ...row,
      runner_up_tweet_ids: row.runner_up_tweet_ids ?? [],
      tweet: tweetMap.get(row.tweet_id) ?? null,
      runner_up_tweets: (row.runner_up_tweet_ids ?? []).map(
        (id) => tweetMap.get(id) ?? null
      ),
    });

    const classics: GoldenClassicRow[] = classicsRaw.map((c) => ({
      ...c,
      tweet: tweetMap.get(c.tweet_id) ?? null,
    }));

    return {
      topStories: topStoriesRaw.map(hydrateReaction),
      liveWire: liveWireRaw.map(hydrateReaction),
      classics,
      tweetCount: countRes.count ?? 0,
    };
  } catch (err) {
    console.warn("Initial Supabase fetch skipped or failed:", err);
    return {
      topStories: [],
      liveWire: [],
      classics: [],
      tweetCount: 0,
    };
  }
}

export default async function HomePage() {
  const { topStories, liveWire, classics, tweetCount } = await loadInitialData();

  return (
    <JofraOracleApp
      topStories={topStories}
      liveWire={liveWire}
      classics={classics}
      tweetCount={tweetCount}
    />
  );
}
