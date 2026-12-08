import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import { getAdminSession, isSameSiteSafeRequest } from "@/lib/auth";
import {
  DatabaseNotConfiguredError,
  getDatabase,
  type VideoPlaylistDoc,
} from "@/lib/mongodb";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSameSiteSafeRequest(request)) {
    return NextResponse.json({ error: "Forbidden cross-site request." }, { status: 403 });
  }

  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Admin authentication required." }, { status: 401 });
  }

  const { id } = await context.params;
  if (!ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid playlist id." }, { status: 400 });
  }

  try {
    const db = await getDatabase();
    const existing = await db
      .collection<VideoPlaylistDoc>("video_playlists")
      .findOne({ _id: new ObjectId(id) });

    if (!existing) {
      return NextResponse.json({ error: "Playlist not found." }, { status: 404 });
    }

    if (existing.isPrimary) {
      return NextResponse.json(
        { error: "Primary AWS Cloud Computing Google Drive playlist cannot be deleted." },
        { status: 400 }
      );
    }

    await db.collection<VideoPlaylistDoc>("video_playlists").deleteOne({ _id: new ObjectId(id) });
    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    return NextResponse.json({ error: "Failed to delete playlist." }, { status: 500 });
  }
}
