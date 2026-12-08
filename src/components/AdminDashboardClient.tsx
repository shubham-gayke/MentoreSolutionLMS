"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  FileUp,
  FolderPlus,
  Lock,
  LogOut,
  Pencil,
  ShieldCheck,
  Trash2,
  UploadCloud,
} from "lucide-react";
import {
  ADMIN_DISPLAY_NAME,
  ALLOWED_SUBJECTS,
  AWS_DRIVE_PLAYLIST,
  MAX_FILE_SIZE_BYTES,
  UPLOAD_CHUNK_SIZE_BYTES,
} from "@/lib/constants";
import { detectNoteFormat, formatBytes } from "@/lib/file-utils";
import type { LectureNoteDTO, VideoPlaylistDTO } from "@/lib/types";

interface AdminDashboardClientProps {
  initialAuthenticated: boolean;
  initialDbConfigured: boolean;
  initialUsingDefaultPassword: boolean;
}

export default function AdminDashboardClient({
  initialAuthenticated,
  initialDbConfigured,
  initialUsingDefaultPassword,
}: AdminDashboardClientProps) {
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [dbConfigured, setDbConfigured] = useState(initialDbConfigured);
  const [usingDefaultPassword, setUsingDefaultPassword] = useState(
    initialUsingDefaultPassword
  );

  // Sign-in form state
  const [username, setUsername] = useState("shubham gayke");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  // Dashboard data state
  const [notes, setNotes] = useState<LectureNoteDTO[]>([]);
  const [playlists, setPlaylists] = useState<VideoPlaylistDTO[]>([
    AWS_DRIVE_PLAYLIST,
  ]);
  const [loadingData, setLoadingData] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Upload form state
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState<string>(ALLOWED_SUBJECTS[0]);
  const [description, setDescription] = useState("");
  const [published, setPublished] = useState(true);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStage, setUploadStage] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Playlist add form
  const [plTitle, setPlTitle] = useState("");
  const [plTopic, setPlTopic] = useState("AWS Cloud Computing");
  const [plUrl, setPlUrl] = useState("");
  const [plDesc, setPlDesc] = useState("");
  const [addingPlaylist, setAddingPlaylist] = useState(false);

  // Native <dialog> refs for edit & delete confirmation
  const editDialogRef = useRef<HTMLDialogElement | null>(null);
  const deleteDialogRef = useRef<HTMLDialogElement | null>(null);
  const [editingNote, setEditingNote] = useState<LectureNoteDTO | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editSubject, setEditSubject] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const [deletingNote, setDeletingNote] = useState<LectureNoteDTO | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const loadDashboardData = useCallback(async () => {
    setLoadingData(true);
    try {
      const [sessionRes, notesRes, playlistsRes] = await Promise.all([
        fetch("/api/auth/session", { cache: "no-store" }),
        fetch("/api/materials?scope=admin", { cache: "no-store" }),
        fetch("/api/playlists", { cache: "no-store" }),
      ]);

      if (sessionRes.ok) {
        const s = (await sessionRes.json()) as {
          authenticated: boolean;
          dbConfigured: boolean;
          usingDefaultPassword: boolean;
        };
        setAuthenticated(s.authenticated);
        setDbConfigured(s.dbConfigured);
        setUsingDefaultPassword(s.usingDefaultPassword);
      }

      if (notesRes.ok) {
        const n = (await notesRes.json()) as {
          notes: LectureNoteDTO[];
          dbConfigured: boolean;
        };
        setNotes(n.notes || []);
        setDbConfigured(n.dbConfigured);
      }

      if (playlistsRes.ok) {
        const p = (await playlistsRes.json()) as {
          playlists: VideoPlaylistDTO[];
        };
        if (p.playlists?.length) setPlaylists(p.playlists);
      }
    } catch {
      setStatusBanner({
        type: "error",
        text: "Failed to refresh admin dashboard data.",
      });
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (!authenticated) return;
    let cancelled = false;

    async function syncDashboard() {
      try {
        const [sessionRes, notesRes, playlistsRes] = await Promise.all([
          fetch("/api/auth/session", { cache: "no-store" }),
          fetch("/api/materials?scope=admin", { cache: "no-store" }),
          fetch("/api/playlists", { cache: "no-store" }),
        ]);

        if (cancelled) return;

        if (sessionRes.ok) {
          const s = (await sessionRes.json()) as {
            authenticated: boolean;
            dbConfigured: boolean;
            usingDefaultPassword: boolean;
          };
          setAuthenticated(s.authenticated);
          setDbConfigured(s.dbConfigured);
          setUsingDefaultPassword(s.usingDefaultPassword);
        }

        if (notesRes.ok) {
          const n = (await notesRes.json()) as {
            notes: LectureNoteDTO[];
            dbConfigured: boolean;
          };
          setNotes(n.notes || []);
          setDbConfigured(n.dbConfigured);
        }

        if (playlistsRes.ok) {
          const p = (await playlistsRes.json()) as {
            playlists: VideoPlaylistDTO[];
          };
          if (p.playlists?.length) setPlaylists(p.playlists);
        }
      } catch {
        if (!cancelled) {
          setStatusBanner({
            type: "error",
            text: "Failed to refresh admin dashboard data.",
          });
        }
      }
    }

    syncDashboard();
    return () => {
      cancelled = true;
    };
  }, [authenticated]);

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAuthError(null);
    setSigningIn(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = (await res.json()) as { error?: string; authenticated?: boolean };
      if (!res.ok || !data.authenticated) {
        setAuthError(data.error || "Sign in failed.");
        return;
      }
      setPassword("");
      setAuthenticated(true);
    } catch {
      setAuthError("Network error while signing in.");
    } finally {
      setSigningIn(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setAuthenticated(false);
    setNotes([]);
    setStatusBanner(null);
  }

  function handleFilePicked(file: File | null) {
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const detected = detectNoteFormat(file.name, file.type);
    if (!detected) {
      setStatusBanner({
        type: "error",
        text: "Unsupported file format. Please select a PDF, Image (PNG/JPG/WEBP/GIF), or PowerPoint (PPT/PPTX).",
      });
      return;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      setStatusBanner({
        type: "error",
        text: `File exceeds ${formatBytes(MAX_FILE_SIZE_BYTES)} limit.`,
      });
      return;
    }
    setSelectedFile(file);
    if (!title.trim()) {
      const cleaned = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");
      setTitle(cleaned);
    }
    setStatusBanner(null);
  }

  async function handleUploadSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedFile) {
      setStatusBanner({ type: "error", text: "Please select a lecture file first." });
      return;
    }
    if (!title.trim()) {
      setStatusBanner({ type: "error", text: "Please enter a lecture title." });
      return;
    }

    setUploading(true);
    setUploadProgress(5);
    setUploadStage("Initializing secure MongoDB upload…");
    setStatusBanner(null);

    try {
      const totalChunks = Math.max(
        1,
        Math.ceil(selectedFile.size / UPLOAD_CHUNK_SIZE_BYTES)
      );

      const initRes = await fetch("/api/upload/init", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          subject,
          description: description.trim(),
          fileName: selectedFile.name,
          mimeType: selectedFile.type,
          sizeBytes: selectedFile.size,
          totalChunks,
          published,
        }),
      });

      const initData = (await initRes.json()) as {
        noteId?: string;
        error?: string;
      };
      if (!initRes.ok || !initData.noteId) {
        throw new Error(initData.error || "Could not initialize upload.");
      }

      const noteId = initData.noteId;

      for (let i = 0; i < totalChunks; i++) {
        const start = i * UPLOAD_CHUNK_SIZE_BYTES;
        const end = Math.min(selectedFile.size, start + UPLOAD_CHUNK_SIZE_BYTES);
        const chunkBlob = selectedFile.slice(start, end);

        setUploadStage(`Uploading segment ${i + 1} of ${totalChunks}…`);

        const formData = new FormData();
        formData.append("noteId", noteId);
        formData.append("chunkIndex", String(i));
        formData.append("chunk", chunkBlob, `chunk_${i}.bin`);

        const chunkRes = await fetch("/api/upload/chunk", {
          method: "POST",
          body: formData,
        });
        const chunkData = (await chunkRes.json()) as { error?: string };
        if (!chunkRes.ok) {
          throw new Error(chunkData.error || `Failed at chunk ${i + 1}.`);
        }

        setUploadProgress(Math.round(((i + 1) / totalChunks) * 85) + 10);
      }

      setUploadStage("Finalizing lecture note…");
      const completeRes = await fetch("/api/upload/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ noteId }),
      });
      const completeData = (await completeRes.json()) as { error?: string };
      if (!completeRes.ok) {
        throw new Error(completeData.error || "Failed to finalize upload.");
      }

      setUploadProgress(100);
      setStatusBanner({
        type: "success",
        text: `"${title.trim()}" uploaded securely to MongoDB Atlas!`,
      });

      setTitle("");
      setDescription("");
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      await loadDashboardData();
    } catch (err) {
      setStatusBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Upload failed.",
      });
    } finally {
      setUploading(false);
      setUploadStage("");
      setUploadProgress(0);
    }
  }

  async function handleTogglePublish(note: LectureNoteDTO) {
    try {
      const res = await fetch(`/api/materials/${note.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ published: !note.published }),
      });
      if (!res.ok) throw new Error("Failed to update visibility.");
      await loadDashboardData();
    } catch {
      setStatusBanner({ type: "error", text: "Could not update publish status." });
    }
  }

  function openEditDialog(note: LectureNoteDTO) {
    setEditingNote(note);
    setEditTitle(note.title);
    setEditSubject(note.subject);
    setEditDescription(note.description);
    editDialogRef.current?.showModal();
  }

  async function handleSaveEdit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingNote) return;
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/materials/${editingNote.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editTitle,
          subject: editSubject,
          description: editDescription,
        }),
      });
      if (!res.ok) throw new Error("Update failed.");
      editDialogRef.current?.close();
      setEditingNote(null);
      setStatusBanner({ type: "success", text: "Lecture note updated." });
      await loadDashboardData();
    } catch {
      setStatusBanner({ type: "error", text: "Could not save edits." });
    } finally {
      setSavingEdit(false);
    }
  }

  function openDeleteDialog(note: LectureNoteDTO) {
    setDeletingNote(note);
    deleteDialogRef.current?.showModal();
  }

  async function handleConfirmDelete() {
    if (!deletingNote) return;
    setConfirmingDelete(true);
    try {
      const res = await fetch(`/api/materials/${deletingNote.id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Delete failed.");
      deleteDialogRef.current?.close();
      setDeletingNote(null);
      setStatusBanner({ type: "success", text: "Lecture note deleted." });
      await loadDashboardData();
    } catch {
      setStatusBanner({ type: "error", text: "Failed to delete lecture note." });
    } finally {
      setConfirmingDelete(false);
    }
  }

  async function handleAddPlaylist(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAddingPlaylist(true);
    setStatusBanner(null);
    try {
      const res = await fetch("/api/playlists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: plTitle,
          topic: plTopic,
          description: plDesc,
          driveUrl: plUrl,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to add playlist.");
      setPlTitle("");
      setPlUrl("");
      setPlDesc("");
      setStatusBanner({ type: "success", text: "Video playlist link added." });
      await loadDashboardData();
    } catch (err) {
      setStatusBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Could not add playlist.",
      });
    } finally {
      setAddingPlaylist(false);
    }
  }

  async function handleDeletePlaylist(id: string) {
    try {
      const res = await fetch(`/api/playlists/${id}`, { method: "DELETE" });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to remove playlist.");
      await loadDashboardData();
    } catch (err) {
      setStatusBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Could not delete playlist.",
      });
    }
  }

  // Unauthenticated Sign-In View
  if (!authenticated) {
    return (
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-3xl border border-amber-200/80 bg-white/90 backdrop-blur-xl p-8 shadow-[0_20px_50px_-15px_rgba(15,23,42,0.1)]">
          <div className="flex items-center gap-3 mb-6">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-amber-200 via-yellow-100 to-sky-100 border border-amber-300/70 text-amber-900">
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Admin Sign In</h1>
              <p className="text-xs text-slate-500">
                Single administrator account: <strong className="text-slate-700">shubham gayke</strong>
              </p>
            </div>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label
                htmlFor="admin-username"
                className="block text-sm font-semibold text-slate-800 mb-1.5"
              >
                Admin Username
              </label>
              <input
                id="admin-username"
                name="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="next"
                required
                className="w-full rounded-xl border border-slate-200 bg-[#fcfbf6] px-3.5 py-2.5 text-base text-slate-900 focus:bg-white focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="block text-sm font-semibold text-slate-800 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="admin-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  enterKeyHint="done"
                  required
                  className="w-full rounded-xl border border-slate-200 bg-[#fcfbf6] pl-3.5 pr-11 py-2.5 text-base text-slate-900 focus:bg-white focus:border-amber-400 focus:outline-none"
                />
                <button
                  type="button"
                  aria-pressed={showPassword}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-500 hover:bg-amber-50 hover:text-slate-800"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              <p className="mt-1.5 text-xs text-slate-500">
                Set <code className="rounded bg-amber-50 px-1 font-mono">ADMIN_PASSWORD</code> in{" "}
                <code className="rounded bg-amber-50 px-1 font-mono">.env</code> (default local password:{" "}
                <code className="rounded bg-amber-50 px-1 font-mono">ChangeMe@2026!</code>).
              </p>
            </div>

            {authError && (
              <div
                role="status"
                aria-live="polite"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-800"
              >
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={signingIn}
              className="w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-amber-100 hover:bg-amber-300 hover:text-slate-950 transition disabled:opacity-60"
            >
              {signingIn ? "Signing In…" : "Sign In as Shubham Gayke"}
            </button>
          </form>
        </div>
      </main>
    );
  }

  // Authenticated Admin Console
  return (
    <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Admin Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-amber-200/80 bg-white/90 backdrop-blur-md p-6 shadow-xs">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-amber-100/90 border border-amber-200 px-3 py-1 text-xs font-semibold text-amber-900 mb-2">
            <ShieldCheck className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
            <span>Authenticated Single Admin</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900">
            Welcome, {ADMIN_DISPLAY_NAME}
          </h1>
          <p className="text-sm text-slate-600">
            Upload protected PDF, PPT/PPTX, and image notes to MongoDB Atlas and manage student video playlists.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-[#fcfbf6] px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-amber-50"
          >
            <Eye className="h-4 w-4 text-amber-700" aria-hidden="true" />
            <span>Student Portal</span>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-amber-100 hover:bg-rose-600 hover:text-white transition"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Environment Warnings */}
      {(!dbConfigured || usingDefaultPassword) && (
        <div className="space-y-3">
          {!dbConfigured && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-3 text-sm text-amber-950">
              <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-bold">MongoDB Atlas connection string needed</p>
                <p className="mt-0.5">
                  Paste your MongoDB Atlas URI into <code className="font-mono bg-amber-100 px-1 rounded">MONGODB_URI</code> inside <code className="font-mono bg-amber-100 px-1 rounded">.env</code> (and Vercel Environment Variables) to enable file uploads and database storage.
                </p>
              </div>
            </div>
          )}
          {usingDefaultPassword && (
            <div className="rounded-2xl border border-sky-200 bg-sky-50 p-4 flex items-start gap-3 text-sm text-sky-950">
              <Lock className="h-5 w-5 text-sky-600 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-bold">Security Reminder</p>
                <p className="mt-0.5">
                  You are currently using the default <code className="font-mono bg-sky-100 px-1 rounded">ADMIN_PASSWORD</code>. Update <code className="font-mono bg-sky-100 px-1 rounded">ADMIN_PASSWORD</code> and <code className="font-mono bg-sky-100 px-1 rounded">AUTH_SECRET</code> in <code className="font-mono bg-sky-100 px-1 rounded">.env</code> / Vercel before deploying publicly.
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Status Toast / Banner */}
      {statusBanner && (
        <div
          role="status"
          aria-live="polite"
          className={`rounded-2xl border p-4 flex items-center gap-3 text-sm font-medium ${
            statusBanner.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-rose-200 bg-rose-50 text-rose-900"
          }`}
        >
          {statusBanner.type === "success" ? (
            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" aria-hidden="true" />
          ) : (
            <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0" aria-hidden="true" />
          )}
          <span>{statusBanner.text}</span>
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-[1.05fr_1fr]">
        {/* Upload Lecture Note Form */}
        <section className="rounded-3xl border border-amber-200/80 bg-white/90 backdrop-blur-md p-6 shadow-xs">
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2 mb-4">
            <UploadCloud className="h-5 w-5 text-amber-600" aria-hidden="true" />
            <span>Upload Protected Lecture Note</span>
          </h2>

          <form onSubmit={handleUploadSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="lecture-file"
                className="block text-sm font-semibold text-slate-800 mb-1.5"
              >
                Lecture File (PDF, PPT, PPTX, PNG, JPG, WEBP)
              </label>
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer.files?.[0] || null;
                  handleFilePicked(f);
                }}
                className="rounded-2xl border-2 border-dashed border-amber-300/80 bg-amber-50/35 p-5 text-center hover:border-amber-400 transition"
              >
                <FileUp className="h-7 w-7 text-slate-400 mx-auto mb-2" aria-hidden="true" />
                <input
                  ref={fileInputRef}
                  id="lecture-file"
                  name="file"
                  type="file"
                  accept=".pdf,.ppt,.pptx,.png,.jpg,.jpeg,.webp,.gif"
                  onChange={(e) => handleFilePicked(e.target.files?.[0] || null)}
                  className="block w-full text-sm text-slate-600 file:mr-4 file:rounded-lg file:border-0 file:bg-slate-900 file:px-4 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-amber-500 hover:file:text-slate-950"
                />
                <p className="mt-2 text-xs text-slate-500">
                  Max {formatBytes(MAX_FILE_SIZE_BYTES)} • Automatically chunked for Vercel &amp; MongoDB Atlas
                </p>
                {selectedFile && (
                  <p className="mt-2 text-xs font-semibold text-emerald-700">
                    Selected: {selectedFile.name} ({formatBytes(selectedFile.size)})
                  </p>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="note-title"
                className="block text-sm font-semibold text-slate-800 mb-1.5"
              >
                Lecture Title <span aria-hidden="true">*</span>
              </label>
              <input
                id="note-title"
                name="title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                placeholder="e.g., AWS VPC Subnets & Route Tables"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-base text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="note-subject"
                className="block text-sm font-semibold text-slate-800 mb-1.5"
              >
                Subject / Module
              </label>
              <select
                id="note-subject"
                name="subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-base text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
              >
                {ALLOWED_SUBJECTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="note-description"
                className="block text-sm font-semibold text-slate-800 mb-1.5"
              >
                Description (Optional)
              </label>
              <textarea
                id="note-description"
                name="description"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Key topics covered in these notes…"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-base text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2.5">
              <input
                id="note-published"
                name="published"
                type="checkbox"
                checked={published}
                onChange={(e) => setPublished(e.target.checked)}
                className="h-4 w-4 accent-amber-500"
              />
              <label htmlFor="note-published" className="text-sm font-medium text-slate-800">
                Publish immediately to student portal
              </label>
            </div>

            {uploading && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1.5">
                  <span>{uploadStage}</span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className="h-full bg-amber-500 transition-all duration-200"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={uploading || !dbConfigured}
              className="w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white hover:bg-amber-500 hover:text-slate-950 transition disabled:opacity-50"
            >
              {uploading ? "Uploading to MongoDB Atlas…" : "Upload Protected Notes"}
            </button>
          </form>
        </section>

        {/* Video Playlists Manager */}
        <section className="rounded-3xl border border-amber-200/80 bg-white/90 backdrop-blur-md p-6 shadow-xs flex flex-col justify-between gap-6">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2 mb-4">
              <FolderPlus className="h-5 w-5 text-amber-600" aria-hidden="true" />
              <span>Video Lecture Playlists (Google Drive)</span>
            </h2>

            <div className="space-y-3 mb-6">
              {playlists.map((pl) => (
                <div
                  key={pl.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-amber-700">
                        {pl.topic}
                      </span>
                      {pl.isPrimary && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          PRIMARY AWS LINK
                        </span>
                      )}
                    </div>
                    <p className="font-semibold text-sm text-slate-900 mt-0.5">
                      {pl.title}
                    </p>
                    <a
                      href={pl.driveUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-flex items-center gap-1 text-xs text-sky-700 hover:underline break-all"
                    >
                      <span>Open Google Drive Folder</span>
                      <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                    </a>
                  </div>

                  {!pl.isPrimary && pl.id !== AWS_DRIVE_PLAYLIST.id && (
                    <button
                      type="button"
                      onClick={() => handleDeletePlaylist(pl.id)}
                      aria-label={`Remove ${pl.title}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-100 hover:text-rose-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <form
              onSubmit={handleAddPlaylist}
              className="space-y-3 pt-4 border-t border-slate-200"
            >
              <h3 className="text-sm font-bold text-slate-800">
                Add Extra Drive / Video Link
              </h3>
              <div>
                <label htmlFor="pl-title" className="block text-xs font-semibold text-slate-700 mb-1">
                  Playlist Title
                </label>
                <input
                  id="pl-title"
                  type="text"
                  value={plTitle}
                  onChange={(e) => setPlTitle(e.target.value)}
                  required
                  placeholder="e.g., AWS Hands-On Labs Recordings"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="pl-topic" className="block text-xs font-semibold text-slate-700 mb-1">
                  Topic
                </label>
                <input
                  id="pl-topic"
                  type="text"
                  value={plTopic}
                  onChange={(e) => setPlTopic(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="pl-url" className="block text-xs font-semibold text-slate-700 mb-1">
                  Google Drive URL (HTTPS)
                </label>
                <input
                  id="pl-url"
                  type="url"
                  value={plUrl}
                  onChange={(e) => setPlUrl(e.target.value)}
                  required
                  placeholder="https://drive.google.com/drive/folders/..."
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="pl-desc" className="block text-xs font-semibold text-slate-700 mb-1">
                  Short Description
                </label>
                <input
                  id="pl-desc"
                  type="text"
                  value={plDesc}
                  onChange={(e) => setPlDesc(e.target.value)}
                  placeholder="Optional summary for students"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={addingPlaylist || !dbConfigured}
                className="w-full rounded-xl border border-slate-300 bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-200 transition disabled:opacity-50"
              >
                {addingPlaylist ? "Saving Playlist…" : "Add Playlist Link"}
              </button>
            </form>
          </div>
        </section>
      </div>

      {/* Uploaded Lecture Notes Inventory */}
      <section className="rounded-3xl border border-amber-200/80 bg-white/90 backdrop-blur-md p-6 shadow-xs">
        <div className="flex items-center justify-between gap-4 mb-4">
          <h2 className="text-lg font-bold text-slate-900">
            Uploaded Lecture Notes ({notes.length})
          </h2>
          {loadingData && (
            <span className="text-xs font-medium text-slate-500">Refreshing…</span>
          )}
        </div>

        {notes.length === 0 ? (
          <p className="text-sm text-slate-500 py-8 text-center">
            No lecture notes stored in MongoDB Atlas yet.
          </p>
        ) : (
          <>
            {/* Mobile card layout */}
            <div className="md:hidden space-y-3">
              {notes.map((note) => (
                <div
                  key={note.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 break-words">
                        {note.title}
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {note.subject} • {note.format.toUpperCase()} •{" "}
                        {formatBytes(note.sizeBytes)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleTogglePublish(note)}
                      className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                        note.published
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {note.published ? "Published" : "Hidden"}
                    </button>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <Link
                      href={`/view/${note.id}`}
                      className="flex-1 text-center rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                    >
                      Preview
                    </Link>
                    <button
                      type="button"
                      onClick={() => openEditDialog(note)}
                      aria-label={`Edit ${note.title}`}
                      className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-100"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openDeleteDialog(note)}
                      aria-label={`Delete ${note.title}`}
                      className="rounded-xl border border-rose-200 bg-white p-2 text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Laptop / Desktop table layout */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-3 pr-4">Title</th>
                    <th className="py-3 pr-4">Subject</th>
                    <th className="py-3 pr-4">Format</th>
                    <th className="py-3 pr-4">Size</th>
                    <th className="py-3 pr-4">Visibility</th>
                    <th className="py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {notes.map((note) => (
                    <tr key={note.id} className="hover:bg-slate-50/80">
                      <td className="py-3 pr-4 font-semibold text-slate-900">
                        {note.title}
                      </td>
                      <td className="py-3 pr-4 text-slate-600">{note.subject}</td>
                      <td className="py-3 pr-4 uppercase text-xs font-bold text-slate-700">
                        {note.format}
                      </td>
                      <td className="py-3 pr-4 text-slate-600">
                        {formatBytes(note.sizeBytes)}
                      </td>
                      <td className="py-3 pr-4">
                        <button
                          type="button"
                          onClick={() => handleTogglePublish(note)}
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            note.published
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-slate-200 text-slate-700"
                          }`}
                        >
                          {note.published ? "Published" : "Hidden"}
                        </button>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            href={`/view/${note.id}`}
                            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            Preview
                          </Link>
                          <button
                            type="button"
                            onClick={() => openEditDialog(note)}
                            aria-label={`Edit ${note.title}`}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openDeleteDialog(note)}
                            aria-label={`Delete ${note.title}`}
                            className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* Native <dialog> for Editing Lecture Note */}
      <dialog
        ref={editDialogRef}
        aria-labelledby="edit-dialog-title"
        className="m-auto w-[min(92dvw,32rem)] rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
      >
        <h1 id="edit-dialog-title" className="text-lg font-bold text-slate-900 mb-4">
          Edit Lecture Note Details
        </h1>
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div>
            <label htmlFor="edit-title" className="block text-sm font-semibold text-slate-800 mb-1">
              Title
            </label>
            <input
              id="edit-title"
              type="text"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              required
              autoFocus
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base text-slate-900"
            />
          </div>
          <div>
            <label htmlFor="edit-subject" className="block text-sm font-semibold text-slate-800 mb-1">
              Subject
            </label>
            <select
              id="edit-subject"
              value={editSubject}
              onChange={(e) => setEditSubject(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base text-slate-900"
            >
              {ALLOWED_SUBJECTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="edit-desc" className="block text-sm font-semibold text-slate-800 mb-1">
              Description
            </label>
            <textarea
              id="edit-desc"
              rows={3}
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base text-slate-900"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => editDialogRef.current?.close()}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingEdit}
              className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-500 hover:text-slate-950"
            >
              {savingEdit ? "Saving…" : "Save Changes"}
            </button>
          </div>
        </form>
      </dialog>

      {/* Native <dialog> for Delete Confirmation */}
      <dialog
        ref={deleteDialogRef}
        aria-labelledby="delete-dialog-title"
        className="m-auto w-[min(92dvw,26rem)] rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
      >
        <h1 id="delete-dialog-title" className="text-lg font-bold text-slate-900">
          Delete Lecture Note?
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          This will permanently delete{" "}
          <strong className="text-slate-900">{deletingNote?.title}</strong> and all stored file chunks from MongoDB Atlas.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            autoFocus
            onClick={() => deleteDialogRef.current?.close()}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={confirmingDelete}
            onClick={handleConfirmDelete}
            className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
          >
            {confirmingDelete ? "Deleting…" : "Delete Permanently"}
          </button>
        </div>
      </dialog>
    </main>
  );
}
