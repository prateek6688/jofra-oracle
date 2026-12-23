export interface SyndicationTweet {
  id: string;
  text: string;
  created_at?: string;
  likes_count?: number;
  retweets_count?: number;
  replies_count?: number;
  author_name?: string;
  author_handle?: string;
  avatar_url?: string;
  url?: string;
  source?: "react-tweet" | "fxtwitter" | "supabase";
  media_urls?: string[];
  raw?: unknown;
}

export interface TweetRow {
  tweet_id: string;
  content: string;
  tweeted_at: string | null;
  likes_count: number;
  tags: string[];
  syndication_json: SyndicationTweet | null;
  similarity?: number;
}

export interface NewsReactionRow {
  id: string;
  article_guid: string;
  source_name: string;
  article_url: string;
  headline: string;
  summary: string | null;
  published_at: string;
  tweet_id: string;
  runner_up_tweet_ids: string[];
  match_caption: string;
  importance_score: number;
  upvotes: number;
  is_duplicate_story: boolean;
  tweet?: TweetRow | null;
  runner_up_tweets?: Array<TweetRow | null>;
}

export interface GoldenClassicRow {
  id: string;
  title: string;
  event_date: string;
  event_summary: string;
  tweet_id: string;
  category: string;
  display_order: number;
  tweet?: TweetRow | null;
}

export interface SearchCacheRow {
  query_hash: string;
  matched_tweet_ids: string[];
  created_at: string;
}

export interface MatchedTweetResult {
  tweet_id: string;
  content: string;
  tweeted_at: string | null;
  likes_count: number;
  tags: string[];
  syndication_json: SyndicationTweet | null;
  similarity?: number;
}

export interface SearchRequestBody {
  query?: string;
  players?: string[];
  event?: string;
  mood?: string;
  filterTags?: string[];
}

export interface SearchResponseBody {
  results: MatchedTweetResult[];
  expandedQuery: string;
  cached: boolean;
  queryHash: string;
}

export interface RssIngestSummary {
  fetched: number;
  skippedExisting: number;
  processed: number;
  inserted: number;
  errors: string[];
  articles: Array<{
    headline: string;
    source_name: string;
    tweet_id: string;
    match_caption: string;
    importance_score: number;
    is_duplicate_story: boolean;
  }>;
}
