"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpenCheck, Menu, ShieldCheck, Video, X } from "lucide-react";

export default function SiteHeader() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isHome = pathname === "/";
  const isAdmin = pathname?.startsWith("/admin");

  return (
    <header className="sticky top-0 z-40 border-b border-amber-200/60 bg-[#fffdf7]/85 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <Link
          href="/"
          className="flex items-center gap-3 min-w-0 focus-visible:outline-2 focus-visible:outline-amber-600 rounded-xl"
        >
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-200 via-yellow-100 to-sky-100 text-slate-900 border border-amber-300/70 shadow-xs">
            <BookOpenCheck className="h-5 w-5 text-amber-800" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block text-sm sm:text-base font-bold tracking-tight text-slate-900 truncate">
              Mentore Solution
            </span>
            <span className="block text-[11px] font-medium text-slate-500 truncate">
              Protected Notes &amp; AWS Cloud Portal
            </span>
          </span>
        </Link>

        <nav aria-label="Primary" className="flex items-center gap-2">
          <button
            type="button"
            className="sm:hidden inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-white/90 px-3 py-2 text-sm font-medium text-slate-800 hover:bg-amber-50"
            aria-expanded={mobileOpen}
            aria-controls="primary-mobile-nav"
            onClick={() => setMobileOpen((o) => !o)}
          >
            {mobileOpen ? (
              <X className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Menu className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Menu</span>
          </button>

          <ul className="hidden sm:flex items-center gap-1.5">
            <li>
              <Link
                href="/"
                aria-current={isHome ? "page" : undefined}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
                  isHome
                    ? "bg-amber-100 text-slate-900 border border-amber-300/80 shadow-2xs"
                    : "text-slate-700 hover:bg-amber-50/70"
                }`}
              >
                Lecture Notes
              </Link>
            </li>
            <li>
              <a
                href="#video-lectures"
                className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-amber-50/70 transition"
              >
                <Video className="h-4 w-4 text-amber-600" aria-hidden="true" />
                <span>AWS Videos</span>
              </a>
            </li>
            <li>
              <Link
                href="/admin"
                aria-current={isAdmin ? "page" : undefined}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
                  isAdmin
                    ? "bg-slate-900 text-amber-200 shadow-xs"
                    : "border border-amber-200/80 bg-white/80 text-slate-800 hover:bg-amber-50"
                }`}
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>Admin</span>
              </Link>
            </li>
          </ul>
        </nav>
      </div>

      {mobileOpen && (
        <div
          id="primary-mobile-nav"
          className="sm:hidden border-t border-amber-200/60 bg-[#fffdf7]/95 backdrop-blur-xl px-4 py-3 space-y-1.5"
        >
          <Link
            href="/"
            aria-current={isHome ? "page" : undefined}
            onClick={() => setMobileOpen(false)}
            className="block rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-900 hover:bg-amber-50"
          >
            Lecture Notes
          </Link>
          <a
            href="#video-lectures"
            onClick={() => setMobileOpen(false)}
            className="block rounded-xl px-3 py-2.5 text-sm font-medium text-slate-800 hover:bg-amber-50"
          >
            AWS Video Lectures
          </a>
          <Link
            href="/admin"
            aria-current={isAdmin ? "page" : undefined}
            onClick={() => setMobileOpen(false)}
            className="block rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-900 bg-amber-100/80 border border-amber-200 hover:bg-amber-200/70"
          >
            Admin Portal (Shubham Gayke)
          </Link>
        </div>
      )}
    </header>
  );
}
