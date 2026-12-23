"use client";

import { useEffect, useState } from "react";
import { Tweet as ReactTweet } from "react-tweet";
import type { SyndicationTweet, TweetRow } from "@/types/database";
import { JOFRA_HANDLE } from "@/lib/constants";
import {
  cn,
  formatCompactNumber,
  formatTweetDate,
  getQuoteTweetUrl,
  getTweetUrl,
} from "@/lib/utils";
import {
  CheckIcon,
  CopyIcon,
  ExternalLinkIcon,
  HeartIcon,
  VerifiedBadgeIcon,
  XLogoIcon,
} from "./Icons";

interface TweetCardProps {
  tweetId: string;
  tweet?: TweetRow | null;
  quoteContext?: string;
  showSimilarity?: boolean;
  /** Toggle between full react-tweet embed and fast native card */
  preferEmbed?: boolean;
  compact?: boolean;
  className?: string;
}

export function TweetCard({
  tweetId,
  tweet,
  quoteContext,
  showSimilarity = false,
  preferEmbed = false,
  compact = false,
  className,
}: TweetCardProps) {
  const [copied, setCopied] = useState(false);
  const [showLiveEmbed, setShowLiveEmbed] = useState(preferEmbed);
  const [hydrated, setHydrated] = useState<SyndicationTweet | null>(
    tweet?.syndication_json ?? null
  );
  const [hydrating, setHydrating] = useState(false);

  useEffect(() => {
    setHydrated(tweet?.syndication_json ?? null);
    setShowLiveEmbed(preferEmbed);
  }, [tweetId, tweet?.syndication_json, preferEmbed]);

  // If we have neither local DB text nor cached syndication data, hydrate via /api/tweet/[id]
  // which checks react-tweet and falls back to fxtwitter v2 + caches into Supabase.
  useEffect(() => {
    if (tweet?.content || hydrated?.text) return;
    let cancelled = false;
    setHydrating(true);
    fetch(`/api/tweet/${tweetId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.tweet) {
          setHydrated(data.tweet as SyndicationTweet);
        }
      })
      .catch(() => {
        // Leave fallback UI visible
      })
      .finally(() => {
        if (!cancelled) setHydrating(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tweetId, tweet?.content, hydrated?.text]);

  const tweetUrl = getTweetUrl(tweetId, hydrated?.author_handle ?? JOFRA_HANDLE);
  const displayText = hydrated?.text ?? tweet?.content ?? "";
  const displayDate = formatTweetDate(hydrated?.created_at ?? tweet?.tweeted_at);
  const likes = hydrated?.likes_count ?? tweet?.likes_count ?? 0;
  const similarityPct =
    typeof tweet?.similarity === "number"
      ? Math.max(0, Math.min(99, Math.round(tweet.similarity * 100)))
      : null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(tweetUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback for older clipboards
      const input = document.createElement("input");
      input.value = tweetUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      document.body.removeChild(input);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const quoteUrl = getQuoteTweetUrl(
    tweetId,
    quoteContext
      ? `Jofra really predicted this:\n"${quoteContext}"`
      : "Jofra Archer truly has a tweet for everything."
  );

  return (
    <div
      className={cn(
        "rounded-2xl border border-slate-700/50 bg-[#0b111a]/90 transition-colors hover:border-slate-600/70",
        compact ? "p-3.5" : "p-4",
        className
      )}
    >
      {showLiveEmbed ? (
        <div className="jofra-tweet-embed mb-3 overflow-hidden rounded-xl">
          <div data-theme="dark">
            <ReactTweet id={tweetId} />
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {hydrated?.avatar_url ? (
                <img
                  src={hydrated.avatar_url}
                  alt={hydrated.author_name ?? "Jofra Archer"}
                  className="h-9 w-9 rounded-full border border-slate-700 object-cover"
                />
              ) : (
                <div className="flex h-9 w-9 items-center justify-center rounded-full border border-emerald-500/30 bg-gradient-to-br from-emerald-500/20 to-sky-500/20 text-xs font-bold text-emerald-300">
                  JA
                </div>
              )}
              <div className="leading-tight">
                <div className="flex items-center gap-1">
                  <span className="text-sm font-semibold text-slate-100">
                    {hydrated?.author_name ?? "Jofra Archer"}
                  </span>
                  <VerifiedBadgeIcon className="h-3.5 w-3.5 shrink-0" />
                </div>
                <div className="flex items-center gap-1.5 text-xs text-slate-400">
                  <span>@{hydrated?.author_handle ?? JOFRA_HANDLE}</span>
                  {displayDate && (
                    <>
                      <span>·</span>
                      <span className="tabular-nums">{displayDate}</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {showSimilarity && similarityPct !== null && (
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-emerald-300">
                  {similarityPct}% match
                </span>
              )}
              <a
                href={tweetUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Open tweet on X"
                className="text-slate-500 transition-colors hover:text-slate-200"
              >
                <XLogoIcon className="h-4 w-4" />
              </a>
            </div>
          </div>

          {/* Body */}
          {hydrating && !displayText ? (
            <div className="space-y-2 py-1">
              <div className="h-4 w-3/4 animate-pulse rounded bg-slate-800" />
              <div className="h-4 w-1/2 animate-pulse rounded bg-slate-800" />
            </div>
          ) : (
            <p
              className={cn(
                "whitespace-pre-wrap break-words font-medium leading-relaxed text-slate-100",
                compact ? "text-[15px]" : "text-base sm:text-[17px]"
              )}
            >
              {displayText || `View tweet #${tweetId} on X`}
            </p>
          )}

          {/* Optional media from syndication/fxtwitter */}
          {hydrated?.media_urls && hydrated.media_urls.length > 0 && (
            <div className="grid grid-cols-1 gap-2 pt-1">
              {hydrated.media_urls.slice(0, 2).map((imgUrl) => (
                <img
                  key={imgUrl}
                  src={imgUrl}
                  alt="Tweet media"
                  className="max-h-64 w-full rounded-xl border border-slate-800 object-cover"
                />
              ))}
            </div>
          )}

          {/* Meta row */}
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            {likes > 0 && (
              <span className="inline-flex items-center gap-1 tabular-nums">
                <HeartIcon className="h-3.5 w-3.5 text-rose-400/80" />
                {formatCompactNumber(likes)}
              </span>
            )}
            {tweet?.tags && tweet.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {tweet.tags.slice(0, 3).map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md bg-slate-800/80 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-slate-300"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Action bar */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all",
              copied
                ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                : "border-slate-700/80 bg-slate-800/50 text-slate-200 hover:border-slate-600 hover:bg-slate-800"
            )}
          >
            {copied ? (
              <>
                <CheckIcon className="h-3.5 w-3.5" />
                Copied Link
              </>
            ) : (
              <>
                <CopyIcon className="h-3.5 w-3.5" />
                Copy Tweet Link
              </>
            )}
          </button>

          <a
            href={quoteUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1.5 text-xs font-medium text-sky-300 transition-colors hover:bg-sky-500/20"
          >
            <XLogoIcon className="h-3 w-3" />
            Quote on X
          </a>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowLiveEmbed((prev) => !prev)}
            className="text-[11px] font-medium text-slate-400 transition-colors hover:text-slate-200"
          >
            {showLiveEmbed ? "Fast card" : "Live X embed"}
          </button>
          <a
            href={tweetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 transition-colors hover:text-slate-200"
          >
            <ExternalLinkIcon className="h-3 w-3" />
          </a>
        </div>
      </div>
    </div>
  );
}
