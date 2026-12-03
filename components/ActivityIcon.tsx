import type { Kind } from "@/lib/activity";

// Line icons for each activity kind (strength is a kettlebell).
const SHAPES: Record<Kind, React.ReactNode> = {
  walk: (
    <>
      <circle cx="13" cy="4" r="1.2" />
      <path d="M7 21l3-4M16 21l-2-4-3-3 1-6M6 12l2-3 4-1 3 3 3 1" />
    </>
  ),
  hike: (
    <>
      {/* mountain with a snowcap line and a little sun */}
      <path d="M2 20l7-12 4 6 2.5-3.5L22 20z" />
      <path d="M7 11.5l2 1.5 2-1.5" />
      <circle cx="18" cy="5" r="1.6" />
    </>
  ),
  run: (
    <>
      <circle cx="14" cy="4" r="1.2" />
      {/* runner nudged right to make room for speed lines, so it reads differently from walk */}
      <path d="M5 17l5 1 .75-1.5M16 21v-4l-4-3 1-6M8 12V9l5-1 3 3 3 1M1.5 7h3M1 10.5h3M1.5 14h2.5" />
    </>
  ),
  strength: (
    <>
      <path d="M9 10.5V8a3 3 0 0 1 6 0v2.5" />
      <circle cx="12" cy="15" r="5" />
    </>
  ),
  swim: (
    <>
      <circle cx="16" cy="6.5" r="1.4" />
      <path d="M6 12l4-3 3 2 2-1M2 17c2 1.4 4 1.4 6 0s4-1.4 6 0 4 1.4 6 0" />
    </>
  ),
  bike: (
    <>
      <circle cx="6" cy="16" r="3.5" />
      <circle cx="18" cy="16" r="3.5" />
      <path d="M6 16l4-7h5l3 7M10 9l2 7M13 6h3" />
    </>
  ),
  hot_yoga: <path d="M12 12c2-2.96 0-7-1-8 0 3.04-1.77 4.74-3 6-1.23 1.26-2 3.24-2 5a6 6 0 1 0 12 0c0-1.53-1.06-3.94-2-5-1.79 3-2.79 3-4 2z" />,
  yoga: (
    <>
      {/* warrior pose */}
      <circle cx="12" cy="4.5" r="1.4" />
      <path d="M3 9h18M12 7v5M12 12l5 3v5M12 12l-6 8" />
    </>
  ),
  other: <path d="M12 3l2.4 5.6L20 11l-5.6 2.4L12 19l-2.4-5.6L4 11l5.6-2.4z" />,
};

export function ActivityIcon({ kind, size = 20 }: { kind: Kind; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {SHAPES[kind]}
    </svg>
  );
}
