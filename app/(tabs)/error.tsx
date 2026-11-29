"use client";

import { useEffect } from "react";
import { reportError } from "@/components/ui";

// Shown if a screen crashes. Displays the real error so it can be screenshotted and fixed.
export default function TabError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    reportError("screen crash", error.message || String(error), error.stack);
  }, [error]);
  return (
    <main className="px-6 pt-10">
      <h1 className="text-[2rem] leading-[1.1] font-light mb-4">
        oops, <span className="font-bold">something broke</span>
      </h1>
      <p className="text-sm text-ink/60 mb-2">screenshot this for Claude:</p>
      <pre className="card p-4 text-xs whitespace-pre-wrap break-words mb-4">
        {error.message || String(error)}
        {error.digest ? `\n(digest ${error.digest})` : ""}
        {error.stack ? `\n\n${error.stack.split("\n").slice(0, 6).join("\n")}` : ""}
      </pre>
      <button onClick={reset} className="bg-blue text-white rounded-full px-5 py-2.5 text-sm font-semibold">
        try again
      </button>
    </main>
  );
}
