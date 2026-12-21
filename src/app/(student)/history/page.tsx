"use client";

import { useMemo, useState } from "react";
import { useMe } from "@/components/providers/selectors";
import { useSnackbar } from "@/components/providers/snackbar";
import { HoldingsCard } from "@/components/student-widgets";
import { Button, Card, Delta, EmptyState, Segmented, SectionTitle, Skeleton } from "@/components/ui";
import { download, toCsv } from "@/lib/csv";
import { formatIST, formatINR, formatQty } from "@/lib/format";
import { ASSET_CLASS_COLOR, getInstrument, tickerOf } from "@/lib/instruments";
import { buildPositions } from "@/lib/portfolio";

export default function HistoryPage() {
  const me = useMe();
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

  const exportCsv = () => {
    const csv = toCsv(
      ["Time (IST)", "Side", "Symbol", "Instrument", "Quantity", "Fill price (INR)", "Charges (INR)", "Cash impact (INR)", "Realised P&L (INR)"],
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
                      <div className="text-xs">
                        P&L <Delta value={pnl} />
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
