import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import {
  getAdminSession,
  isSameSiteSafeRequest,
  issueViewerToken,
} from "@/lib/auth";
import {
  DatabaseNotConfiguredError,
  getDatabase,
  type LectureNoteDoc,
  toLectureNoteDTO,
} from "@/lib/mongodb";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSameSiteSafeRequest(request)) {
    return NextResponse.json({ error: "Forbidden cross-site request." }, { status: 403 });
  }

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
        return NextResponse.json({ error: "Lecture note is not published." }, { status: 403 });
      }
    }

    const { token, maskKey, expiresAt } = issueViewerToken(id);
    const response = NextResponse.json({
      token,
      maskKey,
      expiresAt,
      note: toLectureNoteDTO(note),
    });

    response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
    return response;
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    return NextResponse.json({ error: "Failed to create viewer session." }, { status: 500 });
  }
}
