"use client";

import type { GoldenClassicRow } from "@/types/database";
import { formatTweetDate } from "@/lib/utils";
import { TrophyIcon } from "./Icons";
import { TweetCard } from "./TweetCard";

interface GoldenClassicsProps {
  classics: GoldenClassicRow[];
}

export function GoldenClassics({ classics }: GoldenClassicsProps) {
  return (
    <section id="classics" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-300">
            <TrophyIcon className="h-3.5 w-3.5" />
            Hall of Fame
          </div>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-white">
            Golden Classics
          </h2>
        </div>
        <span className="text-xs text-slate-500">
          Verified prophecies from the Jofra archive
        </span>
      </div>

      {classics.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-amber-500/30 bg-[#0e1520]/60 p-8 text-center">
          <TrophyIcon className="mx-auto h-7 w-7 text-amber-500/60" />
          <p className="mt-2 text-sm font-medium text-slate-300">
            Hall of Fame is ready to be seeded
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Run{" "}
            <code className="rounded bg-slate-800 px-1.5 py-0.5 text-amber-300">
              npm run seed:classics
            </code>{" "}
            after ingesting{" "}
            <code className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">
              data/jofra_raw.json
            </code>{" "}
            to showcase the 10 most iconic prophecies.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {classics.map((classic) => (
            <article
              key={classic.id}
              className="flex flex-col justify-between rounded-2xl border border-amber-500/20 bg-gradient-to-b from-[#131b28] to-[#0b111b] p-4 transition-colors hover:border-amber-400/45 sm:p-5"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                    {classic.category}
                  </span>
                  <span className="text-xs tabular-nums text-slate-400">
                    {formatTweetDate(classic.event_date)}
                  </span>
                </div>

                <h3 className="mt-3 text-lg font-bold text-white">
                  {classic.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-300 sm:text-sm">
                  {classic.event_summary}
                </p>
              </div>

              <div className="mt-4">
                <TweetCard
                  tweetId={classic.tweet_id}
                  tweet={classic.tweet}
                  quoteContext={classic.title}
                  compact
                />
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
