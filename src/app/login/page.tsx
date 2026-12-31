"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { InstallButton, ThemeToggle } from "@/components/app-chrome";
import { useApp } from "@/components/providers/app";
import { useSnackbar } from "@/components/providers/snackbar";
import { Avatar, Button, Logo, Segmented, Skeleton } from "@/components/ui";
import { DEMO_PIN } from "@/lib/data/seed";
import { formatCompactINR } from "@/lib/format";

export default function StudentLoginPage() {
  const { roster, session, loginStudent, backend } = useApp();
  const [pending, setPending] = useState<string | null>(null);
  const router = useRouter();
  const snack = useSnackbar();
  const [mode, setMode] = useState<"demo" | "pin">("demo");

  useEffect(() => {
    if (session?.role === "student") router.replace("/");
    if (session?.role === "faculty") router.replace("/faculty");
  }, [session, router]);

  const enter = async (rollNo: string, pin: string) => {
    if (pending) return false;
    setPending(rollNo);
    const r = await loginStudent(rollNo, pin);
    setPending(null);
    if (!r.ok) {
      snack.show({ kind: "error", title: "Couldn't sign you in", body: r.error });
      return false;
    }
    const s = roster?.find((x) => x.rollNo === rollNo.toUpperCase());
    snack.show({ kind: "success", icon: "👋", title: `Welcome, ${s?.name.split(" ")[0] ?? "investor"}`, body: "Markets are waiting." });
    router.replace("/");
    return true;
  };

  return (
    <div className="grid min-h-dvh bg-paper lg:grid-cols-[1.05fr_1fr]">
      {/* Editorial side */}
      <section className="grain relative hidden overflow-hidden bg-night p-12 text-white lg:flex lg:flex-col">
        <Logo dark />
        <div className="relative mt-auto max-w-lg">
          <p className="kicker text-crimson">Semester 4 · OUTCLASS project</p>
          <h1 className="mt-5 font-serif text-5xl leading-[1.02] xl:text-6xl">
            Turn <span className="italic text-lime">₹1 crore</span> into a story you can defend.
          </h1>
          <p className="mt-6 max-w-md text-lg leading-relaxed text-white/65">
            Four months. Live Indian markets. Equities, mutual funds, gold, silver and MCX commodities, ranked in real time against your batch.
          </p>
          <div className="mt-10 grid grid-cols-3 gap-4 border-t border-white/10 pt-8">
            {[
              ["5", "asset classes"],
              ["17", "badges to earn"],
              ["10", "levels to climb"],
            ].map(([n, l]) => (
              <div key={l}>
                <div className="font-serif text-3xl text-white">{n}</div>
                <div className="text-sm text-white/50">{l}</div>
              </div>
            ))}
          </div>
        </div>
        <div aria-hidden className="pointer-events-none absolute -right-24 top-24 h-80 w-80 rounded-full bg-crimson/25 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-20 left-40 h-64 w-64 rounded-full bg-lime/10 blur-3xl" />
      </section>

      {/* Sign-in side */}
      <section className="flex flex-col px-5 py-8 sm:px-10 lg:px-16 lg:py-12">
        <div className="flex items-center justify-between gap-3">
          <div className="lg:hidden">
            <Logo />
          </div>
          <div className="ml-auto flex items-center gap-2">
            <InstallButton />
            <ThemeToggle />
          </div>
        </div>
        <div className="mx-auto my-auto w-full max-w-md pt-10 lg:pt-0">
          <p className="kicker text-crimson">Student sign-in</p>
          <h2 className="mt-2 font-serif text-4xl leading-tight">Welcome to the floor.</h2>
          <p className="mt-2 text-muted">Pick your demo account, or sign in with your roll number and PIN.</p>

          <div className="mt-7">
            <Segmented
              value={mode}
              onChange={setMode}
              options={[
                { value: "demo", label: "Demo students" },
                { value: "pin", label: "Roll number & PIN" },
              ]}
            />
          </div>

          <AnimatePresence mode="wait">
            {mode === "demo" ? (
              <motion.div key="demo" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }} className="mt-5">
                {!roster ? (
                  <div className="grid grid-cols-2 gap-2.5">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <Skeleton key={i} className="h-[68px] rounded-2xl" />
                    ))}
                  </div>
                ) : (
                  <div className="grid max-h-[46vh] grid-cols-2 gap-2.5 overflow-y-auto pr-1">
                    {roster.map((s, i) => (
                      <motion.button
                        key={s.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.03 }}
                        onClick={() => enter(s.rollNo, s.pin || DEMO_PIN)}
                        disabled={Boolean(pending)}
                        aria-busy={pending === s.rollNo}
                        className="group flex items-center gap-3 rounded-2xl border border-line-soft bg-surface p-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-ink/25 hover:shadow-md"
                      >
                        <Avatar name={s.name} hue={s.hue} size={38} />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold">{s.name}</span>
                          <span className="num block text-xs text-muted">{s.rollNo} · {formatCompactINR(s.cash)} cash</span>
                        </span>
                      </motion.button>
                    ))}
                  </div>
                )}
                <p className="mt-3 text-xs text-muted">{backend === "supabase" ? "Demo accounts are shared by everyone." : "Demo accounts live on this device."} Every demo PIN is <b className="text-ink">1234</b>.</p>
              </motion.div>
            ) : (
              <motion.div key="pin" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }}>
                <PinForm onSubmit={enter} />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="mx-auto mt-10 flex w-full max-w-md items-center justify-between border-t border-line-soft pt-5 text-sm">
          <span className="text-muted">Faculty or admin?</span>
          <Link href="/faculty/login" className="font-semibold text-ink underline decoration-crimson decoration-2 underline-offset-4 hover:text-crimson">
            Faculty console →
          </Link>
        </div>
      </section>
    </div>
  );
}

function PinForm({ onSubmit }: { onSubmit: (roll: string, pin: string) => Promise<boolean> }) {
  const [roll, setRoll] = useState("");
  const [pin, setPin] = useState(["", "", "", ""]);
  const [shake, setShake] = useState(0);
  const refs = useRef<(HTMLInputElement | null)[]>([]);

  // The shake remounts the boxes, so refocus the first one afterwards.
  useEffect(() => {
    if (shake) refs.current[0]?.focus();
  }, [shake]);

  const submit = async (digits = pin) => {
    if (!roll.trim() || digits.some((d) => !d)) return;
    if (!(await onSubmit(roll.trim().toUpperCase(), digits.join("")))) {
      setShake((s) => s + 1);
      setPin(["", "", "", ""]);
      refs.current[0]?.focus();
    }
  };

  return (
    <form
      className="mt-5 space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium">Roll number</span>
        <input value={roll} onChange={(e) => setRoll(e.target.value)} placeholder="OC26-01" autoCapitalize="characters" autoComplete="username" className="field uppercase" />
      </label>
      <div>
        <span className="mb-1.5 block text-sm font-medium">4-digit PIN</span>
        <motion.div key={shake} animate={shake ? { x: [0, -10, 10, -6, 6, 0] } : {}} transition={{ duration: 0.4 }} className="flex gap-2.5">
          {pin.map((d, i) => (
            <input
              key={i}
              ref={(el) => {
                refs.current[i] = el;
              }}
              value={d}
              inputMode="numeric"
              autoComplete={i === 0 ? "one-time-code" : "off"}
              aria-label={`PIN digit ${i + 1}`}
              type="password"
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, "");
                const next = [...pin];
                if (!digits) {
                  next[i] = "";
                  setPin(next);
                  return;
                }
                // Typing over a filled box, fast typing or pasting: spread the new digits forward.
                const incoming = pin[i] && digits.length > 1 && digits.startsWith(pin[i]) ? digits.slice(1) : digits;
                let j = i;
                for (const d of incoming) {
                  if (j > 3) break;
                  next[j++] = d;
                }
                setPin(next);
                if (j <= 3) refs.current[j]?.focus();
                else submit(next);
              }}
              onKeyDown={(e) => {
                if (e.key === "Backspace" && !pin[i] && i > 0) refs.current[i - 1]?.focus();
              }}
              className="field num h-14 w-14 text-center text-xl font-semibold"
            />
          ))}
        </motion.div>
      </div>
      <Button type="submit" variant="ink" size="lg" className="w-full">
        Sign in
      </Button>
    </form>
  );
}
