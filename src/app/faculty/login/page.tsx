"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useApp } from "@/components/providers/app";
import { useSnackbar } from "@/components/providers/snackbar";
import { Logo } from "@/components/ui";

export default function FacultyLoginPage() {
  const { loginFaculty, track } = useApp();
  const router = useRouter();
  const snack = useSnackbar();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [demo, setDemo] = useState<{ email: string; password: string } | null>(null);

  useEffect(() => {
    track(fetch("/api/auth/faculty").then((r) => r.json()))
      .then((d) => setDemo(d.demo))
      .catch(() => {});
  }, [track]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await loginFaculty(email, password);
    setBusy(false);
    if (!r.ok) {
      setError(r.error ?? "Sign-in failed.");
      return;
    }
    snack.show({ kind: "success", title: "Signed in to the faculty console" });
    const next = new URLSearchParams(window.location.search).get("next");
    router.replace(next?.startsWith("/faculty") ? next : "/faculty");
    router.refresh();
  }

  return (
    <main className="grain min-h-dvh bg-console px-5 py-8 text-white sm:px-8 sm:py-12">
      <div className="mx-auto grid min-h-[calc(100dvh-6rem)] max-w-6xl items-center gap-12 lg:grid-cols-[1.15fr_0.85fr]">
        <section className="max-w-xl">
          <Logo dark />
          <p className="kicker mt-16 text-[#ff4d73]">Faculty console</p>
          <h1 className="mt-4 font-serif text-4xl leading-[1.05] sm:text-6xl">Run the challenge. Keep it fair.</h1>
          <p className="mt-6 max-w-lg text-base leading-7 text-white/60 sm:text-lg">
            Set the window, freeze trading, reward great thinking with bonus XP, and export results for grading.
          </p>
        </section>

        <section className="rounded-3xl border border-white/10 bg-console-2 p-6 shadow-2xl shadow-black/40 sm:p-9">
          <p className="kicker text-white/45">Restricted access</p>
          <h2 className="mt-3 font-serif text-3xl">Welcome back</h2>
          <p className="mt-2 text-sm leading-6 text-white/55">Use your NEXIS faculty account to continue.</p>

          <form onSubmit={submit} className="mt-7 space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-sm text-white/70">Email</span>
              <input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className="field-dark" placeholder="you@nexisschool.com" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm text-white/70">Password</span>
              <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="field-dark" />
            </label>
            {error ? <p role="alert" className="rounded-xl bg-crimson/15 px-3 py-2 text-sm text-[#ff8aa1]">{error}</p> : null}
            <button
              disabled={busy}
              className="h-12 w-full rounded-xl bg-crimson font-semibold text-white shadow-lg shadow-crimson/30 transition hover:bg-crimson-deep active:scale-[0.98] disabled:opacity-50"
            >
              {busy ? "Signing in…" : "Sign in"}
            </button>
          </form>

          {demo ? (
            <div className="mt-6 rounded-2xl border border-lime/25 bg-lime/5 p-4 text-sm">
              <div className="font-semibold text-lime">Demo faculty account</div>
              <div className="num mt-1 text-white/70">
                {demo.email} · {demo.password}
              </div>
              <button
                type="button"
                onClick={() => {
                  setEmail(demo.email);
                  setPassword(demo.password);
                }}
                className="mt-3 rounded-lg bg-lime px-3 py-1.5 text-xs font-semibold text-night"
              >
                Fill demo credentials
              </button>
              <p className="mt-3 text-xs text-white/45">Set FACULTY_EMAIL and FACULTY_PASSWORD on Vercel to replace this.</p>
            </div>
          ) : null}

          <Link href="/login" className="mt-6 inline-block text-sm text-white/55 hover:text-white">
            ← Student sign-in
          </Link>
        </section>
      </div>
    </main>
  );
}
