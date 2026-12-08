export type NoteFormat = "pdf" | "image" | "ppt";

export interface LectureNoteDTO {
  id: string;
  title: string;
  subject: string;
  description: string;
  fileName: string;
  mimeType: string;
  format: NoteFormat;
  sizeBytes: number;
  totalChunks: number;
  published: boolean;
  uploadedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface VideoPlaylistDTO {
  id: string;
  title: string;
  topic: string;
  description: string;
  driveUrl: string;
  isPrimary: boolean;
  createdAt?: string;
}
