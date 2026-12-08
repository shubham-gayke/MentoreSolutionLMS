import type { LectureNoteDTO } from "./types";

export interface ProtectedDocumentPayload {
  note: LectureNoteDTO;
  bytes: Uint8Array;
}

export async function fetchProtectedDocument(
  noteId: string,
  onProgress?: (loaded: number, total: number) => void,
  signal?: AbortSignal
): Promise<ProtectedDocumentPayload> {
  const tokenRes = await fetch(`/api/materials/${noteId}/token`, {
    method: "POST",
    cache: "no-store",
    signal,
  });

  if (!tokenRes.ok) {
    const errBody = (await tokenRes.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || "Unable to open protected lecture note.");
  }

  const tokenData = (await tokenRes.json()) as {
    token: string;
    maskKey: number;
    note: LectureNoteDTO;
  };

  const { token, maskKey, note } = tokenData;
  const totalChunks = note.totalChunks;
  const unmaskedChunks: Uint8Array[] = new Array(totalChunks);
  let totalLength = 0;

  for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
    const res = await fetch(`/api/materials/${noteId}/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, chunkIndex }),
      cache: "no-store",
      signal,
    });

    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errBody.error || `Failed to load document segment ${chunkIndex + 1}.`);
    }

    const masked = new Uint8Array(await res.arrayBuffer());
    const keyByte = (maskKey + chunkIndex * 17) & 0xff;
    for (let i = 0; i < masked.length; i++) {
      masked[i] = masked[i] ^ keyByte;
    }

    unmaskedChunks[chunkIndex] = masked;
    totalLength += masked.length;
    onProgress?.(chunkIndex + 1, totalChunks);
  }

  const combined = new Uint8Array(totalLength);
  let offset = 0;
  for (const part of unmaskedChunks) {
    combined.set(part, offset);
    offset += part.length;
  }

  return { note, bytes: combined };
}
