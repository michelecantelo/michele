"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ReactNode, useEffect } from "react";
import type { Line } from "@/lib/copy";

const STAR = "M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2z";
const HEART = "M12 20.5s-7-4.4-9.4-8.8A5 5 0 0 1 12 6.3a5 5 0 0 1 9.4 5.4c-2.4 4.4-9.4 8.8-9.4 8.8z";

export function Star({ size = 16, color = "#FF7A1A", late = false, className = "" }: { size?: number; color?: string; late?: boolean; className?: string }) {
  return (
    <svg className={`${late ? "twinkle-late" : "twinkle"} ${className}`} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d={STAR} fill={color} />
    </svg>
  );
}

export function Heart({ size = 16, color = "#E8402A", className = "" }: { size?: number; color?: string; className?: string }) {
  return (
    <svg className={`beat ${className}`} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d={HEART} fill={color} />
    </svg>
  );
}

export function Headline({ line, kicker }: { line: Line; kicker?: string }) {
  return (
    <div className="relative px-6 pt-6 pb-4 pr-16">
      <Star size={26} className="absolute right-7 top-5" />
      <Star size={14} color="#2E9BE6" late className="absolute right-[3.75rem] top-12" />
      <Heart size={16} className="absolute right-5 top-[4.25rem]" />
      {kicker && <p className="text-sm text-ink/55 mb-1.5">{kicker}</p>}
      <h1 className="font-serif font-normal text-[2.4rem] leading-[1.05] tracking-tight">
        {line.plain}
        <span className="italic">{line.bold}</span>
        {line.after}
      </h1>
    </div>
  );
}

/** Serif section title with an optional twinkle star. */
export function SectionTitle({ children, star = false }: { children: ReactNode; star?: boolean }) {
  return (
    <h2 className="font-serif font-normal text-[1.6rem] leading-tight flex items-center gap-1.5">
      {children}
      {star && <Star size={16} />}
    </h2>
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
  { href: "/activity", label: "Activity", icon: icon(<path d="M12 12c2-2.96 0-7-1-8 0 3.04-1.77 4.74-3 6-1.23 1.26-2 3.24-2 5a6 6 0 1 0 12 0c0-1.53-1.06-3.94-2-5-1.79 3-2.79 3-4 2z" />) },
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
          <h2 className="font-serif font-normal text-[1.75rem] leading-tight">{title}</h2>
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
