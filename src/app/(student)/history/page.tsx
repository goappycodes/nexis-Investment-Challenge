"use client";

import { useMemo, useState } from "react";
import { useApp } from "@/components/providers/app";
import { useMe } from "@/components/providers/selectors";
import { useSnackbar } from "@/components/providers/snackbar";
import { HoldingsCard } from "@/components/student-widgets";
import { Button, Card, Delta, EmptyState, Segmented, SectionTitle, Skeleton, tone } from "@/components/ui";
import { download, toCsv } from "@/lib/csv";
import { formatIST, formatINR, formatQty, formatSignedINR } from "@/lib/format";
import { ASSET_CLASS_COLOR, getInstrument, tickerOf } from "@/lib/instruments";
import { buildPositions } from "@/lib/portfolio";

export default function HistoryPage() {
  const me = useMe();
  const { quotes } = useApp();
  const snack = useSnackbar();
  const [side, setSide] = useState<"ALL" | "BUY" | "SELL">("ALL");

  const txns = useMemo(() => (me ? [...me.txns].sort((a, b) => b.at.localeCompare(a.at)) : []), [me]);
  const sellPnl = useMemo(() => (me ? buildPositions(me.txns).sellPnl : new Map<string, number>()), [me]);

  if (!me) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-12 w-56" />
        <Skeleton className="h-72 rounded-3xl" />
        <Skeleton className="h-96 rounded-3xl" />
      </div>
    );
  }

  const shown = txns.filter((t) => side === "ALL" || t.side === side);
  const realised = me.summary.realizedPnl;
  const unrealised = me.positions.reduce((sum, p) => sum + p.pnl, 0);

  /** A sell's realised P&L as a % of what those units cost (average-cost basis). */
  const sellPct = (cashFlow: number, pnl: number) => {
    const basis = cashFlow - pnl;
    return basis > 0 ? (pnl / basis) * 100 : undefined;
  };
  /** How a buy has done since: those units at today's price vs what they cost, fees included. */
  const sinceBuy = (t: (typeof txns)[number]) => {
    const q = quotes.get(t.symbol);
    if (t.side !== "BUY" || !q) return undefined;
    const cost = -t.cashFlow;
    const pnl = t.qty * q.price - cost;
    return { pnl, pct: cost > 0 ? (pnl / cost) * 100 : 0 };
  };

  const exportCsv = () => {
    const csv = toCsv(
      ["Time (IST)", "Side", "Symbol", "Instrument", "Quantity", "Fill price (INR)", "Charges (INR)", "Cash impact (INR)", "Realised P&L (INR)", "Since buy at today's price (INR)"],
      txns.map((t) => [
        formatIST(t.at),
        t.side,
        t.symbol,
        getInstrument(t.symbol)?.name ?? t.symbol,
        t.qty,
        t.price.toFixed(2),
        t.fees.toFixed(2),
        t.cashFlow.toFixed(2),
        sellPnl.has(t.id) ? sellPnl.get(t.id)!.toFixed(2) : "",
        sinceBuy(t)?.pnl.toFixed(2) ?? "",
      ]),
    );
    download(`outclass-${me.student.rollNo}-trades.csv`, csv);
    snack.show({ kind: "success", title: "Trade history downloaded" });
  };

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="kicker text-crimson">Records</p>
          <h1 className="mt-1 font-serif text-3xl sm:text-4xl">Holdings & history</h1>
        </div>
        <Button variant="outline" size="sm" onClick={exportCsv} disabled={!txns.length}>
          Export CSV
        </Button>
      </div>

      <Card>
        <SectionTitle kicker="Profit & loss" title="How your trades have done" />
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {[
            { label: "Realised", hint: "Locked in by selling", value: realised },
            { label: "Unrealised", hint: "On shares you still hold", value: unrealised },
            { label: "Total", hint: "Realised + unrealised", value: realised + unrealised },
          ].map((x) => (
            <div key={x.label} className="rounded-2xl bg-paper-2 p-3 sm:p-4">
              <div className="kicker !text-[10px] text-muted">{x.label}</div>
              <div className={`num mt-1 truncate font-serif text-lg sm:text-2xl ${tone(x.value)}`}>{formatSignedINR(x.value)}</div>
              <div className="mt-0.5 hidden text-xs text-muted sm:block">{x.hint}</div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted">
          Realised P&L uses your average buy price, charges included. Each buy shows how those units have done since at today&apos;s price.
        </p>
      </Card>

      <HoldingsCard positions={me.positions} />

      <Card className="p-0">
        <div className="p-5 pb-3">
          <SectionTitle
            kicker="Transactions"
            title={`${txns.length} trade${txns.length === 1 ? "" : "s"}`}
            action={
              <Segmented
                value={side}
                onChange={setSide}
                options={[
                  { value: "ALL", label: "All" },
                  { value: "BUY", label: "Buys" },
                  { value: "SELL", label: "Sells" },
                ]}
              />
            }
          />
        </div>
        {shown.length === 0 ? (
          <EmptyState icon="🧾" title="No trades here yet" body="Your buys and sells appear here with exact fill prices and charges, in IST." />
        ) : (
          <ul className="divide-y divide-line-soft">
            {shown.map((t) => {
              const inst = getInstrument(t.symbol);
              const pnl = sellPnl.get(t.id);
              const since = sinceBuy(t);
              return (
                <li key={t.id} className="flex items-center gap-3 px-5 py-3.5">
                  <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl text-xs font-bold ${t.side === "BUY" ? "bg-gain-soft text-gain" : "bg-loss-soft text-loss"}`}>
                    {t.side === "BUY" ? "B" : "S"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      {inst ? <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: ASSET_CLASS_COLOR[inst.assetClass] }} /> : null}
                      <span className="truncate font-medium">{inst?.name ?? t.symbol}</span>
                    </div>
                    <div className="num text-xs text-muted">
                      {inst?.assetClass === "EQUITY" ? `${inst.exchange} · ${tickerOf(inst)} · ` : ""}
                      {formatQty(t.qty)} @ {formatINR(t.price)} · {formatIST(t.at)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className={`num text-sm font-semibold ${t.cashFlow >= 0 ? "text-gain" : "text-ink"}`}>
                      {t.cashFlow >= 0 ? "+" : "−"}
                      {formatINR(Math.abs(t.cashFlow), { whole: true })}
                    </div>
                    {pnl !== undefined ? (
                      <div className="text-xs" title="Realised profit or loss on this sale">
                        <span className="text-muted">P&L</span> <Delta value={pnl} pct={sellPct(t.cashFlow, pnl)} />
                      </div>
                    ) : since ? (
                      <div className="text-xs" title="These units at today's price vs what you paid, charges included">
                        <span className="text-muted">Since buy</span> <Delta value={since.pnl} pct={since.pct} />
                      </div>
                    ) : t.fees ? (
                      <div className="num text-xs text-muted">fees {formatINR(t.fees)}</div>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
