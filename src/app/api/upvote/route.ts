import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { id?: string };
    const id = typeof body.id === "string" ? body.id.trim() : "";

    if (!id || !UUID_REGEX.test(id)) {
      return NextResponse.json(
        { error: "Valid reaction id (UUID) is required." },
        { status: 400 }
      );
    }

    const supabaseAdmin = getSupabaseAdmin();

    const { data: existing, error: fetchError } = await supabaseAdmin
      .from("news_reactions")
      .select("id, upvotes")
      .eq("id", id)
      .maybeSingle();

    if (fetchError) {
      return NextResponse.json(
        { error: fetchError.message },
        { status: 500 }
      );
    }

    if (!existing) {
      return NextResponse.json(
        { error: "Reaction not found." },
        { status: 404 }
      );
    }

    const nextUpvotes = (Number(existing.upvotes) || 0) + 1;

    const { data: updated, error: updateError } = await supabaseAdmin
      .from("news_reactions")
      .update({ upvotes: nextUpvotes })
      .eq("id", id)
      .select("id, upvotes")
      .single();

    if (updateError) {
      return NextResponse.json(
        { error: updateError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      id: updated.id,
      upvotes: updated.upvotes,
    });
  } catch (err) {
    console.error("POST /api/upvote error:", err);
    return NextResponse.json(
      { error: "Failed to increment upvote." },
      { status: 500 }
    );
  }
}
