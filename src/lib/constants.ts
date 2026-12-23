export const JOFRA_HANDLE = "JofraArcher";

export const RSS_FEEDS = [
  {
    name: "ESPNcricinfo",
    url: "https://www.espncricinfo.com/rss/content/story/feeds/0.xml",
  },
  {
    name: "BBC Sport Cricket",
    url: "https://feeds.bbci.co.uk/sport/cricket/rss.xml",
  },
] as const;

export const TAG_DICTIONARY: Record<string, string[]> = {
  rain: ["rain", "rainy", "raining", "drizzle", "wet", "weather", "washed out", "flood", "storm", "thunder", "dls", "covers"],
  collapse: ["collapse", "all out", "wasted", "choke", "choking", "10 for", "2 for", "3 for", "5 for", "batting", "gone", "embarrassing", "pathetic", "disaster"],
  umpire: ["umpire", "ump", "ref", "referee", "drs", "review", "blind", "robbed", "robbery", "lbw", "wide", "no ball", "decision", "third umpire"],
  kohli: ["kohli", "virat", "king", "rcb", "cheeku"],
  rohit: ["rohit", "sharma", "hitman", "ro", "mumbai", "mi"],
  dhoni: ["dhoni", "msd", "thala", "csk", "chennai", "mahi"],
  smith: ["smith", "smudge", "steven smith", "steve smith"],
  bumrah: ["bumrah", "boom", "jasprit", "yorker"],
  ipl: ["ipl", "rajasthan", "royals", "rr", "csk", "mi", "rcb", "kkr", "srh", "dc", "pbks", "lsg", "gt", "auction", "orange cap", "purple cap"],
  injury: ["injury", "injured", "hurt", "pain", "hamstring", "elbow", "back", "scan", "hospital", "doctor", "ruled out", "broken", "sprain", "niggle"],
  catch: ["catch", "dropped", "drop", "fielding", "fielder", "diving", "boundary", "slip", "sitter", "butterfingers", "caught"],
  sleep: ["sleep", "sleeping", "nap", "bed", "tired", "exhausted", "early morning", "awake", "insomnia", "dream", "alarm", "zzz", "pillow"],
  script: ["script", "scripted", "rigged", "fixed", "writer", "writers", "movie", "plot", "twist", "drama", "unbelievable", "cinema", "classic"],
  worldcup: ["world cup", "worldcup", "wc", "semi final", "semifinal", "final", "super over", "trophy", "icc", "champions"],
};

export const SITUATION_PLAYERS = [
  "Kohli",
  "Rohit",
  "Dhoni",
  "Bumrah",
  "Steve Smith",
  "Ben Stokes",
  "Root",
  "Cummins",
  "England",
  "India",
  "Australia",
  "Pakistan",
  "RCB",
  "MI",
  "CSK",
] as const;

export const SITUATION_EVENTS = [
  "Epic batting collapse",
  "Dropped sitter catch",
  "Rain stops play",
  "Shocking umpire call",
  "Last-ball thriller",
  "Super over chaos",
  "Player gets injured",
  "Bouncer hits helmet",
  "Unexpected comeback",
  "Dead pitch draw",
  "Auction drama",
  "Trophy choke",
] as const;

export const SITUATION_MOODS = [
  "Unbothered / sleepy",
  "Cryptic prophecy",
  "Pure disbelief",
  "Sarcastic & dry",
  "Hyped",
  "Done with everyone",
] as const;

export const SAMPLE_SEARCHES = [
  "England collapsed losing 4 wickets in 12 balls",
  "Rain ruins another thrilling chase at Lord's",
  "Horrendous umpire decision before DRS",
  "Last over thriller needs 16 off 6",
  "Batter drops the easiest catch of the match",
] as const;

export const SEARCH_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
export const MAX_RSS_ARTICLES_PER_RUN = 3;
