# Jofra Oracle

Match live cricket news and chaotic match moments to Jofra Archer's eerily prophetic historical tweets using **Supabase pgvector** and the **Google Gemini API** ($0 free-tier friendly).

## Stack
- **Next.js App Router** + TypeScript + Tailwind CSS v4
- **Supabase** (`@supabase/supabase-js`) + `pgvector`
- **Google Gemini** (`@google/genai`): `gemini-embedding-001` (768-dim) & `gemini-2.5-flash`
- **Tweet cards**: `react-tweet` with `https://api.fxtwitter.com/2/status/{tweet_id}` fallback & DB caching (`tweets.syndication_json`)
- **RSS**: `rss-parser` for ESPNcricinfo & BBC Sport Cricket
- **Automation**: GitHub Actions cron every 15 minutes

## Environment Variables (`.env.local`)
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SECRET_KEY`
- `GEMINI_API_KEY`
- `CRON_SECRET`

## Setup (once `data/jofra_raw.json` is ready)
1. Install Node.js 20+ (if not installed) and dependencies:
   ```bash
   npm install
   ```
2. Run the one-time tweet ingestion script (embeds in batches of 50 with a 2s delay):
   ```bash
   npm run ingest:tweets
   ```
3. Seed the Golden Classics Hall of Fame (matches real `tweet_id`s from your ingested `tweets` table):
   ```bash
   npm run seed:classics
   ```
4. Start the dev server:
   ```bash
   npm run dev
   ```
5. Test RSS ingestion locally:
   ```bash
   curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/ingest-rss
   ```

## GitHub Actions Cron Setup
Add two repository secrets in GitHub → Settings → Secrets and variables → Actions:
- `VERCEL_APP_URL` — your deployed Vercel URL (e.g., `https://jofra-oracle.vercel.app`)
- `CRON_SECRET` — matching value from your environment variables

The workflow [`.github/workflows/ingest-rss.yml`](.github/workflows/ingest-rss.yml) runs every 15 minutes and supports manual `workflow_dispatch`.
