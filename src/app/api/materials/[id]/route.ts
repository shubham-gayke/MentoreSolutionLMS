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

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid lecture note id." }, { status: 400 });
  }

  try {
    const db = await getDatabase();
    const note = await db
      .collection<LectureNoteDoc>("lecture_notes")
      .findOne({ _id: new ObjectId(id), uploadStatus: "ready" });

    if (!note) {
      return NextResponse.json({ error: "Lecture note not found." }, { status: 404 });
    }

    if (!note.published) {
      const session = await getAdminSession();
      if (!session) {
        return NextResponse.json({ error: "Lecture note not found." }, { status: 404 });
      }
    }

    return NextResponse.json({ note: toLectureNoteDTO(note) });
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    return NextResponse.json({ error: "Failed to fetch lecture note." }, { status: 500 });
  }
}

export async function PATCH(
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
    return NextResponse.json({ error: "Invalid lecture note id." }, { status: 400 });
  }

  try {
    const body = (await request.json()) as {
      title?: string;
      subject?: string;
      description?: string;
      published?: boolean;
    };

    const update: Partial<LectureNoteDoc> = { updatedAt: new Date() };
    if (typeof body.title === "string" && body.title.trim()) {
      update.title = body.title.trim().slice(0, 160);
    }
    if (typeof body.subject === "string" && body.subject.trim()) {
      update.subject = body.subject.trim().slice(0, 80);
    }
    if (typeof body.description === "string") {
      update.description = body.description.trim().slice(0, 600);
    }
    if (typeof body.published === "boolean") {
      update.published = body.published;
    }

    const db = await getDatabase();
    const result = await db
      .collection<LectureNoteDoc>("lecture_notes")
      .findOneAndUpdate(
        { _id: new ObjectId(id) },
        { $set: update },
        { returnDocument: "after" }
      );

    if (!result) {
      return NextResponse.json({ error: "Lecture note not found." }, { status: 404 });
    }

    return NextResponse.json({ note: toLectureNoteDTO(result) });
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    return NextResponse.json({ error: "Failed to update lecture note." }, { status: 500 });
  }
}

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
    return NextResponse.json({ error: "Invalid lecture note id." }, { status: 400 });
  }

  try {
    const db = await getDatabase();
    const noteObjectId = new ObjectId(id);

    const [deletedNote] = await Promise.all([
      db.collection<LectureNoteDoc>("lecture_notes").deleteOne({ _id: noteObjectId }),
      db.collection<LectureChunkDoc>("lecture_chunks").deleteMany({ noteId: noteObjectId }),
    ]);

    if (deletedNote.deletedCount === 0) {
      return NextResponse.json({ error: "Lecture note not found." }, { status: 404 });
    }

    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    return NextResponse.json({ error: "Failed to delete lecture note." }, { status: 500 });
  }
}
