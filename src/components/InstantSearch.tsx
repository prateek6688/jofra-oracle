"use client";

import { useState, type FormEvent } from "react";
import { SAMPLE_SEARCHES } from "@/lib/constants";
import type { SearchResponseBody } from "@/types/database";
import { cn } from "@/lib/utils";
import { SearchIcon, SparklesIcon } from "./Icons";
import { TweetCard } from "./TweetCard";

export function InstantSearch() {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<SearchResponseBody | null>(null);

  const runSearch = async (searchText: string) => {
    const trimmed = searchText.trim();
    if (!trimmed) return;

    setLoading(true);
    setError(null);
    setQuery(trimmed);

    try {
      const res = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: trimmed }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Search failed. Please try again.");
      }

      setResponse(data as SearchResponseBody);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runSearch(query);
  };

  return (
    <section
      id="instant-search"
      className="relative overflow-hidden rounded-3xl border border-slate-700/60 bg-gradient-to-b from-[#0f1724]/95 to-[#0b111b]/95 p-5 shadow-2xl shadow-black/40 sm:p-8"
    >
      <div className="pitch-grid pointer-events-none absolute inset-0 opacity-60" />

      <div className="relative z-10 mx-auto max-w-3xl text-center">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
          Powered by Gemini Embeddings + pgvector
        </div>

        <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
          There&apos;s always a{" "}
          <span className="bg-gradient-to-r from-emerald-300 via-teal-200 to-sky-300 bg-clip-text text-transparent">
            Jofra tweet
          </span>{" "}
          for that.
        </h1>

        <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
          Describe any chaotic cricket moment right now. The Oracle translates it
          into 2014 Jofra-speak and digs up his eerily accurate prophecy.
        </p>

        {/* Search form */}
        <form onSubmit={handleSubmit} className="mt-6">
          <div className="group flex flex-col gap-2 rounded-2xl border border-slate-700/80 bg-[#070b11]/90 p-2 shadow-inner transition-colors focus-within:border-emerald-500/70 sm:flex-row sm:items-center">
            <div className="flex flex-1 items-center gap-2.5 px-2.5">
              <SearchIcon className="h-5 w-5 shrink-0 text-slate-400 group-focus-within:text-emerald-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g., England collapsed losing 4 wickets in 12 balls..."
                aria-label="Describe a live match moment"
                className="w-full bg-transparent py-2 text-sm text-white placeholder-slate-500 outline-none sm:text-base"
              />
            </div>

            <button
              type="submit"
              disabled={loading || !query.trim()}
              className={cn(
                "inline-flex shrink-0 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition-all",
                loading || !query.trim()
                  ? "cursor-not-allowed bg-slate-800 text-slate-500"
                  : "bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 active:scale-[0.98]"
              )}
            >
              <SparklesIcon className={cn("h-4 w-4", loading && "animate-spin")} />
              {loading ? "Consulting..." : "Find Prophecy"}
            </button>
          </div>
        </form>

        {/* Sample quick chips */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Try:
          </span>
          {SAMPLE_SEARCHES.slice(0, 4).map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => void runSearch(sample)}
              className="rounded-full border border-slate-700/70 bg-slate-800/40 px-3 py-1 text-xs text-slate-300 transition-colors hover:border-emerald-500/40 hover:bg-emerald-500/10 hover:text-emerald-200"
            >
              {sample}
            </button>
          ))}
        </div>
      </div>

      {/* Results area */}
      <div className="relative z-10 mx-auto mt-7 max-w-4xl">
        {error && (
          <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        )}

        {loading && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[0, 1].map((i) => (
              <div
                key={i}
                className="h-44 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/60"
              />
            ))}
          </div>
        )}

        {!loading && response && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2 text-xs text-slate-300">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-emerald-300">
                  Jofra search phrasing:
                </span>
                <span className="italic text-slate-200">
                  &ldquo;{response.expandedQuery}&rdquo;
                </span>
              </div>
              <span className="rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-slate-400">
                {response.cached ? "Cached (24h)" : "Fresh Match"}
              </span>
            </div>

            {response.results.length === 0 ? (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-6 text-center text-sm text-slate-400">
                No matching tweets found yet. Make sure{" "}
                <code className="rounded bg-slate-800 px-1.5 py-0.5 text-emerald-300">
                  scripts/ingest-tweets.ts
                </code>{" "}
                has populated your Supabase archive.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {response.results.map((tweet, index) => (
                  <div
                    key={tweet.tweet_id}
                    className={cn(index === 0 && "md:col-span-2")}
                  >
                    {index === 0 && (
                      <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-300">
                        <SparklesIcon className="h-3.5 w-3.5" />
                        Top Prophecy Match
                      </div>
                    )}
                    <TweetCard
                      tweetId={tweet.tweet_id}
                      tweet={tweet}
                      quoteContext={query}
                      showSimilarity
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
