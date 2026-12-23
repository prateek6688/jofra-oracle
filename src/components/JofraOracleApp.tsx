"use client";

import { useState } from "react";
import type { GoldenClassicRow, NewsReactionRow } from "@/types/database";
import { cn } from "@/lib/utils";
import {
  FlameIcon,
  RadioIcon,
  SearchIcon,
  SlidersIcon,
  SparklesIcon,
  TrophyIcon,
} from "./Icons";
import { InstantSearch } from "./InstantSearch";
import { SituationBuilder } from "./SituationBuilder";
import { TopStories } from "./TopStories";
import { LiveWire } from "./LiveWire";
import { GoldenClassics } from "./GoldenClassics";

type NavTab = "all" | "search" | "builder" | "top" | "wire" | "classics";

interface JofraOracleAppProps {
  topStories: NewsReactionRow[];
  liveWire: NewsReactionRow[];
  classics: GoldenClassicRow[];
  tweetCount: number;
}

const NAV_TABS: Array<{
  id: NavTab;
  label: string;
  icon: typeof SearchIcon;
}> = [
  { id: "all", label: "All", icon: SparklesIcon },
  { id: "search", label: "Search", icon: SearchIcon },
  { id: "builder", label: "Builder", icon: SlidersIcon },
  { id: "top", label: "Top 24h", icon: FlameIcon },
  { id: "wire", label: "Live Wire", icon: RadioIcon },
  { id: "classics", label: "Classics", icon: TrophyIcon },
];

export function JofraOracleApp({
  topStories,
  liveWire,
  classics,
  tweetCount,
}: JofraOracleAppProps) {
  const [activeTab, setActiveTab] = useState<NavTab>("all");

  const showSection = (section: Exclude<NavTab, "all">) =>
    activeTab === "all" || activeTab === section;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Sticky header */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#070b11]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => setActiveTab("all")}
            className="flex shrink-0 items-center gap-2.5 text-left"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-400/40 bg-gradient-to-br from-emerald-500/25 to-sky-500/20 text-sm font-black text-emerald-300 shadow-lg shadow-emerald-500/10">
              JO
            </span>
            <div className="leading-tight">
              <div className="text-sm font-extrabold tracking-tight text-white sm:text-base">
                Jofra Oracle
              </div>
              <div className="hidden text-[11px] text-slate-400 sm:block">
                Cricket Twitter&apos;s prophecy engine
              </div>
            </div>
          </button>

          {/* Navigation pills */}
          <nav
            aria-label="Primary navigation"
            className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-xl border border-slate-800/90 bg-slate-900/70 p-1"
          >
            {NAV_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all sm:px-3",
                    isActive
                      ? "bg-emerald-500 text-slate-950 shadow-sm shadow-emerald-500/30"
                      : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Archive count badge */}
          <div className="hidden shrink-0 items-center gap-2 rounded-full border border-slate-800 bg-slate-900/80 px-3 py-1 text-[11px] font-medium text-slate-300 md:inline-flex">
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                tweetCount > 0 ? "bg-emerald-400" : "bg-amber-400"
              )}
            />
            <span className="tabular-nums">
              {tweetCount > 0
                ? `${tweetCount.toLocaleString()} tweets indexed`
                : "Awaiting ingestion"}
            </span>
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-10 px-4 py-6 sm:px-6 sm:py-10">
        {showSection("search") && <InstantSearch />}
        {showSection("builder") && <SituationBuilder />}
        {showSection("top") && <TopStories stories={topStories} />}
        {showSection("wire") && <LiveWire initialStories={liveWire} />}
        {showSection("classics") && <GoldenClassics classics={classics} />}
      </main>

      {/* Footer */}
      <footer className="mt-12 border-t border-slate-800/70 bg-[#05080d]/90 py-6 text-center text-xs text-slate-500">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 sm:flex-row sm:px-6">
          <p>
            <span className="font-semibold text-slate-300">Jofra Oracle</span> ·
            Built with Next.js, Supabase pgvector &amp; Google Gemini ($0 free-tier)
          </p>
          <p className="text-slate-600">
            Unofficial fan project. All tweets belong to @JofraArcher.
          </p>
        </div>
      </footer>
    </div>
  );
}
