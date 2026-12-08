import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import { getAdminSession, isSameSiteSafeRequest } from "@/lib/auth";
import {
  DatabaseNotConfiguredError,
  getDatabase,
  type LectureChunkDoc,
  type LectureNoteDoc,
  toLectureNoteDTO,
} from "@/lib/mongodb";

export async function POST(request: Request) {
  if (!isSameSiteSafeRequest(request)) {
    return NextResponse.json({ error: "Forbidden cross-site request." }, { status: 403 });
  }

  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Admin authentication required." }, { status: 401 });
  }

  try {
    const body = (await request.json()) as { noteId?: string };
    if (!body.noteId || !ObjectId.isValid(body.noteId)) {
      return NextResponse.json({ error: "Invalid noteId." }, { status: 400 });
    }

    const db = await getDatabase();
    const noteObjectId = new ObjectId(body.noteId);
    const note = await db
      .collection<LectureNoteDoc>("lecture_notes")
      .findOne({ _id: noteObjectId });

    if (!note) {
      return NextResponse.json({ error: "Lecture note not found." }, { status: 404 });
    }

    const chunkCount = await db
      .collection<LectureChunkDoc>("lecture_chunks")
      .countDocuments({ noteId: noteObjectId });

    if (chunkCount !== note.totalChunks) {
      return NextResponse.json(
        {
          error: `Upload incomplete (${chunkCount}/${note.totalChunks} chunks received).`,
        },
        { status: 400 }
      );
    }

    const updatedAt = new Date();
    await db
      .collection<LectureNoteDoc>("lecture_notes")
      .updateOne(
        { _id: noteObjectId },
        { $set: { uploadStatus: "ready", updatedAt } }
      );

    return NextResponse.json({
      note: toLectureNoteDTO({
        ...note,
        uploadStatus: "ready",
        updatedAt,
      }),
    });
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    return NextResponse.json({ error: "Failed to finalize upload." }, { status: 500 });
  }
}
