"use client";

import { useState } from "react";

export default function Login() {
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ passcode }),
    });
    if (res.ok) window.location.href = "/";
    else {
      setError("hmm, that's not it bestie");
      setBusy(false);
    }
  }

  return (
    <main className="min-h-dvh max-w-md mx-auto px-6 flex flex-col justify-center">
      <h1 className="text-[2.25rem] leading-[1.1] font-light mb-8">
        hi <span className="font-bold">michele</span>.<br />
        it&apos;s giving <span className="font-bold">you</span>.
      </h1>
      <form onSubmit={submit} className="space-y-3">
        <input
          type="password"
          autoFocus
          value={passcode}
          onChange={(e) => setPasscode(e.target.value)}
          placeholder="passcode"
          className="w-full bg-white rounded-full px-5 py-4 outline-none focus:ring-2 ring-blue"
        />
        <button disabled={busy || !passcode} className="w-full bg-blue text-white rounded-full py-4 font-semibold disabled:opacity-50">
          let me in
        </button>
        {error && <p className="text-sm text-ink/60 text-center">{error}</p>}
      </form>
    </main>
  );
}
