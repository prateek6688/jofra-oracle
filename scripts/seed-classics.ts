import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();

import { createClient } from "@supabase/supabase-js";

interface ClassicSeed {
  title: string;
  event_date: string;
  event_summary: string;
  category: string;
  display_order: number;
  /** Exact or partial phrase to locate the real tweet_id inside the `tweets` table */
  matchPatterns: string[];
  /** Optional explicit override for a verified tweet ID */
  tweet_id?: string;
}

const CLASSICS: ClassicSeed[] = [
  // Verified classics present in the 2021-2026 Apify export
  {
    title: "15 All Out?! (BBL Collapse)",
    event_date: "2022-12-16",
    event_summary:
      "Sydney Thunder were bowled out for 15 — the lowest total in men's T20 history — and Jofra summed up every cricket fan's reaction in three words.",
    category: "Collapse",
    display_order: 1,
    matchPatterns: ["15 all out"],
    tweet_id: "1603719116153659394",
  },
  {
    title: "What Is Going On (IND vs PAK MCG)",
    event_date: "2022-10-23",
    event_summary:
      "During Virat Kohli's miraculous MCG chase against Pakistan at the 2022 T20 World Cup, Jofra tweeted what 1.4 billion viewers were yelling at their screens.",
    category: "World Cup",
    display_order: 2,
    matchPatterns: ["what is going on"],
    tweet_id: "1584150377254907906",
  },
  {
    title: "Well Played Zim (MCG Upset)",
    event_date: "2022-10-27",
    event_summary:
      "Zimbabwe stunned Pakistan by 1 run in Perth during the 2022 T20 World Cup, earning this instant classic salute from Jofra.",
    category: "World Cup",
    display_order: 3,
    matchPatterns: ["well played zim"],
    tweet_id: "1585641257002336256",
  },
  {
    title: "Jos Has a Cheat Code",
    event_date: "2022-04-22",
    event_summary:
      "Jos Buttler smashed back-to-back IPL 2022 centuries for Rajasthan Royals, prompting Jofra to accuse his teammate of using a cheat code.",
    category: "IPL",
    display_order: 4,
    matchPatterns: ["jos has a cheat code"],
    tweet_id: "1517524662124781571",
  },
  {
    title: "Pakistan's Bowling Was Exceptional",
    event_date: "2021-10-26",
    event_summary:
      "During the 2021 T20 World Cup, Shaheen Afridi and Pakistan's pace attack tore through opposition top orders — and Jofra tipped his cap.",
    category: "World Cup",
    display_order: 5,
    matchPatterns: ["pakistan’s bowling has been exceptional", "pakistan's bowling"],
    tweet_id: "1453025121560670217",
  },
  {
    title: "8 Overs of Mujeeb & Rash?",
    event_date: "2021-10-25",
    event_summary:
      "Facing Afghanistan's spin twins Mujeeb Ur Rahman and Rashid Khan in a T20 match — Jofra simply wished the batters good luck.",
    category: "Prophecy",
    display_order: 6,
    matchPatterns: ["8 overs of mujeeb and rash"],
    tweet_id: "1452669601804849157",
  },
  {
    title: "2022 T20 World Cup Champions",
    event_date: "2022-11-13",
    event_summary:
      "After England defeated Pakistan at the MCG to lift the 2022 T20 World Cup, Jofra congratulated his teammates on an unforgettable campaign.",
    category: "World Cup",
    display_order: 7,
    matchPatterns: ["amazing campaign , congrats to all involved"],
    tweet_id: "1591757097682747392",
  },
  {
    title: "What Did Mo's Bat Have for Breakfast",
    event_date: "2022-05-20",
    event_summary:
      "Moeen Ali detonated a blistering IPL knock for CSK and Jofra demanded to know what his bat ate that morning.",
    category: "IPL",
    display_order: 8,
    matchPatterns: ["mo’s bat have for breakfast", "mo's bat"],
    tweet_id: "1527656991111495681",
  },
  {
    title: "Stolen Cricket Ball Curse",
    event_date: "2022-12-20",
    event_summary:
      "Peak Jofra Archer energy: calmly putting a flat-tire hex on whoever walked off with his training cricket ball.",
    category: "Viral",
    display_order: 9,
    matchPatterns: ["stole my cricket ball"],
    tweet_id: "1605282708632092675",
  },
  {
    title: "The Serenity Prayer (Pinned)",
    event_date: "2015-10-02",
    event_summary:
      "Jofra's iconic 2015 pinned tweet — endlessly quote-tweeted by fans after injuries, rainouts, and heartbreaking collapses.",
    category: "Viral",
    display_order: 10,
    matchPatterns: ["accept the things i cant change"],
    tweet_id: "649887254731730944",
  },
  // Classic 2013-2019 archive prophecies (auto-seeded if older exports are added)
  {
    title: "The Super Over Prophecy",
    event_date: "2019-07-14",
    event_summary:
      "England won the 2019 Cricket World Cup Final on boundary count after the greatest Super Over ever — bowled by Jofra Archer himself.",
    category: "World Cup",
    display_order: 11,
    matchPatterns: ["wouldn't mind the super over", "super over"],
  },
  {
    title: "Finch Goes (2019 Semi-Final)",
    event_date: "2019-07-11",
    event_summary:
      "In the 2019 World Cup semi-final at Edgbaston, Jofra trapped Australia captain Aaron Finch LBW for a golden duck — just like his 2014 tweet said.",
    category: "World Cup",
    display_order: 12,
    matchPatterns: ["finch goes"],
  },
  {
    title: "Australia 2 for 10 :/",
    event_date: "2019-07-11",
    event_summary:
      "Minutes after England struck early in the World Cup semi-final, Australia collapsed to 10/2, reviving Jofra's 2013 live-tweet verbatim.",
    category: "World Cup",
    display_order: 13,
    matchPatterns: ["2 for 10"],
  },
  {
    title: "6666 vs CSK",
    event_date: "2020-09-22",
    event_summary:
      "During IPL 2020, Jofra smashed four consecutive sixes off Lungi Ngidi in the 20th over — fulfilling his cryptic 2015 '6666' tweet.",
    category: "IPL",
    display_order: 14,
    matchPatterns: ["6666"],
  },
  {
    title: "Played Stokes (Headingley 2019)",
    event_date: "2019-08-25",
    event_summary:
      "After Ben Stokes pulled off the miraculous 135* Headingley Ashes heist, Jofra's 2013 two-word tweet resurfaced right on cue.",
    category: "Prophecy",
    display_order: 15,
    matchPatterns: ["played stokes"],
    tweet_id: "412794971746750464",
  },
  {
    title: "Best Run Chase I See in My Life",
    event_date: "2013-10-16",
    event_summary:
      "Every time cricket delivers an impossible fourth-innings or final-over miracle chase, this 2013 Jofra quote returns to the timeline.",
    category: "Prophecy",
    display_order: 16,
    matchPatterns: ["best run chase i see in my life"],
    tweet_id: "390499944274333697",
  },
];

async function main() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseSecret = process.env.SUPABASE_SECRET_KEY;

  if (!supabaseUrl || !supabaseSecret) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY in .env.local"
    );
  }

  const supabase = createClient(supabaseUrl, supabaseSecret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { count, error: countError } = await supabase
    .from("tweets")
    .select("*", { count: "exact", head: true });

  if (countError) {
    throw new Error(`Failed to query tweets table: ${countError.message}`);
  }

  if (!count || count === 0) {
    console.error(
      "The `tweets` table is currently empty. Run `npx tsx scripts/ingest-tweets.ts` first."
    );
    process.exit(1);
  }

  let seeded = 0;
  let skipped = 0;

  for (const classic of CLASSICS) {
    let resolvedTweetId: string | null = null;

    // Verify explicit override exists in DB before using it
    if (classic.tweet_id) {
      const { data: exact } = await supabase
        .from("tweets")
        .select("tweet_id, content")
        .eq("tweet_id", classic.tweet_id)
        .maybeSingle();

      if (exact?.tweet_id) {
        resolvedTweetId = exact.tweet_id;
        console.log(
          `Verified "${classic.title}" -> ${exact.tweet_id} ("${exact.content.slice(0, 60)}")`
        );
      }
    }

    if (!resolvedTweetId) {
      for (const pattern of classic.matchPatterns) {
        const { data: match, error } = await supabase
          .from("tweets")
          .select("tweet_id, content")
          .ilike("content", `%${pattern}%`)
          .order("tweeted_at", { ascending: true })
          .limit(1)
          .maybeSingle();

        if (error) {
          console.warn(
            `Lookup error for "${classic.title}" (${pattern}): ${error.message}`
          );
          continue;
        }

        if (match?.tweet_id) {
          resolvedTweetId = match.tweet_id;
          console.log(
            `Matched "${classic.title}" -> ${match.tweet_id} ("${match.content.slice(0, 60)}")`
          );
          break;
        }
      }
    }

    if (!resolvedTweetId) {
      console.warn(
        `Skipped "${classic.title}" — not present in current archive export.`
      );
      skipped++;
      continue;
    }

    const { data: existing } = await supabase
      .from("golden_classics")
      .select("id")
      .eq("title", classic.title)
      .maybeSingle();

    if (existing?.id) {
      const { error } = await supabase
        .from("golden_classics")
        .update({
          event_date: classic.event_date,
          event_summary: classic.event_summary,
          tweet_id: resolvedTweetId,
          category: classic.category,
          display_order: classic.display_order,
        })
        .eq("id", existing.id);

      if (error) {
        throw new Error(`Failed updating "${classic.title}": ${error.message}`);
      }
      console.log(`Updated existing classic: "${classic.title}"`);
    } else {
      const { error } = await supabase.from("golden_classics").insert({
        title: classic.title,
        event_date: classic.event_date,
        event_summary: classic.event_summary,
        tweet_id: resolvedTweetId,
        category: classic.category,
        display_order: classic.display_order,
      });

      if (error) {
        throw new Error(`Failed inserting "${classic.title}": ${error.message}`);
      }
      console.log(`Inserted classic: "${classic.title}"`);
    }

    seeded++;
  }

  console.log(
    `Finished seeding golden_classics: ${seeded} seeded/updated, ${skipped} skipped.`
  );
}

main().catch((err) => {
  console.error("Seed classics failed:", err);
  process.exit(1);
});
