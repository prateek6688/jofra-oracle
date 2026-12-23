"use client";

import { useState } from "react";
import {
  SITUATION_EVENTS,
  SITUATION_MOODS,
  SITUATION_PLAYERS,
} from "@/lib/constants";
import type { SearchResponseBody } from "@/types/database";
import { cn } from "@/lib/utils";
import { SlidersIcon, SparklesIcon } from "./Icons";
import { TweetCard } from "./TweetCard";

export function SituationBuilder() {
  const [selectedPlayers, setSelectedPlayers] = useState<string[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<string>("");
  const [selectedMood, setSelectedMood] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<SearchResponseBody | null>(null);

  const togglePlayer = (player: string) => {
    setSelectedPlayers((prev) =>
      prev.includes(player)
        ? prev.filter((p) => p !== player)
        : prev.length < 3
          ? [...prev, player]
          : prev
    );
  };

  const canSubmit =
    selectedPlayers.length > 0 || Boolean(selectedEvent) || Boolean(selectedMood);

  const handleGenerate = async () => {
    if (!canSubmit) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          players: selectedPlayers,
          event: selectedEvent,
          mood: selectedMood,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to build situation match.");
      }
      setResponse(data as SearchResponseBody);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setSelectedPlayers([]);
    setSelectedEvent("");
    setSelectedMood("");
    setResponse(null);
    setError(null);
  };

  const quoteSummary = [
    selectedPlayers.join(" & "),
    selectedEvent,
    selectedMood && `(${selectedMood})`,
  ]
    .filter(Boolean)
    .join(" — ");

  return (
    <section
      id="situation-builder"
      className="rounded-3xl border border-slate-700/60 bg-[#0e1520]/90 p-5 sm:p-7"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-sky-300">
            <SlidersIcon className="h-3.5 w-3.5" />
            Interactive Chip Selector
          </div>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-white">
            Situation Builder
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Pick up to 3 players/teams, what just went down, and Jofra&apos;s vibe.
          </p>
        </div>

        {canSubmit && (
          <button
            type="button"
            onClick={handleReset}
            className="text-xs font-medium text-slate-400 underline-offset-4 hover:text-slate-200 hover:underline"
          >
            Reset chips
          </button>
        )}
      </div>

      <div className="mt-6 space-y-5">
        {/* Step 1: Players / Teams */}
        <div>
          <div className="mb-2 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-400">
            <span>1. Players / Teams</span>
            <span className="tabular-nums text-slate-500">
              {selectedPlayers.length}/3 selected
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {SITUATION_PLAYERS.map((player) => {
              const active = selectedPlayers.includes(player);
              return (
                <button
                  key={player}
                  type="button"
                  onClick={() => togglePlayer(player)}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-xs font-medium transition-all",
                    active
                      ? "border-emerald-400 bg-emerald-500/20 text-emerald-200 shadow-sm shadow-emerald-500/20"
                      : "border-slate-700/80 bg-slate-800/40 text-slate-300 hover:border-slate-500 hover:text-white"
                  )}
                >
                  {player}
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 2: What Happened */}
        <div>
          <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            2. What Happened
          </div>
          <div className="flex flex-wrap gap-2">
            {SITUATION_EVENTS.map((event) => {
              const active = selectedEvent === event;
              return (
                <button
                  key={event}
                  type="button"
                  onClick={() => setSelectedEvent(active ? "" : event)}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-xs font-medium transition-all",
                    active
                      ? "border-sky-400 bg-sky-500/20 text-sky-200 shadow-sm shadow-sky-500/20"
                      : "border-slate-700/80 bg-slate-800/40 text-slate-300 hover:border-slate-500 hover:text-white"
                  )}
                >
                  {event}
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 3: Jofra's Mood */}
        <div>
          <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            3. Jofra&apos;s Mood
          </div>
          <div className="flex flex-wrap gap-2">
            {SITUATION_MOODS.map((mood) => {
              const active = selectedMood === mood;
              return (
                <button
                  key={mood}
                  type="button"
                  onClick={() => setSelectedMood(active ? "" : mood)}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-xs font-medium transition-all",
                    active
                      ? "border-amber-400 bg-amber-500/20 text-amber-200 shadow-sm shadow-amber-500/20"
                      : "border-slate-700/80 bg-slate-800/40 text-slate-300 hover:border-slate-500 hover:text-white"
                  )}
                >
                  {mood}
                </button>
              );
            })}
          </div>
        </div>

        {/* Action row */}
        <div className="flex flex-col gap-3 border-t border-slate-800 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-400">
            {canSubmit ? (
              <>
                Prompt:{" "}
                <span className="font-medium text-slate-200">{quoteSummary}</span>
              </>
            ) : (
              "Select at least one chip above to summon a tweet."
            )}
          </p>

          <button
            type="button"
            disabled={!canSubmit || loading}
            onClick={() => void handleGenerate()}
            className={cn(
              "inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition-all",
              !canSubmit || loading
                ? "cursor-not-allowed bg-slate-800 text-slate-500"
                : "bg-sky-500 text-slate-950 hover:bg-sky-400 active:scale-[0.98]"
            )}
          >
            <SparklesIcon className={cn("h-4 w-4", loading && "animate-spin")} />
            {loading ? "Matching..." : "Match This Situation"}
          </button>
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}

      {!loading && response && (
        <div className="mt-6 space-y-3 border-t border-slate-800 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-sky-300">
              Matched tweets for &ldquo;{response.expandedQuery}&rdquo;
            </span>
            <span className="text-slate-500">
              {response.cached ? "Served from 24h cache" : "Fresh vector lookup"}
            </span>
          </div>

          {response.results.length === 0 ? (
            <p className="text-sm text-slate-400">
              No tweets matched yet — check that the tweets table is ingested.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {response.results.slice(0, 4).map((tweet) => (
                <TweetCard
                  key={tweet.tweet_id}
                  tweetId={tweet.tweet_id}
                  tweet={tweet}
                  quoteContext={quoteSummary}
                  showSimilarity
                  compact
                />
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
