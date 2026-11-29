import { Headline } from "@/components/ui";
import type { Line } from "@/lib/copy";

export function ComingSoon({ line, note }: { line: Line; note: string }) {
  return (
    <main>
      <Headline line={line} />
      <div className="mx-4 card p-6">
        <p className="font-semibold">coming in the next build ✦</p>
        <p className="text-sm text-ink/60 mt-1">{note}</p>
      </div>
    </main>
  );
}
