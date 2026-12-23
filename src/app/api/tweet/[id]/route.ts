import { NextResponse } from "next/server";
import { hydrateTweetMetadata } from "@/lib/tweets";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const tweetId = (id ?? "").trim();

    if (!/^\d+$/.test(tweetId)) {
      return NextResponse.json({ error: "Invalid tweet ID." }, { status: 400 });
    }

    const metadata = await hydrateTweetMetadata(tweetId);
    if (!metadata) {
      return NextResponse.json(
        { error: "Tweet metadata unavailable." },
        { status: 404 }
      );
    }

    return NextResponse.json({ tweet: metadata });
  } catch (err) {
    console.error("GET /api/tweet/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to hydrate tweet metadata." },
      { status: 500 }
    );
  }
}
