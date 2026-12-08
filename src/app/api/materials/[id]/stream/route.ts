import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import { isSameSiteSafeRequest, verifyViewerToken } from "@/lib/auth";
import {
  DatabaseNotConfiguredError,
  getDatabase,
  type LectureChunkDoc,
} from "@/lib/mongodb";

// Reject direct GET downloads cleanly
export async function GET() {
  return NextResponse.json(
    { error: "Direct file downloads are disabled. Use the protected in-app viewer." },
    { status: 403 }
  );
}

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
    const body = (await request.json()) as { token?: string; chunkIndex?: number };
    const verified = verifyViewerToken(body.token, id);
    if (!verified) {
      return NextResponse.json(
        { error: "Viewer session expired. Reload the page to continue reading." },
        { status: 401 }
      );
    }

    const chunkIndex = Number(body.chunkIndex);
    if (!Number.isInteger(chunkIndex) || chunkIndex < 0) {
      return NextResponse.json({ error: "Invalid chunkIndex." }, { status: 400 });
    }

    const db = await getDatabase();
    const chunk = await db
      .collection<LectureChunkDoc>("lecture_chunks")
      .findOne({ noteId: new ObjectId(id), chunkIndex });

    if (!chunk) {
      return NextResponse.json({ error: "Chunk not found." }, { status: 404 });
    }

    // Extract raw bytes and apply lightweight per-session XOR obfuscation
    // so casual network inspection does not yield a directly playable file
    const rawBuffer = Buffer.from(chunk.data.buffer);
    const keyByte = (verified.maskKey + (chunkIndex * 17)) & 0xff;
    const masked = new Uint8Array(rawBuffer.length);
    for (let i = 0; i < rawBuffer.length; i++) {
      masked[i] = rawBuffer[i] ^ keyByte;
    }

    return new NextResponse(masked, {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Cache-Control": "no-store, no-cache, must-revalidate, private",
        "Content-Disposition": "inline",
        "X-Content-Type-Options": "nosniff",
        "Cross-Origin-Resource-Policy": "same-origin",
      },
    });
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    return NextResponse.json({ error: "Failed to stream protected chunk." }, { status: 500 });
  }
}
