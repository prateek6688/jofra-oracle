import { TAG_DICTIONARY } from "./constants";

/**
 * Lightweight keyword dictionary tagger for Jofra Archer's tweets.
 * Returns deduplicated lowercase tags matching the tweet content.
 */
export function extractTags(text: string): string[] {
  const normalized = ` ${text.toLowerCase().replace(/[^a-z0-9\s]/g, " ")} `;
  const matched: string[] = [];

  for (const [tag, keywords] of Object.entries(TAG_DICTIONARY)) {
    const hit = keywords.some((kw) => {
      if (kw.includes(" ")) {
        return normalized.includes(` ${kw} `);
      }
      // Whole-word match for short tokens like "mi", "rr", "ro", "wc", "ump"
      if (kw.length <= 3) {
        return normalized.includes(` ${kw} `);
      }
      return normalized.includes(kw);
    });

    if (hit) {
      matched.push(tag);
    }
  }

  return matched;
}
