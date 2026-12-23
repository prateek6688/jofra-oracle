import fs from "fs";
import path from "path";
import readline from "readline";
import { chromium, type Page } from "playwright";

interface ScrapedTweet {
  type: "tweet";
  id: string;
  url: string;
  text: string;
  createdAt: string | null;
  likeCount: number;
  isRetweet: false;
  isReply: false;
  author: {
    userName: string;
  };
  input: string;
}

interface CliOptions {
  handle: string;
  since: string;
  until: string;
  stepMonths: number;
  maxScrollsPerWindow: number;
  outPath: string;
  profileDir: string;
}

function parseArgs(argv: string[]): CliOptions {
  const getFlag = (name: string, fallback: string): string => {
    const idx = argv.indexOf(name);
    if (idx !== -1 && argv[idx + 1]) return argv[idx + 1];
    return fallback;
  };

  return {
    handle: getFlag("--handle", "JofraArcher").replace(/^@/, ""),
    since: getFlag("--since", "2012-01-01"),
    until: getFlag("--until", "2020-01-01"),
    stepMonths: Math.max(1, Number(getFlag("--step-months", "6")) || 6),
    maxScrollsPerWindow: Math.max(
      3,
      Number(getFlag("--max-scrolls", "25")) || 25
    ),
    outPath: path.resolve(
      process.cwd(),
      getFlag("--out", "data/jofra_playwright.json")
    ),
    profileDir: path.resolve(
      process.cwd(),
      getFlag("--profile", ".playwright-x-profile")
    ),
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function randomBetween(minMs: number, maxMs: number): number {
  return Math.floor(minMs + Math.random() * (maxMs - minMs));
}

function waitForEnter(prompt: string): Promise<void> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) => {
    rl.question(prompt, () => {
      rl.close();
      resolve();
    });
  });
}

function formatDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function buildDateWindows(
  sinceStr: string,
  untilStr: string,
  stepMonths: number
): Array<{ since: string; until: string }> {
  const start = new Date(`${sinceStr}T00:00:00Z`);
  const end = new Date(`${untilStr}T00:00:00Z`);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new Error(`Invalid --since / --until dates: ${sinceStr} .. ${untilStr}`);
  }

  const windows: Array<{ since: string; until: string }> = [];
  let cursor = new Date(start);

  while (cursor < end) {
    const next = new Date(cursor);
    next.setUTCMonth(next.getUTCMonth() + stepMonths);
    const windowEnd = next > end ? end : next;
    windows.push({
      since: formatDate(cursor),
      until: formatDate(windowEnd),
    });
    cursor = windowEnd;
  }

  return windows;
}

function loadExistingOutput(outPath: string): Map<string, ScrapedTweet> {
  const map = new Map<string, ScrapedTweet>();
  if (!fs.existsSync(outPath)) return map;

  try {
    const raw = JSON.parse(fs.readFileSync(outPath, "utf-8"));
    if (Array.isArray(raw)) {
      for (const item of raw as ScrapedTweet[]) {
        if (item?.id) map.set(String(item.id), item);
      }
      console.log(`Loaded ${map.size} previously saved tweet(s) from ${path.relative(process.cwd(), outPath)}.`);
    }
  } catch (err) {
    console.warn(`Could not parse existing ${outPath}; starting fresh.`, err);
  }
  return map;
}

function saveOutput(outPath: string, tweets: Map<string, ScrapedTweet>): void {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const sorted = Array.from(tweets.values()).sort((a, b) => {
    const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return ta - tb;
  });
  fs.writeFileSync(outPath, JSON.stringify(sorted, null, 2), "utf-8");
}

function parseAriaCount(raw: string): number {
  const match = raw.match(/([\d.,]+)\s*([KMB])?/i);
  if (!match) return 0;
  const num = parseFloat(match[1].replace(/,/g, ""));
  if (Number.isNaN(num)) return 0;
  const unit = (match[2] ?? "").toUpperCase();
  if (unit === "K") return Math.round(num * 1_000);
  if (unit === "M") return Math.round(num * 1_000_000);
  if (unit === "B") return Math.round(num * 1_000_000_000);
  return Math.round(num);
}

async function extractVisibleTweets(
  page: Page,
  targetHandle: string,
  searchQuery: string
): Promise<ScrapedTweet[]> {
  const rawItems = await page.evaluate((handleLower) => {
    const results: Array<{
      id: string;
      url: string;
      text: string;
      createdAt: string | null;
      likeAria: string;
      author: string;
    }> = [];

    const articles = document.querySelectorAll('article[data-testid="tweet"]');
    for (const article of articles) {
      // Skip retweets / reposts marked with social context
      const social = article.querySelector('[data-testid="socialContext"]');
      if (social && /reposted|retweeted/i.test(social.textContent ?? "")) {
        continue;
      }

      // Find the canonical status link with timestamp
      const timeEl = article.querySelector("time");
      const linkEl = timeEl?.closest("a[href*='/status/']") as HTMLAnchorElement | null;
      const href = linkEl?.getAttribute("href") ?? "";
      const statusMatch = href.match(/^\/([^/]+)\/status\/(\d+)/);
      if (!statusMatch) continue;

      const author = statusMatch[1];
      const id = statusMatch[2];
      if (author.toLowerCase() !== handleLower) continue;

      const textEl = article.querySelector('[data-testid="tweetText"]');
      const text = (textEl?.textContent ?? "").replace(/\s+/g, " ").trim();
      if (!text) continue;

      const likeEl = article.querySelector('[data-testid="like"], [data-testid="unlike"]');
      const likeAria = likeEl?.getAttribute("aria-label") ?? "";

      results.push({
        id,
        url: `https://x.com/${author}/status/${id}`,
        text,
        createdAt: timeEl?.getAttribute("datetime") ?? null,
        likeAria,
        author,
      });
    }

    return results;
  }, targetHandle.toLowerCase());

  return rawItems.map((item) => ({
    type: "tweet" as const,
    id: item.id,
    url: item.url,
    text: item.text,
    createdAt: item.createdAt,
    likeCount: parseAriaCount(item.likeAria),
    isRetweet: false as const,
    isReply: false as const,
    author: {
      userName: item.author,
    },
    input: searchQuery,
  }));
}

async function detectPageIssue(page: Page): Promise<"login" | "challenge" | "empty" | "ratelimit" | null> {
  const url = page.url();
  if (url.includes("/login") || url.includes("/i/flow/login")) {
    return "login";
  }
  if (url.includes("/account/access") || url.includes("/challenge")) {
    return "challenge";
  }

  const bodyText = await page
    .locator("main")
    .innerText({ timeout: 3000 })
    .catch(() => "");

  if (/no results for/i.test(bodyText)) return "empty";
  if (/something went wrong\. try reloading|rate limit exceeded/i.test(bodyText)) {
    return "ratelimit";
  }
  return null;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const windows = buildDateWindows(opts.since, opts.until, opts.stepMonths);
  const collected = loadExistingOutput(opts.outPath);

  console.log("=== Jofra Oracle Local Playwright Backfill ===");
  console.log(`Handle:       @${opts.handle}`);
  console.log(`Date range:   ${opts.since} -> ${opts.until} (${windows.length} window(s) of ${opts.stepMonths} mo)`);
  console.log(`Output file:  ${path.relative(process.cwd(), opts.outPath)}`);
  console.log(`Profile dir:  ${path.relative(process.cwd(), opts.profileDir)}`);
  console.log(
    "Note: This opens a visible browser using your own logged-in X session.\n" +
      "      Use a secondary account if desired, and stop if X asks for verification.\n"
  );

  const context = await chromium.launchPersistentContext(opts.profileDir, {
    headless: false,
    viewport: { width: 1280, height: 900 },
  });

  try {
    const page = context.pages()[0] ?? (await context.newPage());
    await page.goto("https://x.com/home", { waitUntil: "domcontentloaded" });
    await sleep(2500);

    // Pause once if the user is not signed in yet
    if (
      page.url().includes("/login") ||
      page.url().includes("/i/flow/login") ||
      !(await page.locator('[data-testid="SideNav_AccountSwitcher_Button"]').isVisible().catch(() => false))
    ) {
      await waitForEnter(
        "\nLog in to X in the opened browser window (complete any verification yourself).\n" +
          "Once your home feed is visible, press ENTER here to start collecting tweets... "
      );
    }

    for (let wIdx = 0; wIdx < windows.length; wIdx++) {
      const win = windows[wIdx];
      const searchQuery = `from:${opts.handle} since:${win.since} until:${win.until} -filter:retweets -filter:replies`;
      const searchUrl = `https://x.com/search?q=${encodeURIComponent(searchQuery)}&src=typed_query&f=live`;

      console.log(
        `\n[Window ${wIdx + 1}/${windows.length}] ${win.since} -> ${win.until}`
      );
      await page.goto(searchUrl, { waitUntil: "domcontentloaded" });
      await sleep(randomBetween(3200, 4800));

      const issue = await detectPageIssue(page);
      if (issue === "login" || issue === "challenge") {
        console.warn(
          `Paused: X redirected to a ${issue} screen. Saving progress (${collected.size} tweets) and stopping cleanly.`
        );
        saveOutput(opts.outPath, collected);
        break;
      }
      if (issue === "ratelimit") {
        console.warn(
          `Paused: X showed a rate-limit / reload error. Saving progress (${collected.size} tweets) and stopping cleanly.`
        );
        saveOutput(opts.outPath, collected);
        break;
      }
      if (issue === "empty") {
        console.log("  No results in this window.");
        continue;
      }

      let windowAdded = 0;
      let idleScrolls = 0;

      for (let s = 0; s < opts.maxScrollsPerWindow; s++) {
        const visible = await extractVisibleTweets(page, opts.handle, searchQuery);
        let newThisScroll = 0;

        for (const t of visible) {
          const prev = collected.get(t.id);
          if (!prev) {
            collected.set(t.id, t);
            windowAdded++;
            newThisScroll++;
          } else if (t.likeCount > prev.likeCount) {
            collected.set(t.id, t);
          }
        }

        if (newThisScroll === 0) {
          idleScrolls++;
        } else {
          idleScrolls = 0;
        }

        // Stop scrolling a window after 4 consecutive scrolls yield no new tweets
        if (idleScrolls >= 4) {
          break;
        }

        await page.evaluate(() => {
          window.scrollBy(0, Math.floor(window.innerHeight * 0.85));
        });
        await sleep(randomBetween(1800, 3200));

        const midIssue = await detectPageIssue(page);
        if (midIssue === "challenge" || midIssue === "login" || midIssue === "ratelimit") {
          console.warn(
            `  Detected ${midIssue} during scroll. Saving progress and exiting.`
          );
          saveOutput(opts.outPath, collected);
          return;
        }
      }

      saveOutput(opts.outPath, collected);
      console.log(
        `  Added ${windowAdded} new tweet(s) in window (total saved: ${collected.size}).`
      );

      if (wIdx + 1 < windows.length) {
        const pause = randomBetween(3500, 6000);
        await sleep(pause);
      }
    }

    console.log(
      `\nDone! Saved ${collected.size} unique @${opts.handle} tweet(s) to ${path.relative(process.cwd(), opts.outPath)}.`
    );
    console.log(
      "Next steps:\n" +
        "  npx tsx scripts/ingest-tweets.ts   # incrementally embeds & upserts ONLY new tweets\n" +
        "  npx tsx scripts/seed-classics.ts   # picks up any newly unlocked classic prophecies"
    );
  } finally {
    await context.close();
  }
}

main().catch((err) => {
  console.error("Playwright scrape failed:", err);
  process.exit(1);
});
