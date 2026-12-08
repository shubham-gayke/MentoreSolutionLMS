import type { NoteFormat } from "./types";

const EXTENSION_MAP: Record<string, { format: NoteFormat; mimeType: string }> = {
  pdf: { format: "pdf", mimeType: "application/pdf" },
  png: { format: "image", mimeType: "image/png" },
  jpg: { format: "image", mimeType: "image/jpeg" },
  jpeg: { format: "image", mimeType: "image/jpeg" },
  webp: { format: "image", mimeType: "image/webp" },
  gif: { format: "image", mimeType: "image/gif" },
  ppt: { format: "ppt", mimeType: "application/vnd.ms-powerpoint" },
  pptx: {
    format: "ppt",
    mimeType:
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  },
};

export function detectNoteFormat(
  fileName: string,
  declaredMime?: string
): { format: NoteFormat; mimeType: string; extension: string } | null {
  const ext = fileName.split(".").pop()?.toLowerCase().trim() || "";
  if (ext && EXTENSION_MAP[ext]) {
    return {
      format: EXTENSION_MAP[ext].format,
      mimeType: declaredMime && declaredMime.trim() ? declaredMime : EXTENSION_MAP[ext].mimeType,
      extension: ext,
    };
  }
  return null;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, idx);
  return `${val >= 10 || idx === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`;
}
