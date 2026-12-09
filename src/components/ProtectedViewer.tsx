"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  FileImage,
  FileText,
  Lock,
  Maximize2,
  Presentation,
  ShieldAlert,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { formatBytes } from "@/lib/file-utils";
import {
  type ParsedPptxDeck,
  parsePresentationDeck,
  renderSlideToCanvas,
} from "@/lib/pptx-renderer";
import { fetchProtectedDocument } from "@/lib/protected-fetch";
import type { LectureNoteDTO } from "@/lib/types";

interface ProtectedViewerProps {
  noteId: string;
}

interface PdfPageSlotProps {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  targetWidth: number;
  onBecomeVisible: (pageNumber: number) => void;
  onBlockedAction: (msg: string) => void;
  registerRef: (pageNumber: number, el: HTMLDivElement | null) => void;
}

function PdfCanvasPage({
  pdf,
  pageNumber,
  targetWidth,
  onBecomeVisible,
  onBlockedAction,
  registerRef,
}: PdfPageSlotProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);
  const [aspectRatio, setAspectRatio] = useState(1.414); // A4 default until measured
  const [inRange, setInRange] = useState(pageNumber <= 2);
  const [rendered, setRendered] = useState(false);

  const setRefs = useCallback(
    (el: HTMLDivElement | null) => {
      wrapperRef.current = el;
      registerRef(pageNumber, el);
    },
    [pageNumber, registerRef]
  );

  // Track visibility for lazy rendering & active page indicator
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;

    const renderObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setInRange(true);
          }
        }
      },
      { rootMargin: "700px 0px" }
    );

    const activeObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.35) {
            onBecomeVisible(pageNumber);
          }
        }
      },
      { threshold: [0.35, 0.65] }
    );

    renderObserver.observe(el);
    activeObserver.observe(el);

    return () => {
      renderObserver.disconnect();
      activeObserver.disconnect();
    };
  }, [pageNumber, onBecomeVisible]);

  // Render PDF page onto <canvas> (no DOM text layer, no watermark)
  useEffect(() => {
    if (!inRange || !canvasRef.current) return;
    let cancelled = false;

    async function drawPage() {
      try {
        const page = await pdf.getPage(pageNumber);
        if (cancelled || !canvasRef.current) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const ratio = baseViewport.height / Math.max(1, baseViewport.width);
        setAspectRatio(ratio);

        const scale = targetWidth / Math.max(1, baseViewport.width);
        const dpr = Math.min(window.devicePixelRatio || 1, 3);

        const renderViewport = page.getViewport({ scale: scale * dpr });
        const displayViewport = page.getViewport({ scale });

        const canvas = canvasRef.current;
        canvas.width = Math.floor(renderViewport.width);
        canvas.height = Math.floor(renderViewport.height);
        canvas.style.width = `${Math.floor(displayViewport.width)}px`;
        canvas.style.height = `${Math.floor(displayViewport.height)}px`;

        const ctx = canvas.getContext("2d", { alpha: false });
        if (!ctx) return;

        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        if (renderTaskRef.current) {
          renderTaskRef.current.cancel();
          renderTaskRef.current = null;
        }

        const task = page.render({
          canvasContext: ctx,
          canvas,
          viewport: renderViewport,
        });
        renderTaskRef.current = task;
        await task.promise;

        if (!cancelled) {
          setRendered(true);
        }
      } catch (err) {
        if (
          !cancelled &&
          (err as { name?: string })?.name !== "RenderingCancelledException"
        ) {
          // Keep page placeholder intact on transient cancellation
        }
      }
    }

    drawPage();
    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
        renderTaskRef.current = null;
      }
    };
  }, [pdf, pageNumber, targetWidth, inRange]);

  const estimatedHeight = Math.round(targetWidth * aspectRatio);

  return (
    <div
      ref={setRefs}
      data-page={pageNumber}
      style={{ width: `${targetWidth}px`, minHeight: `${estimatedHeight}px` }}
      className="relative mx-auto rounded-lg sm:rounded-xl overflow-hidden bg-white shadow-[0_8px_30px_rgb(0,0,0,0.35)] ring-1 ring-white/10"
    >
      <canvas
        ref={canvasRef}
        className="block select-none pointer-events-none"
        draggable={false}
      />
      {!rendered && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-100 text-slate-400">
          <span className="text-xs font-medium">Loading page {pageNumber}…</span>
        </div>
      )}
      <div
        className="absolute inset-0 z-10 bg-transparent"
        onContextMenu={(e) => {
          e.preventDefault();
          onBlockedAction("Saving or copying lecture content is disabled.");
        }}
        onDragStart={(e) => e.preventDefault()}
      />
      <span className="pointer-events-none absolute bottom-2 right-2.5 z-20 rounded-md bg-slate-900/70 px-2 py-0.5 text-[11px] font-medium text-slate-200 backdrop-blur-xs">
        {pageNumber}
      </span>
    </div>
  );
}

interface PptSlideSlotProps {
  deck: ParsedPptxDeck;
  slideIndex: number;
  targetWidth: number;
  onBecomeVisible: (slideNumber: number) => void;
  onBlockedAction: (msg: string) => void;
  registerRef: (slideNumber: number, el: HTMLDivElement | null) => void;
}

function PptSlideCanvas({
  deck,
  slideIndex,
  targetWidth,
  onBecomeVisible,
  onBlockedAction,
  registerRef,
}: PptSlideSlotProps) {
  const slideNumber = slideIndex + 1;
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [inRange, setInRange] = useState(slideNumber <= 3);

  const setRefs = useCallback(
    (el: HTMLDivElement | null) => {
      wrapperRef.current = el;
      registerRef(slideNumber, el);
    },
    [slideNumber, registerRef]
  );

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;

    const renderObs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setInRange(true);
      },
      { rootMargin: "600px 0px" }
    );
    const activeObs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting && e.intersectionRatio >= 0.4)) {
          onBecomeVisible(slideNumber);
        }
      },
      { threshold: [0.4] }
    );

    renderObs.observe(el);
    activeObs.observe(el);
    return () => {
      renderObs.disconnect();
      activeObs.disconnect();
    };
  }, [slideNumber, onBecomeVisible]);

  useEffect(() => {
    if (!inRange || !canvasRef.current) return;
    const zoom = targetWidth / Math.max(1, deck.width);
    renderSlideToCanvas(deck, slideIndex, canvasRef.current, zoom).catch(() => {});
  }, [deck, slideIndex, targetWidth, inRange]);

  const height = Math.round((targetWidth / Math.max(1, deck.width)) * deck.height);

  return (
    <div
      ref={setRefs}
      style={{ width: `${targetWidth}px`, minHeight: `${height}px` }}
      className="relative mx-auto rounded-lg sm:rounded-xl overflow-hidden bg-white shadow-[0_8px_30px_rgb(0,0,0,0.35)] ring-1 ring-white/10"
    >
      <canvas
        ref={canvasRef}
        className="block select-none pointer-events-none"
        draggable={false}
      />
      <div
        className="absolute inset-0 z-10 bg-transparent"
        onContextMenu={(e) => {
          e.preventDefault();
          onBlockedAction("Saving or copying lecture slides is disabled.");
        }}
        onDragStart={(e) => e.preventDefault()}
      />
      <span className="pointer-events-none absolute bottom-2 right-2.5 z-20 rounded-md bg-slate-900/70 px-2 py-0.5 text-[11px] font-medium text-slate-200 backdrop-blur-xs">
        Slide {slideNumber}
      </span>
    </div>
  );
}

export default function ProtectedViewer({ noteId }: ProtectedViewerProps) {
  const [note, setNote] = useState<LectureNoteDTO | null>(null);
  const [loadingText, setLoadingText] = useState("Initializing secure viewer…");
  const [loadProgress, setLoadProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [pptDeck, setPptDeck] = useState<ParsedPptxDeck | null>(null);
  const [imageData, setImageData] = useState<{
    bytes: Uint8Array;
    mimeType: string;
  } | null>(null);

  const [totalPages, setTotalPages] = useState(1);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [stageWidth, setStageWidth] = useState(900);
  const [securityToast, setSecurityToast] = useState<string | null>(null);
  const [privacyShieldReason, setPrivacyShieldReason] = useState<string | null>(null);
  const [shieldSticky, setShieldSticky] = useState(false);
  const [mobileAppRequired, setMobileAppRequired] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const contentWrapperRef = useRef<HTMLDivElement | null>(null);
  const imageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pdfTaskRef = useRef<PDFDocumentLoadingTask | null>(null);
  const pdfDocRef = useRef<PDFDocumentProxy | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shieldTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const zoomRef = useRef(1);
  const pinchRef = useRef({
    active: false,
    startDist: 1,
    startZoom: 1,
    pendingZoom: 1,
  });
  const mouseDragRef = useRef<{ x: number; y: number; active: boolean; warned: boolean }>({
    x: 0,
    y: 0,
    active: false,
    warned: false,
  });
  const itemRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  const showSecurityNotice = useCallback((msg: string) => {
    setSecurityToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setSecurityToast(null), 3200);
  }, []);

  const triggerPrivacyShield = useCallback(
    (reason: string, sticky = false) => {
      if (stageRef.current) {
        stageRef.current.style.visibility = "hidden";
      }
      setPrivacyShieldReason(reason);
      setShieldSticky(sticky);
      showSecurityNotice(reason);
      if (shieldTimerRef.current) clearTimeout(shieldTimerRef.current);
      if (sticky) {
        shieldTimerRef.current = setTimeout(() => {
          setShieldSticky(false);
          setPrivacyShieldReason((cur) => {
            if (cur === reason) {
              if (stageRef.current) stageRef.current.style.visibility = "visible";
              return null;
            }
            return cur;
          });
        }, 4000);
      }
    },
    [showSecurityNotice]
  );

  const clearPrivacyShield = useCallback(() => {
    if (stageRef.current) {
      stageRef.current.style.visibility = "visible";
    }
    setShieldSticky(false);
    setPrivacyShieldReason(null);
  }, []);

  const registerItemRef = useCallback((num: number, el: HTMLDivElement | null) => {
    if (el) itemRefs.current.set(num, el);
    else itemRefs.current.delete(num);
  }, []);

  // Measure viewport/stage width responsively for mobile & laptop
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const updateWidth = () => {
      if (el.clientWidth > 0) {
        setStageWidth(el.clientWidth);
      }
    };

    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Load protected document bytes via tokenized chunk stream
  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;

    async function loadDocument() {
      try {
        if (process.env.NEXT_PUBLIC_MOBILE_APP_ONLY === "true") {
          const ua = navigator.userAgent || "";
          const isMobileBrowser = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
          const isOfficialApp = ua.includes("MentoreSolutionApp/");
          if (isMobileBrowser && !isOfficialApp) {
            setMobileAppRequired(true);
            setLoadingText("");
            return;
          }
        }

        setError(null);
        setLoadingText("Verifying protected session…");
        setLoadProgress(5);

        const payload = await fetchProtectedDocument(
          noteId,
          (loaded, total) => {
            if (!mounted) return;
            const pct = Math.round((loaded / Math.max(1, total)) * 85) + 10;
            setLoadProgress(pct);
            setLoadingText(`Loading document (${loaded}/${total})…`);
          },
          controller.signal
        );

        if (!mounted) return;
        setNote(payload.note);
        setLoadingText("Preparing pages…");
        setLoadProgress(96);

        if (payload.note.format === "pdf") {
          const pdfjs = await import("pdfjs-dist");
          pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
          const loadingTask = pdfjs.getDocument({
            data: new Uint8Array(payload.bytes),
            disableAutoFetch: true,
            disableStream: true,
          });
          pdfTaskRef.current = loadingTask;
          const pdf = await loadingTask.promise;
          if (!mounted) {
            await loadingTask.destroy();
            return;
          }
          pdfDocRef.current = pdf;
          setPdfDoc(pdf);
          setTotalPages(pdf.numPages);
          setCurrentPage(1);
        } else if (payload.note.format === "ppt") {
          const deck = await parsePresentationDeck(payload.bytes);
          if (!mounted) return;
          setPptDeck(deck);
          setTotalPages(deck.slides.length);
          setCurrentPage(1);
        } else {
          setImageData({
            bytes: payload.bytes,
            mimeType: payload.note.mimeType || "image/png",
          });
          setTotalPages(1);
          setCurrentPage(1);
        }

        setLoadProgress(100);
        setLoadingText("");
      } catch (err) {
        if (!mounted || controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "Unable to load lecture note.");
      }
    }

    loadDocument();

    return () => {
      mounted = false;
      controller.abort();
      if (pdfDocRef.current) {
        pdfDocRef.current.cleanup().catch(() => {});
        pdfDocRef.current = null;
      }
      if (pdfTaskRef.current) {
        pdfTaskRef.current.destroy().catch(() => {});
        pdfTaskRef.current = null;
      }
    };
  }, [noteId]);

  // Compute crisp responsive base width for both mobile (<640px) and laptop (>=640px)
  const isMobile = stageWidth < 640;
  const horizontalPad = isMobile ? 20 : 48;
  const maxComfortWidth = note?.format === "ppt" ? 1040 : 880;
  const baseFitWidth = Math.max(
    260,
    Math.min(stageWidth - horizontalPad, maxComfortWidth)
  );
  const targetWidth = Math.round(baseFitWidth * zoom);

  // Render single image canvas cleanly (without watermark)
  useEffect(() => {
    if (!imageData || !imageCanvasRef.current) return;
    let cancelled = false;

    async function drawImage() {
      try {
        const blob = new Blob([new Uint8Array(imageData!.bytes)], {
          type: imageData!.mimeType,
        });
        const bmp = await createImageBitmap(blob);
        if (cancelled || !imageCanvasRef.current) {
          bmp.close();
          return;
        }

        const scale = targetWidth / Math.max(1, bmp.width);
        const dpr = Math.min(window.devicePixelRatio || 1, 3);
        const displayW = Math.round(bmp.width * scale);
        const displayH = Math.round(bmp.height * scale);

        const canvas = imageCanvasRef.current;
        canvas.width = Math.round(displayW * dpr);
        canvas.height = Math.round(displayH * dpr);
        canvas.style.width = `${displayW}px`;
        canvas.style.height = `${displayH}px`;

        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);
          ctx.drawImage(bmp, 0, 0, displayW, displayH);
          ctx.restore();
        }
        bmp.close();
      } catch {
        if (!cancelled) setError("Could not render image.");
      }
    }

    drawImage();
    return () => {
      cancelled = true;
    };
  }, [imageData, targetWidth]);

  const jumpToPage = useCallback(
    (target: number) => {
      const clamped = Math.max(1, Math.min(totalPages, target));
      setCurrentPage(clamped);
      const el = itemRefs.current.get(clamped);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    },
    [totalPages]
  );

  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  // Two-finger pinch-to-zoom on mobile phones & tablets
  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl) return;

    const getTouchDist = (touches: TouchList) =>
      Math.hypot(
        touches[0].clientX - touches[1].clientX,
        touches[0].clientY - touches[1].clientY
      );

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        const dist = getTouchDist(e.touches);
        if (dist > 10) {
          pinchRef.current = {
            active: true,
            startDist: dist,
            startZoom: zoomRef.current,
            pendingZoom: zoomRef.current,
          };
        }
      } else if (e.touches.length >= 3) {
        pinchRef.current.active = false;
        if (contentWrapperRef.current) {
          contentWrapperRef.current.style.transform = "";
        }
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!pinchRef.current.active || e.touches.length !== 2) return;
      e.preventDefault();
      const dist = getTouchDist(e.touches);
      const nextZoom = Math.min(
        2.6,
        Math.max(
          0.75,
          Number(((pinchRef.current.startZoom * dist) / pinchRef.current.startDist).toFixed(2))
        )
      );
      pinchRef.current.pendingZoom = nextZoom;

      if (contentWrapperRef.current) {
        const liveScale = nextZoom / Math.max(0.5, zoomRef.current);
        contentWrapperRef.current.style.transformOrigin = "center top";
        contentWrapperRef.current.style.transform = `scale(${liveScale})`;
      }
    };

    const finishPinch = (e: TouchEvent) => {
      if (!pinchRef.current.active || e.touches.length >= 2) return;
      pinchRef.current.active = false;
      if (contentWrapperRef.current) {
        contentWrapperRef.current.style.transform = "";
      }
      const committed = pinchRef.current.pendingZoom;
      if (Math.abs(committed - zoomRef.current) >= 0.03) {
        setZoom(committed);
      }
    };

    stageEl.addEventListener("touchstart", handleTouchStart, { passive: true });
    stageEl.addEventListener("touchmove", handleTouchMove, { passive: false });
    stageEl.addEventListener("touchend", finishPinch, { passive: true });
    stageEl.addEventListener("touchcancel", finishPinch, { passive: true });

    return () => {
      stageEl.removeEventListener("touchstart", handleTouchStart);
      stageEl.removeEventListener("touchmove", handleTouchMove);
      stageEl.removeEventListener("touchend", finishPinch);
      stageEl.removeEventListener("touchcancel", finishPinch);
    };
  }, []);

  // Anti-copy, anti-print, and screenshot/capture deterrence (desktop & mobile)
  useEffect(() => {
    const isScreenshotShortcut = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;
      if (e.key === "PrintScreen" || e.code === "PrintScreen") return true;
      // Windows Snipping Tool (Win+Shift+S), macOS Screenshot (Cmd+Shift+3/4/5)
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && ["s", "3", "4", "5"].includes(key)) {
        return true;
      }
      if (mod && key === "p") return true;
      return false;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (isScreenshotShortcut(e)) {
        e.preventDefault();
        e.stopPropagation();
        triggerPrivacyShield(
          "Screenshots and screen capture are restricted for protected lecture notes.",
          true
        );
        return;
      }

      if (
        (mod && ["c", "x", "s", "a", "u"].includes(key)) ||
        (mod && e.shiftKey && ["i", "j", "c"].includes(key)) ||
        e.key === "F12"
      ) {
        e.preventDefault();
        e.stopPropagation();
        showSecurityNotice(
          "Copying, saving, and inspecting are disabled for protected lecture notes."
        );
        return;
      }

      if (e.key === "ArrowRight" || e.key === "PageDown") {
        e.preventDefault();
        jumpToPage(currentPage + 1);
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        jumpToPage(currentPage - 1);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === "PrintScreen" || e.code === "PrintScreen") {
        e.preventDefault();
        triggerPrivacyShield(
          "Screenshot detected. Capturing protected lecture notes is restricted.",
          true
        );
      }
    };

    const onBeforePrint = () => {
      triggerPrivacyShield(
        "Printing and PDF export are disabled for protected lecture notes.",
        true
      );
    };

    const onWindowBlur = () => {
      // Blurs content immediately when external snipping tools or other apps take focus
      if (stageRef.current) {
        stageRef.current.style.visibility = "hidden";
      }
      setPrivacyShieldReason((prev) =>
        prev || "Protected view paused while window is inactive to prevent screen capture."
      );
    };

    const onWindowFocus = () => {
      if (!shieldSticky) {
        clearPrivacyShield();
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (stageRef.current) {
          stageRef.current.style.visibility = "hidden";
        }
        setPrivacyShieldReason((prev) =>
          prev || "Protected view paused while tab or app is in the background."
        );
      } else if (!shieldSticky) {
        clearPrivacyShield();
      }
    };

    // Detect 3-finger screenshot gestures on mobile phones immediately
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length >= 3) {
        triggerPrivacyShield(
          "Three-finger screenshot gesture detected. Screenshots are restricted for protected lecture notes.",
          true
        );
      }
    };

    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("beforeprint", onBeforePrint);
    window.addEventListener("blur", onWindowBlur);
    window.addEventListener("focus", onWindowFocus);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("touchstart", onTouchStart, { capture: true, passive: true });

    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      window.removeEventListener("beforeprint", onBeforePrint);
      window.removeEventListener("blur", onWindowBlur);
      window.removeEventListener("focus", onWindowFocus);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("touchstart", onTouchStart, { capture: true });
    };
  }, [clearPrivacyShield, currentPage, jumpToPage, shieldSticky, showSecurityNotice, triggerPrivacyShield]);

  const FormatIcon =
    note?.format === "ppt"
      ? Presentation
      : note?.format === "image"
      ? FileImage
      : FileText;

  return (
    <div
      className="h-dvh bg-[#eef3f7] text-slate-900 flex flex-col overflow-hidden select-none"
      style={{ WebkitTouchCallout: "none", WebkitUserSelect: "none" }}
      onContextMenu={(e) => {
        e.preventDefault();
        showSecurityNotice(
          "Right-click, long-press save, and copying are disabled on protected notes."
        );
      }}
      onCopy={(e) => {
        e.preventDefault();
        showSecurityNotice("Text copying is disabled on protected lecture notes.");
      }}
      onCut={(e) => {
        e.preventDefault();
        showSecurityNotice("Cutting content is disabled on protected lecture notes.");
      }}
      onDragStart={(e) => e.preventDefault()}
    >
      {/* Shown only if user triggers browser print */}
      <div className="print-blocked-notice hidden p-12 text-center text-slate-900">
        <h1 className="text-2xl font-bold mb-2">Protected Lecture Notes</h1>
        <p>Printing and exporting are disabled by Mentore Solution.</p>
      </div>

      {/* Compact Responsive Glacier Header */}
      <header className="protected-viewer-stage shrink-0 z-30 border-b border-amber-200/70 bg-[#fffdf7]/90 backdrop-blur-xl px-3 sm:px-6 py-2.5 sm:py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <Link
              href="/"
              aria-label="Back to Lecture Library"
              className="inline-flex h-10 sm:h-9 items-center gap-1.5 rounded-xl border border-amber-200 bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-amber-50 active:scale-95 transition shrink-0 focus-visible:outline-2 focus-visible:outline-amber-500 shadow-2xs"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Library</span>
            </Link>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <FormatIcon
                  className="w-4 h-4 text-amber-600 shrink-0"
                  aria-hidden="true"
                />
                <h1 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                  {note ? note.title : "Loading lecture note…"}
                </h1>
              </div>
              {note && (
                <p className="text-[11px] sm:text-xs text-slate-500 truncate">
                  {note.subject} • {note.format.toUpperCase()} •{" "}
                  {formatBytes(note.sizeBytes)}
                </p>
              )}
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/80 bg-emerald-50 px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-semibold text-emerald-800 shrink-0">
            <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden md:inline">Read-Only • No Copy / Download</span>
            <span className="md:hidden">Protected</span>
          </span>
        </div>
      </header>

      {/* Transient security notice */}
      {securityToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-16 right-4 z-50 flex items-center gap-2 rounded-xl border border-amber-300 bg-white/95 backdrop-blur-md px-3.5 py-2 text-xs font-semibold text-amber-900 shadow-xl"
        >
          <ShieldAlert
            className="w-4 h-4 text-amber-600 shrink-0"
            aria-hidden="true"
          />
          <span>{securityToast}</span>
        </div>
      )}

      {/* Scrollable Document Reading Stage */}
      <main
        ref={stageRef}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse" && e.button === 0) {
            mouseDragRef.current = {
              x: e.clientX,
              y: e.clientY,
              active: true,
              warned: false,
            };
          }
        }}
        onPointerMove={(e) => {
          if (
            e.pointerType === "mouse" &&
            mouseDragRef.current.active &&
            !mouseDragRef.current.warned
          ) {
            const dist = Math.hypot(
              e.clientX - mouseDragRef.current.x,
              e.clientY - mouseDragRef.current.y
            );
            if (dist > 18) {
              mouseDragRef.current.warned = true;
              showSecurityNotice(
                "Text selection and copying with the mouse are disabled on protected lecture notes."
              );
            }
          }
        }}
        onPointerUp={() => {
          mouseDragRef.current.active = false;
        }}
        onDoubleClick={() => {
          showSecurityNotice(
            "Copying text is disabled on protected lecture notes."
          );
        }}
        className={`protected-viewer-stage relative flex-1 overflow-auto overscroll-contain bg-gradient-to-b from-[#eef3f7] via-[#f5f7fa] to-[#fdfaf0] touch-pan-x touch-pan-y ${
          privacyShieldReason ? "blur-2xl opacity-0 pointer-events-none" : ""
        }`}
      >
        {loadingText && (
          <div className="min-h-full flex items-center justify-center p-4">
            <div className="w-full max-w-sm rounded-3xl border border-amber-200/80 bg-white/90 backdrop-blur-xl p-6 text-center shadow-xl">
              <Lock
                className="w-8 h-8 text-amber-600 mx-auto mb-3 animate-pulse"
                aria-hidden="true"
              />
              <p className="text-sm font-semibold text-slate-800 mb-3">
                {loadingText}
              </p>
              <div className="w-full h-2 rounded-full bg-amber-100 overflow-hidden">
                <div
                  className="h-full bg-amber-500 transition-all duration-200"
                  style={{ width: `${loadProgress}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-slate-500">{loadProgress}%</p>
            </div>
          </div>
        )}

        {mobileAppRequired && !loadingText && (
          <div className="min-h-full flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-3xl border border-amber-200 bg-white/95 p-6 sm:p-7 text-center shadow-xl">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-800 mb-3">
                <Lock className="h-6 w-6" aria-hidden="true" />
              </span>
              <h2 className="text-lg font-bold text-slate-900 mb-2">
                Open in Mentore Solution App
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed mb-5">
                To prevent screenshots and protect lecture notes on phones, please view this document inside the Mentore Solution Android App.
              </p>
              <div className="flex flex-col gap-2.5">
                {process.env.NEXT_PUBLIC_ANDROID_APK_URL && (
                  <a
                    href={process.env.NEXT_PUBLIC_ANDROID_APK_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-amber-100 hover:bg-amber-300 hover:text-slate-950 transition"
                  >
                    Download Android App (.apk)
                  </a>
                )}
                <Link
                  href="/"
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-200 bg-[#fcfbf6] px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-amber-50"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Return to Library
                </Link>
              </div>
            </div>
          </div>
        )}

        {error && !loadingText && !mobileAppRequired && (
          <div className="min-h-full flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-3xl border border-rose-200 bg-white/95 p-6 text-center shadow-lg">
              <ShieldAlert
                className="w-8 h-8 text-rose-500 mx-auto mb-2"
                aria-hidden="true"
              />
              <h2 className="text-base font-bold text-slate-900 mb-1">
                Cannot Open Lecture Note
              </h2>
              <p className="text-sm text-rose-700 mb-4">{error}</p>
              <Link
                href="/"
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-amber-100 hover:bg-slate-800"
              >
                <ArrowLeft className="w-4 h-4" />
                Return to Library
              </Link>
            </div>
          </div>
        )}

        {!loadingText && !error && !mobileAppRequired && (
          <div
            ref={contentWrapperRef}
            className="w-fit min-w-full px-2.5 sm:px-6 pt-4 sm:pt-6 pb-24 space-y-4 sm:space-y-6 will-change-transform"
          >
            {note?.format === "pdf" &&
              pdfDoc &&
              Array.from({ length: totalPages }, (_, idx) => (
                <PdfCanvasPage
                  key={idx + 1}
                  pdf={pdfDoc}
                  pageNumber={idx + 1}
                  targetWidth={targetWidth}
                  onBecomeVisible={setCurrentPage}
                  onBlockedAction={showSecurityNotice}
                  registerRef={registerItemRef}
                />
              ))}

            {note?.format === "ppt" &&
              pptDeck &&
              pptDeck.slides.map((_, idx) => (
                <PptSlideCanvas
                  key={idx + 1}
                  deck={pptDeck}
                  slideIndex={idx}
                  targetWidth={targetWidth}
                  onBecomeVisible={setCurrentPage}
                  onBlockedAction={showSecurityNotice}
                  registerRef={registerItemRef}
                />
              ))}

            {note?.format === "image" && imageData && (
              <div
                style={{ width: `${targetWidth}px` }}
                className="relative mx-auto rounded-lg sm:rounded-xl overflow-hidden bg-white shadow-[0_12px_36px_rgb(15,23,42,0.12)] ring-1 ring-slate-200"
              >
                <canvas
                  ref={imageCanvasRef}
                  className="block select-none pointer-events-none"
                  draggable={false}
                />
                <div
                  className="absolute inset-0 z-10 bg-transparent"
                  onContextMenu={(e) => {
                    e.preventDefault();
                    showSecurityNotice(
                      "Saving or copying lecture images is disabled."
                    );
                  }}
                  onDragStart={(e) => e.preventDefault()}
                />
              </div>
            )}
          </div>
        )}
      </main>

      {/* Privacy Shield Overlay during Screenshot / Window Blur */}
      {privacyShieldReason && (
        <div
          role="alertdialog"
          aria-live="assertive"
          aria-labelledby="privacy-shield-title"
          className="protected-viewer-stage fixed inset-0 z-40 flex items-center justify-center bg-slate-900/55 backdrop-blur-xl p-4"
        >
          <div className="w-full max-w-md rounded-3xl border border-amber-200 bg-white p-6 sm:p-7 text-center shadow-2xl">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-800 mb-3">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            </span>
            <h2
              id="privacy-shield-title"
              className="text-lg font-bold text-slate-900"
            >
              Protected Content Hidden
            </h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              {privacyShieldReason}
            </p>
            <button
              type="button"
              onClick={clearPrivacyShield}
              className="mt-5 inline-flex items-center justify-center rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-amber-100 hover:bg-amber-300 hover:text-slate-950 transition"
            >
              Resume Reading
            </button>
          </div>
        </div>
      )}

      {/* Thumb-Friendly Frosted Glacier Floating Bottom Bar */}
      {!loadingText && !error && !mobileAppRequired && (
        <div className="protected-viewer-stage pointer-events-none fixed inset-x-0 bottom-3 sm:bottom-5 z-30 flex justify-center px-3">
          <div className="pointer-events-auto inline-flex items-center gap-1 sm:gap-2 rounded-2xl border border-amber-200/90 bg-white/95 px-2.5 py-1.5 shadow-[0_14px_35px_-5px_rgba(15,23,42,0.18)] backdrop-blur-xl">
            {totalPages > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => jumpToPage(currentPage - 1)}
                  disabled={currentPage <= 1}
                  aria-label="Previous page"
                  className="inline-flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-xl text-slate-800 hover:bg-amber-50 active:bg-amber-100 disabled:opacity-35 disabled:pointer-events-none"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <span className="px-1.5 sm:px-2 text-xs sm:text-sm font-bold tabular-nums text-slate-900 whitespace-nowrap">
                  {currentPage}{" "}
                  <span className="text-slate-500 font-normal">/ {totalPages}</span>
                </span>
                <button
                  type="button"
                  onClick={() => jumpToPage(currentPage + 1)}
                  disabled={currentPage >= totalPages}
                  aria-label="Next page"
                  className="inline-flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-xl text-slate-800 hover:bg-amber-50 active:bg-amber-100 disabled:opacity-35 disabled:pointer-events-none"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
                <span className="h-5 w-px bg-amber-200 mx-0.5" aria-hidden="true" />
              </>
            )}

            <button
              type="button"
              onClick={() =>
                setZoom((z) => Math.max(0.75, Number((z - 0.2).toFixed(2))))
              }
              aria-label="Zoom out"
              className="inline-flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-xl text-slate-800 hover:bg-amber-50 active:bg-amber-100"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="min-w-11 text-center text-xs font-bold tabular-nums text-slate-800">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() =>
                setZoom((z) => Math.min(2.6, Number((z + 0.2).toFixed(2))))
              }
              aria-label="Zoom in"
              className="inline-flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-xl text-slate-800 hover:bg-amber-50 active:bg-amber-100"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            {zoom !== 1 && (
              <button
                type="button"
                onClick={() => setZoom(1)}
                aria-label="Fit to screen width"
                title="Fit width"
                className="inline-flex h-10 sm:h-9 items-center gap-1 rounded-xl bg-amber-100 border border-amber-300 px-2.5 text-xs font-semibold text-amber-900 hover:bg-amber-200"
              >
                <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Fit</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
