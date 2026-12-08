import { Binary, ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import { getAdminSession, isSameSiteSafeRequest } from "@/lib/auth";
import { UPLOAD_CHUNK_SIZE_BYTES } from "@/lib/constants";
import {
  DatabaseNotConfiguredError,
  getDatabase,
  type LectureChunkDoc,
  type LectureNoteDoc,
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
    const formData = await request.formData();
    const noteIdRaw = formData.get("noteId");
    const chunkIndexRaw = formData.get("chunkIndex");
    const chunkFile = formData.get("chunk");

    if (typeof noteIdRaw !== "string" || !ObjectId.isValid(noteIdRaw)) {
      return NextResponse.json({ error: "Invalid noteId." }, { status: 400 });
    }

    const chunkIndex = Number(chunkIndexRaw);
    if (!Number.isInteger(chunkIndex) || chunkIndex < 0) {
      return NextResponse.json({ error: "Invalid chunkIndex." }, { status: 400 });
    }

    if (!(chunkFile instanceof Blob)) {
      return NextResponse.json({ error: "Missing chunk binary." }, { status: 400 });
    }

    const arrayBuffer = await chunkFile.arrayBuffer();
    if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > UPLOAD_CHUNK_SIZE_BYTES + 1024) {
      return NextResponse.json({ error: "Invalid chunk size." }, { status: 400 });
    }

    const db = await getDatabase();
    const noteObjectId = new ObjectId(noteIdRaw);
    const note = await db
      .collection<LectureNoteDoc>("lecture_notes")
      .findOne({ _id: noteObjectId });

    if (!note || note.uploadStatus !== "uploading" || chunkIndex >= note.totalChunks) {
      return NextResponse.json({ error: "Upload session not found or closed." }, { status: 404 });
    }

    const buffer = Buffer.from(arrayBuffer);
    await db.collection<LectureChunkDoc>("lecture_chunks").updateOne(
      { noteId: noteObjectId, chunkIndex },
      {
        $set: {
          noteId: noteObjectId,
          chunkIndex,
          data: new Binary(buffer),
          sizeBytes: buffer.byteLength,
          createdAt: new Date(),
        },
      },
      { upsert: true }
    );

    return NextResponse.json({ ok: true, chunkIndex });
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    return NextResponse.json({ error: "Failed to store file chunk." }, { status: 500 });
  }
}
