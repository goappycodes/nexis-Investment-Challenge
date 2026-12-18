"use client";

import { useState } from "react";
import { useAdminKey, useLive } from "@/components/hooks";
import { Card, ErrorNote, PageTitle, Pnl } from "@/components/ui";
import type { AdminResponse } from "@/lib/api-types";
import type { ChallengeConfig } from "@/lib/config";
import { formatINR } from "@/lib/format";

export default function AdminPage() {
  const [key, setKey] = useAdminKey();
  const headers = key ? { "x-admin-key": key } : undefined;
  const { data, error, refresh } = useLive<AdminResponse>("/api/admin", 20_000, { headers });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function post(body: object, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "content-type": "application/json", ...(headers ?? {}) },
        body: JSON.stringify(body),
      });
      const out = await res.json();
      setNote(res.ok ? "Saved." : out.error ?? "Failed.");
      refresh();
    } finally {
      setBusy(false);
    }
  }

  const exportHref = `/api/admin/export${key ? `?key=${encodeURIComponent(key)}` : ""}`;

  return (
    <>
      <PageTitle title="Faculty console">
        <a href={exportHref} className="rounded-lg bg-slate-900 px-3 py-2 text-center text-sm font-medium text-white">
          Export results (CSV)
        </a>
      </PageTitle>

      {error ? (
        <Card className="mb-5">
          <ErrorNote error={error} />
          <label className="block text-sm font-medium">
            Admin key
            <input
              type="password"
              defaultValue={key}
              onBlur={(e) => setKey(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </label>
        </Card>
      ) : null}

      {data && !data.protected ? (
        <div className="mb-5 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          This console is open to anyone. Set <code>ADMIN_KEY</code> in the Vercel project settings to lock it, and
          add real faculty login before the challenge starts.
        </div>
      ) : null}

      {note ? <div className="mb-4 rounded-xl bg-slate-100 px-4 py-2 text-sm">{note}</div> : null}

      {data ? (
        <div className="grid gap-5 lg:grid-cols-[380px_1fr]">
          <ConfigForm config={data.config} busy={busy} onSave={(config) => post({ action: "config", config })} />

          <Card className="overflow-hidden p-0 sm:p-0">
            <div className="flex items-center justify-between p-4">
              <h2 className="font-semibold">Students ({data.rows.length})</h2>
              <button
                disabled={busy}
                onClick={() => post({ action: "resetAll" }, "Reset EVERY student to the starting cash and delete all trades?")}
                className="rounded-lg border border-rose-300 px-3 py-1.5 text-sm font-medium text-rose-700 disabled:opacity-50"
              >
                Reset all
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2">#</th>
                    <th className="px-4 py-2">Student</th>
                    <th className="px-4 py-2 text-right">Value</th>
                    <th className="px-4 py-2 text-right">Return</th>
                    <th className="px-4 py-2 text-right">Trades</th>
                    <th className="px-4 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.rows.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-2.5 tabular-nums text-slate-500">{r.rank}</td>
                      <td className="px-4 py-2.5">
                        <div className="font-medium">{r.name}</div>
                        <div className="text-xs text-slate-500">{r.rollNo}</div>
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{formatINR(r.totalValue, { whole: true })}</td>
                      <td className="px-4 py-2.5 text-right">
                        <Pnl value={r.absReturn} pct={r.pctReturn} />
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{r.trades}</td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          disabled={busy}
                          onClick={() => post({ action: "resetStudent", studentId: r.id }, `Reset ${r.name} to the starting cash and delete their trades?`)}
                          className="text-xs font-medium text-rose-700 hover:underline disabled:opacity-50"
                        >
                          Reset
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      ) : !error ? (
        <div className="h-96 animate-pulse rounded-2xl bg-slate-200" />
      ) : null}
    </>
  );
}

function ConfigForm({
  config,
  busy,
  onSave,
}: {
  config: ChallengeConfig;
  busy: boolean;
  onSave: (c: Partial<ChallengeConfig>) => void;
}) {
  const [c, setC] = useState(config);
  const set = <K extends keyof ChallengeConfig>(k: K, v: ChallengeConfig[K]) => setC((p) => ({ ...p, [k]: v }));

  return (
    <Card>
      <h2 className="mb-3 font-semibold">Challenge settings</h2>
      <div className="space-y-3 text-sm">
        <Toggle label="Freeze all trading" checked={c.tradingFrozen} onChange={(v) => set("tradingFrozen", v)} danger />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Start date (IST)">
            <input type="date" value={c.startDate} onChange={(e) => set("startDate", e.target.value)} className="input" />
          </Field>
          <Field label="End date (IST)">
            <input type="date" value={c.endDate} onChange={(e) => set("endDate", e.target.value)} className="input" />
          </Field>
        </div>
        <Toggle label="Enforce market hours (NSE / MCX)" checked={c.enforceMarketHours} onChange={(v) => set("enforceMarketHours", v)} />
        <Toggle label="Allow short selling" checked={c.allowShort} onChange={(v) => set("allowShort", v)} />
        <Toggle label="Apply brokerage & slippage" checked={c.costsEnabled} onChange={(v) => set("costsEnabled", v)} />
        <div className="grid grid-cols-3 gap-3">
          <Field label="Brokerage bps">
            <input type="number" min={0} value={c.brokerageBps} onChange={(e) => set("brokerageBps", Number(e.target.value))} className="input" />
          </Field>
          <Field label="Cap ₹/order">
            <input type="number" min={0} value={c.brokerageCap} onChange={(e) => set("brokerageCap", Number(e.target.value))} className="input" />
          </Field>
          <Field label="Slippage bps">
            <input type="number" min={0} value={c.slippageBps} onChange={(e) => set("slippageBps", Number(e.target.value))} className="input" />
          </Field>
        </div>
        <Field label="Max % of capital per instrument (0 = no limit)">
          <input type="number" min={0} max={100} value={c.maxPositionPct} onChange={(e) => set("maxPositionPct", Number(e.target.value))} className="input" />
        </Field>
        <button
          disabled={busy}
          onClick={() => onSave(c)}
          className="w-full rounded-lg bg-emerald-600 py-2 font-semibold text-white disabled:opacity-50"
        >
          Save settings
        </button>
      </div>
    </Card>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>
      {children}
    </label>
  );
}

function Toggle({ label, checked, onChange, danger }: { label: string; checked: boolean; onChange: (v: boolean) => void; danger?: boolean }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3">
      <span className={danger && checked ? "font-semibold text-rose-700" : ""}>{label}</span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-emerald-600" />
    </label>
  );
}
