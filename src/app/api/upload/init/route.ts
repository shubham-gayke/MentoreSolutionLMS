import { NextResponse } from "next/server";
import { getAdminSession, isSameSiteSafeRequest } from "@/lib/auth";
import {
  ADMIN_DISPLAY_NAME,
  MAX_FILE_SIZE_BYTES,
  UPLOAD_CHUNK_SIZE_BYTES,
} from "@/lib/constants";
import { detectNoteFormat } from "@/lib/file-utils";
import { DatabaseNotConfiguredError, getDatabase, type LectureNoteDoc } from "@/lib/mongodb";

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
      subject?: string;
      description?: string;
      fileName?: string;
      mimeType?: string;
      sizeBytes?: number;
      totalChunks?: number;
      published?: boolean;
    };

    const title = typeof body.title === "string" ? body.title.trim() : "";
    const subject =
      typeof body.subject === "string" && body.subject.trim()
        ? body.subject.trim()
        : "AWS Cloud Computing";
    const description =
      typeof body.description === "string" ? body.description.trim() : "";
    const fileName = typeof body.fileName === "string" ? body.fileName.trim() : "";
    const sizeBytes = Number(body.sizeBytes);
    const totalChunks = Number(body.totalChunks);
    const published = body.published !== false;

    if (!title || title.length > 160) {
      return NextResponse.json(
        { error: "Title is required (max 160 characters)." },
        { status: 400 }
      );
    }

    if (!fileName) {
      return NextResponse.json({ error: "File name is required." }, { status: 400 });
    }

    const detected = detectNoteFormat(fileName, body.mimeType);
    if (!detected) {
      return NextResponse.json(
        {
          error:
            "Unsupported file type. Upload PDF, Image (PNG/JPG/WEBP/GIF), or PowerPoint (PPT/PPTX).",
        },
        { status: 400 }
      );
    }

    if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: "File size must be between 1 byte and 45 MB." },
        { status: 400 }
      );
    }

    const expectedChunks = Math.ceil(sizeBytes / UPLOAD_CHUNK_SIZE_BYTES);
    if (!Number.isInteger(totalChunks) || totalChunks < 1 || totalChunks > expectedChunks + 1) {
      return NextResponse.json({ error: "Invalid chunk count." }, { status: 400 });
    }

    const db = await getDatabase();
    const now = new Date();
    const doc: LectureNoteDoc = {
      title,
      subject,
      description,
      fileName,
      mimeType: detected.mimeType,
      format: detected.format,
      sizeBytes,
      totalChunks,
      uploadStatus: "uploading",
      published,
      uploadedBy: ADMIN_DISPLAY_NAME,
      createdAt: now,
      updatedAt: now,
    };

    const result = await db.collection<LectureNoteDoc>("lecture_notes").insertOne(doc);

    return NextResponse.json({
      noteId: result.insertedId.toHexString(),
      chunkSizeBytes: UPLOAD_CHUNK_SIZE_BYTES,
    });
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    return NextResponse.json({ error: "Failed to initialize upload." }, { status: 500 });
  }
}
