import { connection, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import {
  DatabaseNotConfiguredError,
  getDatabase,
  isDatabaseConfigured,
  type LectureNoteDoc,
  toLectureNoteDTO,
} from "@/lib/mongodb";

export async function GET(request: Request) {
  await connection();
  if (!isDatabaseConfigured()) {
    return NextResponse.json({
      notes: [],
      dbConfigured: false,
    });
  }

  try {
    const url = new URL(request.url);
    const scope = url.searchParams.get("scope");
    const isAdminScope = scope === "admin";
    const session = isAdminScope ? await getAdminSession() : null;

    if (isAdminScope && !session) {
      return NextResponse.json({ error: "Admin authentication required." }, { status: 401 });
    }

    const db = await getDatabase();
    const filter = isAdminScope
      ? { uploadStatus: "ready" as const }
      : { uploadStatus: "ready" as const, published: true };

    const docs = await db
      .collection<LectureNoteDoc>("lecture_notes")
      .find(filter)
      .sort({ createdAt: -1 })
      .toArray();

    return NextResponse.json({
      notes: docs.map(toLectureNoteDTO),
      dbConfigured: true,
    });
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      return NextResponse.json({ notes: [], dbConfigured: false });
    }
    console.error("[GET /api/materials] MongoDB error:", err);
    return NextResponse.json(
      { error: "Failed to load lecture notes from MongoDB Atlas." },
      { status: 500 }
    );
  }
}
