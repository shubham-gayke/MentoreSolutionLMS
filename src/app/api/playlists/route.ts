import { connection, NextResponse } from "next/server";
import { getAdminSession, isSameSiteSafeRequest } from "@/lib/auth";
import { AWS_DRIVE_PLAYLIST } from "@/lib/constants";
import {
  DatabaseNotConfiguredError,
  getDatabase,
  isDatabaseConfigured,
  toVideoPlaylistDTO,
  type VideoPlaylistDoc,
} from "@/lib/mongodb";

export async function GET() {
  await connection();
  if (!isDatabaseConfigured()) {
    return NextResponse.json({
      playlists: [AWS_DRIVE_PLAYLIST],
      dbConfigured: false,
    });
  }

  try {
    const db = await getDatabase();
    const docs = await db
      .collection<VideoPlaylistDoc>("video_playlists")
      .find({})
      .sort({ isPrimary: -1, createdAt: 1 })
      .toArray();

    return NextResponse.json({
      playlists: docs.length > 0 ? docs.map(toVideoPlaylistDTO) : [AWS_DRIVE_PLAYLIST],
      dbConfigured: true,
    });
  } catch {
    return NextResponse.json({
      playlists: [AWS_DRIVE_PLAYLIST],
      dbConfigured: false,
    });
  }
}

export async function POST(request: Request) {
  if (!isSameSiteSafeRequest(request)) {
    return NextResponse.json({ error: "Forbidden cross-site request." }, { status: 403 });
  }

  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Admin authentication required." }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      title?: string;
      topic?: string;
      description?: string;
      driveUrl?: string;
    };

    const title = typeof body.title === "string" ? body.title.trim() : "";
    const topic =
      typeof body.topic === "string" && body.topic.trim()
        ? body.topic.trim()
        : "AWS Cloud Computing";
    const description =
      typeof body.description === "string" ? body.description.trim() : "";
    const driveUrl = typeof body.driveUrl === "string" ? body.driveUrl.trim() : "";

    if (!title || !driveUrl) {
      return NextResponse.json(
        { error: "Playlist title and Google Drive / Video URL are required." },
        { status: 400 }
      );
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(driveUrl);
    } catch {
      return NextResponse.json({ error: "Please enter a valid HTTPS URL." }, { status: 400 });
    }
    if (parsedUrl.protocol !== "https:") {
      return NextResponse.json({ error: "URL must use HTTPS." }, { status: 400 });
    }

    const db = await getDatabase();
    const doc: VideoPlaylistDoc = {
      title: title.slice(0, 140),
      topic: topic.slice(0, 80),
      description: description.slice(0, 400),
      driveUrl: parsedUrl.toString(),
      isPrimary: false,
      createdAt: new Date(),
    };

    const result = await db
      .collection<VideoPlaylistDoc>("video_playlists")
      .insertOne(doc);

    return NextResponse.json({
      playlist: toVideoPlaylistDTO({ ...doc, _id: result.insertedId }),
    });
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    return NextResponse.json({ error: "Failed to add video playlist." }, { status: 500 });
  }
}
