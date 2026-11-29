"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ReactNode, useEffect } from "react";
import type { Line } from "@/lib/copy";

export function Headline({ line, kicker }: { line: Line; kicker?: string }) {
  return (
    <div className="px-6 pt-6 pb-4">
      {kicker && <p className="text-sm text-ink/50 mb-1">{kicker}</p>}
      <h1 className="text-[2rem] leading-[1.1] font-light tracking-tight">
        {line.plain}
        <span className="font-bold">{line.bold}</span>
        {line.after}
      </h1>
    </div>
  );
}

const icon = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {d}
  </svg>
);

const TABS = [
  { href: "/", label: "Today", icon: icon(<><path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /></>) },
  { href: "/log", label: "Log", icon: icon(<path d="M4 5h16v11H8l-4 4z" />) },
  { href: "/activity", label: "Activity", icon: icon(<><circle cx="12" cy="12" r="8" /><path d="M12 8v4l3 2" /></>) },
  { href: "/hobbies", label: "Hobbies", icon: icon(<><circle cx="8" cy="9" r="2" /><circle cx="16" cy="9" r="2" /><circle cx="8" cy="15" r="2" /><circle cx="16" cy="15" r="2" /></>) },
  { href: "/trends", label: "Trends", icon: icon(<path d="M4 18l5-6 4 3 7-9" />) },
  { href: "/settings", label: "Settings", icon: icon(<><circle cx="12" cy="12" r="3" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4" /></>) },
];

export function TabBar() {
  const path = usePathname();
  return (
    <nav
      className="fixed left-1/2 -translate-x-1/2 z-30 flex gap-1 bg-navy rounded-full p-1.5 shadow-lg"
      style={{ bottom: "calc(env(safe-area-inset-bottom) + 14px)" }}
    >
      {TABS.map((t) => {
        const active = t.href === "/" ? path === "/" : path.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-label={t.label}
            className={`w-11 h-11 rounded-full grid place-items-center transition ${active ? "bg-blue text-white" : "text-white/60"}`}
          >
            {t.icon}
          </Link>
        );
      })}
    </nav>
  );
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-end" onClick={onClose}>
      <div className="absolute inset-0 bg-ink/30" />
      <div
        className="relative w-full bg-cream rounded-t-[2rem] p-6 max-h-[85vh] overflow-y-auto"
        style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 24px)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold">{title}</h2>
          <button onClick={onClose} className="w-9 h-9 rounded-full bg-white grid place-items-center" aria-label="Close">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Toast({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <div className="fixed left-1/2 -translate-x-1/2 top-[calc(env(safe-area-inset-top)+12px)] z-50 bg-ink text-white text-sm px-4 py-2 rounded-full shadow">
      {text}
    </div>
  );
}

export async function api<T = unknown>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
    body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
  });
  if (res.status === 401) {
    window.location.href = "/login";
    throw new Error("not signed in");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = (data as { error?: string }).error ?? `something went wrong (error ${res.status})`;
    // Server failures are already logged server-side; report the rest from here.
    if (res.status < 500) reportError(`${init?.method ?? "GET"} ${url}`, message);
    throw new Error(message);
  }
  return data as T;
}

// Sends a browser-side error to the server log. Never throws.
export function reportError(where: string, message: string, detail?: string) {
  try {
    fetch("/api/log", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ where: `${where} @ ${location.pathname}`, message, detail }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* ignore */
  }
}

// Catches any uncaught error or rejected promise anywhere in the app and reports it.
export function ErrorReporter() {
  useEffect(() => {
    const onError = (e: ErrorEvent) => reportError("uncaught", e.message, e.error?.stack);
    const onRejection = (e: PromiseRejectionEvent) => {
      const r = e.reason as { message?: string; stack?: string } | undefined;
      reportError("unhandled promise", r?.message ?? String(e.reason), r?.stack);
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}
