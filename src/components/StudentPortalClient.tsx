"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Cloud,
  ExternalLink,
  Eye,
  FileImage,
  FileText,
  Lock,
  Presentation,
  Search,
  ShieldCheck,
  Sparkles,
  Video,
} from "lucide-react";
import { AWS_DRIVE_PLAYLIST } from "@/lib/constants";
import { formatBytes } from "@/lib/file-utils";
import type { LectureNoteDTO, NoteFormat, VideoPlaylistDTO } from "@/lib/types";

interface StudentPortalClientProps {
  initialNotes: LectureNoteDTO[];
  initialPlaylists: VideoPlaylistDTO[];
  dbConfigured: boolean;
  dbConnectionError?: string | null;
}

export default function StudentPortalClient({
  initialNotes,
  initialPlaylists,
  dbConfigured,
  dbConnectionError,
}: StudentPortalClientProps) {
  const [query, setQuery] = useState("");
  const [formatFilter, setFormatFilter] = useState<"all" | NoteFormat>("all");
  const [subjectFilter, setSubjectFilter] = useState<string>("all");

  const subjects = useMemo(() => {
    const set = new Set<string>();
    for (const note of initialNotes) {
      if (note.subject) set.add(note.subject);
    }
    return Array.from(set).sort();
  }, [initialNotes]);

  const filteredNotes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return initialNotes.filter((note) => {
      if (formatFilter !== "all" && note.format !== formatFilter) return false;
      if (subjectFilter !== "all" && note.subject !== subjectFilter) return false;
      if (!q) return true;
      return (
        note.title.toLowerCase().includes(q) ||
        note.subject.toLowerCase().includes(q) ||
        note.description.toLowerCase().includes(q)
      );
    });
  }, [initialNotes, query, formatFilter, subjectFilter]);

  const playlists =
    initialPlaylists.length > 0 ? initialPlaylists : [AWS_DRIVE_PLAYLIST];

  return (
    <main className="flex-1">
      {/* Light Yellow Glacier Hero */}
      <section className="relative overflow-hidden border-b border-amber-200/70 bg-gradient-to-br from-[#fffdf4] via-[#fef9e7] to-[#eef6fb]">
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(253,224,71,0.28),transparent_48%),radial-gradient(circle_at_bottom_left,rgba(186,230,253,0.45),transparent_52%)]"
        />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <div className="grid gap-8 lg:grid-cols-[1.2fr_0.9fr] items-center">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/80 bg-white/85 backdrop-blur-md px-3.5 py-1.5 text-xs font-semibold text-amber-900 shadow-2xs mb-4">
                <ShieldCheck className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                <span>Protected Student Study Portal • Mentore Solution</span>
              </div>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 leading-tight">
                Lecture Notes &amp; AWS Cloud Computing Hub
              </h1>
              <p className="mt-4 text-base sm:text-lg text-slate-600 max-w-2xl leading-relaxed">
                Access curated PDFs, PowerPoint decks, and architecture diagrams directly in your browser. All study materials open in a secure read-only canvas viewer with copying and downloading disabled.
              </p>

              <div className="mt-6 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
                <a
                  href="#lecture-notes"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-amber-100 hover:bg-slate-800 transition shadow-md shadow-slate-900/10"
                >
                  <Eye className="h-4 w-4 text-amber-300" aria-hidden="true" />
                  <span>Browse Lecture Notes ({initialNotes.length})</span>
                </a>
                <a
                  href={AWS_DRIVE_PLAYLIST.driveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-300 bg-white/85 backdrop-blur-md px-5 py-3 text-sm font-semibold text-slate-900 hover:bg-amber-50 transition shadow-xs"
                >
                  <Cloud className="h-4 w-4 text-amber-600" aria-hidden="true" />
                  <span>Open AWS Video Drive</span>
                  <ExternalLink className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                </a>
              </div>
            </div>

            {/* Frosted Glacier Featured AWS Cloud Computing Google Drive Card */}
            <div
              id="video-lectures"
              className="rounded-3xl border border-amber-200/90 bg-white/80 backdrop-blur-xl p-6 sm:p-7 shadow-[0_20px_50px_-15px_rgba(15,23,42,0.1)]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="inline-flex items-center gap-2 rounded-lg bg-amber-100/90 border border-amber-200 px-3 py-1 text-xs font-semibold text-amber-900">
                  <Sparkles className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                  <span>Featured Video Playlist</span>
                </div>
                <span className="rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800">
                  Direct Access
                </span>
              </div>

              <h2 className="mt-4 text-xl font-bold text-slate-900">
                {playlists[0].title}
              </h2>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                {playlists[0].description}
              </p>

              <div className="mt-5 pt-4 border-t border-amber-100 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-medium text-slate-500">
                  Hosted on Google Drive • Opens in new tab
                </span>
                <a
                  href={playlists[0].driveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-300/90 border border-amber-400/70 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-300 transition shadow-xs"
                >
                  <span>Watch AWS Videos</span>
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Additional Video Playlists (if admin added more) */}
      {playlists.length > 1 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10">
          <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
            <Video className="h-5 w-5 text-amber-600" aria-hidden="true" />
            <span>Additional Video Lecture Playlists</span>
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {playlists.slice(1).map((pl) => (
              <a
                key={pl.id}
                href={pl.driveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="group rounded-2xl border border-amber-200/70 bg-white/90 backdrop-blur-md p-5 shadow-xs hover:border-amber-400 hover:shadow-md transition"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-amber-900 bg-amber-100 px-2.5 py-0.5 rounded-full">
                    {pl.topic}
                  </span>
                  <ExternalLink
                    className="h-4 w-4 text-slate-400 group-hover:text-amber-700 transition"
                    aria-hidden="true"
                  />
                </div>
                <h3 className="mt-3 text-base font-bold text-slate-900 group-hover:text-amber-800 transition">
                  {pl.title}
                </h3>
                {pl.description && (
                  <p className="mt-1.5 text-sm text-slate-600 line-clamp-2">
                    {pl.description}
                  </p>
                )}
              </a>
            ))}
          </div>
        </section>
      )}

      {/* Lecture Notes Library */}
      <section
        id="lecture-notes"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              Protected Lecture Notes Library
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              PDFs, PPT/PPTX slides, and visual diagrams open in protected canvas view-only mode.
            </p>
          </div>

          <div className="inline-flex items-center gap-1.5 self-start md:self-auto rounded-full border border-emerald-200 bg-emerald-50/90 px-3 py-1.5 text-xs font-semibold text-emerald-800">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Copy, Print &amp; Download Disabled</span>
          </div>
        </div>

        {/* Search & Filters */}
        <search>
          <div className="rounded-2xl border border-amber-200/70 bg-white/90 backdrop-blur-md p-4 shadow-xs mb-8 flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
            <div className="relative flex-1">
              <label htmlFor="notes-search" className="sr-only">
                Search lecture notes
              </label>
              <Search
                className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="notes-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by lecture title, topic, or description…"
                enterKeyHint="search"
                className="w-full rounded-xl border border-slate-200 bg-[#fcfbf6] pl-10 pr-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: "all", label: "All Formats" },
                  { id: "pdf", label: "PDF" },
                  { id: "ppt", label: "PPT / PPTX" },
                  { id: "image", label: "Images" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFormatFilter(tab.id)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                    formatFilter === tab.id
                      ? "bg-amber-200/90 text-slate-950 border border-amber-300 shadow-2xs"
                      : "bg-slate-100/80 text-slate-700 hover:bg-amber-50 border border-transparent"
                  }`}
                >
                  {tab.label}
                </button>
              ))}

              {subjects.length > 0 && (
                <div>
                  <label htmlFor="subject-filter" className="sr-only">
                    Filter by subject
                  </label>
                  <select
                    id="subject-filter"
                    value={subjectFilter}
                    onChange={(e) => setSubjectFilter(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-[#fcfbf6] px-3 py-2 text-xs font-semibold text-slate-700 focus:border-amber-400 focus:outline-none"
                  >
                    <option value="all">All Subjects</option>
                    {subjects.map((sub) => (
                      <option key={sub} value={sub}>
                        {sub}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>
        </search>

        {/* MongoDB Setup / Connection Reminder */}
        {!dbConfigured && (
          <div className="mb-6 rounded-2xl border border-amber-300 bg-amber-50/90 p-5 text-sm text-amber-950">
            <p className="font-semibold">
              MongoDB Atlas not connected yet
            </p>
            <p className="mt-1 text-amber-900/90">
              Paste your MongoDB Atlas connection string into{" "}
              <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">
                MONGODB_URI
              </code>{" "}
              inside <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">.env</code>{" "}
              (or Vercel Environment Variables) and restart the server. Your AWS Cloud Computing Google Drive video link above is already active!
            </p>
          </div>
        )}

        {dbConfigured && dbConnectionError && (
          <div className="mb-6 rounded-2xl border border-rose-300 bg-rose-50/90 p-5 text-sm text-rose-950">
            <p className="font-semibold">
              MongoDB Atlas connection failed
            </p>
            <p className="mt-1 text-rose-900/90">
              Your <code className="rounded bg-rose-100 px-1.5 py-0.5 font-mono text-xs">MONGODB_URI</code> is set, but MongoDB Atlas rejected the connection. If you switched Wi-Fi/hotspot networks (or are deploying to Vercel), go to{" "}
              <strong>MongoDB Atlas → Security → Network Access</strong> and add your current IP or{" "}
              <code className="rounded bg-rose-100 px-1.5 py-0.5 font-mono text-xs">0.0.0.0/0</code>.
            </p>
          </div>
        )}

        {/* Notes Grid */}
        {filteredNotes.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-amber-300/80 bg-white/85 backdrop-blur-md p-12 text-center">
            <FileText className="h-10 w-10 text-amber-600/70 mx-auto mb-3" aria-hidden="true" />
            <h3 className="text-base font-semibold text-slate-900">
              {initialNotes.length === 0
                ? "No lecture notes uploaded yet"
                : "No notes match your search filters"}
            </h3>
            <p className="mt-1 text-sm text-slate-600 max-w-md mx-auto">
              {initialNotes.length === 0
                ? "Once Mentore Solution uploads PDF, PPT/PPTX, or image notes from the Admin Portal, they will appear here for students."
                : "Try clearing the search query or selecting All Formats."}
            </p>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredNotes.map((note) => {
              const Icon =
                note.format === "ppt"
                  ? Presentation
                  : note.format === "image"
                  ? FileImage
                  : FileText;

              const badgeStyle =
                note.format === "ppt"
                  ? "bg-amber-50 text-amber-800 border-amber-200"
                  : note.format === "image"
                  ? "bg-sky-50 text-sky-800 border-sky-200"
                  : "bg-rose-50 text-rose-700 border-rose-200";

              return (
                <article
                  key={note.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 backdrop-blur-md p-5 shadow-xs hover:shadow-[0_14px_32px_-12px_rgba(217,119,6,0.18)] hover:border-amber-300 transition"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold uppercase ${badgeStyle}`}
                      >
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{note.format}</span>
                      </span>
                      <span className="text-xs font-medium text-slate-500">
                        {formatBytes(note.sizeBytes)}
                      </span>
                    </div>

                    <h3 className="mt-3.5 text-lg font-bold text-slate-900 leading-snug">
                      {note.title}
                    </h3>
                    <p className="mt-1 text-xs font-semibold text-amber-700">
                      {note.subject}
                    </p>
                    {note.description && (
                      <p className="mt-2 text-sm text-slate-600 line-clamp-3">
                        {note.description}
                      </p>
                    )}
                  </div>

                  <div className="mt-5 pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <span className="text-xs text-slate-500">
                      {new Date(note.createdAt).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </span>
                    <Link
                      href={`/view/${note.id}`}
                      className="inline-flex w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 sm:py-2 text-xs font-semibold text-amber-100 hover:bg-amber-300 hover:text-slate-950 transition"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Open Notes</span>
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
