import { Suspense } from "react";
import { connection } from "next/server";
import SiteHeader from "@/components/SiteHeader";
import StudentPortalClient from "@/components/StudentPortalClient";
import { AWS_DRIVE_PLAYLIST } from "@/lib/constants";
import {
  getDatabase,
  isDatabaseConfigured,
  type LectureNoteDoc,
  toLectureNoteDTO,
  toVideoPlaylistDTO,
  type VideoPlaylistDoc,
} from "@/lib/mongodb";
import type { LectureNoteDTO, VideoPlaylistDTO } from "@/lib/types";

async function PortalContent() {
  await connection();

  let notes: LectureNoteDTO[] = [];
  let playlists: VideoPlaylistDTO[] = [AWS_DRIVE_PLAYLIST];
  const dbConfigured = isDatabaseConfigured();
  let dbConnectionError: string | null = null;

  if (dbConfigured) {
    try {
      const db = await getDatabase();
      const [noteDocs, playlistDocs] = await Promise.all([
        db
          .collection<LectureNoteDoc>("lecture_notes")
          .find({ uploadStatus: "ready", published: true })
          .sort({ createdAt: -1 })
          .toArray(),
        db
          .collection<VideoPlaylistDoc>("video_playlists")
          .find({})
          .sort({ isPrimary: -1, createdAt: 1 })
          .toArray(),
      ]);

      notes = noteDocs.map(toLectureNoteDTO);
      if (playlistDocs.length > 0) {
        playlists = playlistDocs.map(toVideoPlaylistDTO);
      }
    } catch (err) {
      dbConnectionError =
        err instanceof Error ? err.message : "Could not connect to MongoDB Atlas.";
    }
  }

  return (
    <StudentPortalClient
      initialNotes={notes}
      initialPlaylists={playlists}
      dbConfigured={dbConfigured}
      dbConnectionError={dbConnectionError}
    />
  );
}

export default function HomePage() {
  return (
    <div className="min-h-dvh flex flex-col bg-[#fcfbf6]">
      <SiteHeader />
      <Suspense
        fallback={
          <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-16">
            <div className="h-56 rounded-3xl bg-amber-100/50 animate-pulse mb-8" />
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              <div className="h-44 rounded-2xl bg-slate-200/60 animate-pulse" />
              <div className="h-44 rounded-2xl bg-slate-200/60 animate-pulse" />
              <div className="h-44 rounded-2xl bg-slate-200/60 animate-pulse" />
            </div>
          </div>
        }
      >
        <PortalContent />
      </Suspense>
      <footer className="border-t border-amber-200/60 bg-white/80 backdrop-blur-sm py-6 text-center text-xs text-slate-600">
        <div className="max-w-7xl mx-auto px-4">
          Mentore Solution • All lecture notes are protected in read-only canvas view.
        </div>
      </footer>
    </div>
  );
}
