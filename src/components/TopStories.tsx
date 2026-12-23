"use client";

import type { NewsReactionRow } from "@/types/database";
import { formatRelativeTime } from "@/lib/utils";
import { ExternalLinkIcon, FlameIcon } from "./Icons";
import { TweetCard } from "./TweetCard";

interface TopStoriesProps {
  stories: NewsReactionRow[];
}

export function TopStories({ stories }: TopStoriesProps) {
  return (
    <section id="top-24h" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-300">
            <FlameIcon className="h-3.5 w-3.5" />
            Ranked by Importance + Upvotes
          </div>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-white">
            Top of the Last 24 Hours
          </h2>
        </div>
        <span className="text-xs text-slate-500">Top 5 non-duplicate stories</span>
      </div>

      {stories.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-700/80 bg-[#0e1520]/60 p-8 text-center">
          <FlameIcon className="mx-auto h-7 w-7 text-slate-600" />
          <p className="mt-2 text-sm font-medium text-slate-300">
            No trending stories in the last 24 hours yet
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Once your tweet archive is ingested and the 15-minute RSS cron runs,
            top cricket stories will automatically climb here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {stories.map((story, idx) => {
            const totalScore = story.importance_score + story.upvotes;
            return (
              <article
                key={story.id}
                className={`flex flex-col justify-between rounded-2xl border border-slate-700/60 bg-[#0e1520]/90 p-4 transition-colors hover:border-amber-500/40 sm:p-5 ${
                  idx === 0 ? "lg:col-span-2" : ""
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-amber-500/20 text-xs font-bold tabular-nums text-amber-300">
                        {idx + 1}
                      </span>
                      <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                        {story.source_name}
                      </span>
                      <span className="text-xs text-slate-500">
                        {formatRelativeTime(story.published_at)}
                      </span>
                    </div>

                    <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-amber-300">
                      Heat {totalScore}
                    </span>
                  </div>

                  <a
                    href={story.article_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group mt-3 flex items-start justify-between gap-2"
                  >
                    <h3 className="text-base font-bold leading-snug text-white transition-colors group-hover:text-emerald-300 sm:text-lg">
                      {story.headline}
                    </h3>
                    <ExternalLinkIcon className="mt-1 h-4 w-4 shrink-0 text-slate-500 group-hover:text-emerald-300" />
                  </a>

                  <p className="mt-2 rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium italic text-emerald-200 sm:text-sm">
                    &ldquo;{story.match_caption}&rdquo;
                  </p>
                </div>

                <div className="mt-4">
                  <TweetCard
                    tweetId={story.tweet_id}
                    tweet={story.tweet}
                    quoteContext={story.headline}
                    compact
                  />
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
