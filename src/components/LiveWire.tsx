"use client";

import { useEffect, useState } from "react";
import type { NewsReactionRow, TweetRow } from "@/types/database";
import { cn, formatRelativeTime } from "@/lib/utils";
import {
  ArrowUpIcon,
  ExternalLinkIcon,
  RadioIcon,
  RefreshIcon,
} from "./Icons";
import { TweetCard } from "./TweetCard";

interface LiveWireProps {
  initialStories: NewsReactionRow[];
}

const VOTED_STORAGE_KEY = "jofra_oracle_upvoted_ids";

export function LiveWire({ initialStories }: LiveWireProps) {
  const [stories, setStories] = useState<NewsReactionRow[]>(initialStories);
  const [activeTweetIdx, setActiveTweetIdx] = useState<Record<string, number>>({});
  const [upvoting, setUpvoting] = useState<Record<string, boolean>>({});
  const [votedIds, setVotedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    try {
      const saved = localStorage.getItem(VOTED_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as string[];
        setVotedIds(new Set(parsed));
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleUpvote = async (storyId: string) => {
    if (upvoting[storyId] || votedIds.has(storyId)) return;

    setUpvoting((prev) => ({ ...prev, [storyId]: true }));
    // Optimistic increment
    setStories((prev) =>
      prev.map((s) => (s.id === storyId ? { ...s, upvotes: s.upvotes + 1 } : s))
    );

    try {
      const res = await fetch("/api/upvote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: storyId }),
      });

      if (!res.ok) {
        throw new Error("Upvote failed");
      }

      const data = (await res.json()) as { id: string; upvotes: number };
      setStories((prev) =>
        prev.map((s) => (s.id === data.id ? { ...s, upvotes: data.upvotes } : s))
      );

      setVotedIds((prev) => {
        const next = new Set(prev);
        next.add(storyId);
        try {
          localStorage.setItem(VOTED_STORAGE_KEY, JSON.stringify(Array.from(next)));
        } catch {
          // Ignore storage error
        }
        return next;
      });
    } catch {
      // Revert optimistic update on failure
      setStories((prev) =>
        prev.map((s) =>
          s.id === storyId ? { ...s, upvotes: Math.max(0, s.upvotes - 1) } : s
        )
      );
    } finally {
      setUpvoting((prev) => ({ ...prev, [storyId]: false }));
    }
  };

  const handleSwapTweet = (story: NewsReactionRow) => {
    const totalOptions = 1 + (story.runner_up_tweet_ids?.length ?? 0);
    if (totalOptions <= 1) return;

    setActiveTweetIdx((prev) => ({
      ...prev,
      [story.id]: ((prev[story.id] ?? 0) + 1) % totalOptions,
    }));
  };

  return (
    <section id="live-wire" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-300">
            <RadioIcon className="h-3.5 w-3.5" />
            ESPNcricinfo &amp; BBC Sport Cricket
          </div>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-white">
            Live Reaction Wire
          </h2>
        </div>
        <span className="text-xs text-slate-500">
          Updates every 15 minutes
        </span>
      </div>

      {stories.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-700/80 bg-[#0e1520]/60 p-8 text-center">
          <RadioIcon className="mx-auto h-7 w-7 text-slate-600" />
          <p className="mt-2 text-sm font-medium text-slate-300">
            The reaction wire is waiting for its first dispatch
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Trigger <code className="rounded bg-slate-800 px-1.5 py-0.5 text-emerald-300">/api/ingest-rss</code>{" "}
            with your bearer token or let the GitHub Actions cron populate live matches.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {stories.map((story) => {
            const tweetChoices: Array<{ id: string; row?: TweetRow | null }> = [
              { id: story.tweet_id, row: story.tweet },
              ...(story.runner_up_tweet_ids ?? []).map((id, i) => ({
                id,
                row: story.runner_up_tweets?.[i] ?? null,
              })),
            ];

            const currentIdx = activeTweetIdx[story.id] ?? 0;
            const currentTweet = tweetChoices[currentIdx] ?? tweetChoices[0];
            const hasAlternatives = tweetChoices.length > 1;
            const hasVoted = votedIds.has(story.id);

            return (
              <article
                key={story.id}
                className="rounded-2xl border border-slate-700/60 bg-[#0e1520]/90 p-4 transition-colors hover:border-slate-600 sm:p-5"
              >
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  {/* Left: Story context & controls */}
                  <div className="flex flex-col justify-between gap-4 lg:col-span-5">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded-md bg-slate-800 px-2 py-0.5 font-medium text-slate-300">
                          {story.source_name}
                        </span>
                        <span className="text-slate-500">
                          {formatRelativeTime(story.published_at)}
                        </span>
                        {story.importance_score >= 8 && (
                          <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-rose-300">
                            Big Match
                          </span>
                        )}
                      </div>

                      <a
                        href={story.article_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group mt-2.5 inline-flex items-start gap-1.5 text-base font-bold leading-snug text-white hover:text-emerald-300 sm:text-lg"
                      >
                        <span>{story.headline}</span>
                        <ExternalLinkIcon className="mt-1 h-4 w-4 shrink-0 text-slate-500 group-hover:text-emerald-300" />
                      </a>

                      {story.summary && (
                        <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-slate-400 sm:text-sm">
                          {story.summary}
                        </p>
                      )}

                      <p className="mt-3 rounded-lg border-l-2 border-emerald-400 bg-slate-900/70 px-3 py-2 text-xs font-medium italic text-emerald-200 sm:text-sm">
                        {story.match_caption}
                      </p>
                    </div>

                    {/* Upvote & Swap Controls */}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleUpvote(story.id)}
                        disabled={hasVoted || upvoting[story.id]}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold tabular-nums transition-all",
                          hasVoted
                            ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-300"
                            : "border-slate-700 bg-slate-800/60 text-slate-200 hover:border-emerald-500/50 hover:bg-emerald-500/10 hover:text-emerald-200"
                        )}
                      >
                        <ArrowUpIcon className="h-3.5 w-3.5" />
                        <span>{hasVoted ? "Upvoted" : "Upvote"}</span>
                        <span className="rounded bg-black/30 px-1.5 py-0.5 text-[11px]">
                          {story.upvotes}
                        </span>
                      </button>

                      {hasAlternatives && (
                        <button
                          type="button"
                          onClick={() => handleSwapTweet(story)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/60 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-sky-500/50 hover:bg-sky-500/10 hover:text-sky-200"
                        >
                          <RefreshIcon className="h-3.5 w-3.5" />
                          Swap Tweet
                          <span className="text-[11px] tabular-nums text-slate-400">
                            {currentIdx + 1}/{tweetChoices.length}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Right: Matched Tweet Card */}
                  <div className="lg:col-span-7">
                    <TweetCard
                      tweetId={currentTweet.id}
                      tweet={currentTweet.row}
                      quoteContext={story.headline}
                      compact
                    />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
