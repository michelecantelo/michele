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

// Icons for Strava sport types that fall under "other" (navy circle). Unknown ones get the sparkle.
const OTHER_SHAPES: [RegExp, React.ReactNode][] = [
  [/tennis|pickleball|squash|racquet|badminton|padel/, (<><ellipse cx="10" cy="9" rx="6" ry="7" transform="rotate(-40 10 9)" /><path d="M6.5 6.5l7 7M13.5 4.5l-7 9M14.5 14.5l6 6" /><circle cx="19.5" cy="5" r="1.4" /></>)],
  [/golf/, (<><path d="M8 21V3l9 4-9 4" /><path d="M4 21h10" /></>)],
  [/row|canoe|kayak|paddle|sail/, (<><path d="M4 20L18 6" /><path d="M16.5 3.5l4 4-2.5 2.5-4-4z" /><path d="M2 21h8" /></>)],
  [/ski|snowboard|snowshoe/, (<path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9.5 3.5L12 6l2.5-2.5M9.5 20.5L12 18l2.5 2.5" />)],
  [/skate/, (<><path d="M5 17h13a3 3 0 0 0 0-6h-4l-2-5H6v11" /><path d="M3 20h18" /></>)],
  [/climb/, (<><circle cx="6" cy="19" r="2" /><circle cx="15" cy="16" r="2" /><circle cx="8" cy="10" r="2" /><circle cx="17" cy="6" r="2" /></>)],
  [/surf|swim/, (<path d="M2 15c2 0 2-1.5 4-1.5s2 1.5 4 1.5 2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5M2 19c2 0 2-1.5 4-1.5s2 1.5 4 1.5 2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5M8 11c1-4 5-6 9-5" />)],
  [/soccer|football|basketball|volleyball|rugby|softball|baseball|hockey/, (<><circle cx="12" cy="12" r="9" /><path d="M12 7.5l4 3-1.5 4.5h-5L8 10.5z" /></>)],
  [/stair|elliptical/, (<path d="M3 20h5v-5h5v-5h5V5h3" />)],
  [/dance/, (<><path d="M9 18V5l11-2v13" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="17.5" cy="16" r="2.5" /></>)],
];

export function ActivityIcon({ kind, type, size = 20 }: { kind: Kind; type?: string | null; size?: number }) {
  const t = (type ?? "").toLowerCase();
  const shape = kind === "other" && t ? OTHER_SHAPES.find(([re]) => re.test(t))?.[1] : undefined;
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {shape ?? SHAPES[kind]}
    </svg>
  );
}
