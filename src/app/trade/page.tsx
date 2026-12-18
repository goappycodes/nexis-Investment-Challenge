"use client";

import { useMemo, useState } from "react";
import { useLive, useStudentId } from "@/components/hooks";
import { Card, ErrorNote, MarketPills, PageTitle, Pct, SourceTag } from "@/components/ui";
import type { PortfolioResponse, QuotesResponse } from "@/lib/api-types";
import { formatINR, formatIST, formatQty } from "@/lib/format";
import { ASSET_CLASS_COLOR, ASSET_CLASS_LABEL, type AssetClass } from "@/lib/instruments";
import { tradeCosts } from "@/lib/portfolio";

const TABS: (AssetClass | "ALL")[] = ["ALL", "EQUITY", "ETF", "MUTUAL_FUND", "BULLION", "COMMODITY"];

export default function TradePage() {
  const [studentId] = useStudentId();
  const quotes = useLive<QuotesResponse>("/api/quotes", 10_000);
  const portfolio = useLive<PortfolioResponse>(
    `/api/portfolio${studentId ? `?student=${encodeURIComponent(studentId)}` : ""}`,
    15_000,
  );

  const [tab, setTab] = useState<AssetClass | "ALL">("ALL");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(null);

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (quotes.data?.instruments ?? []).filter(
      (i) =>
        (tab === "ALL" || i.assetClass === tab) &&
        (!q || i.name.toLowerCase().includes(q) || i.symbol.toLowerCase().includes(q)),
    );
  }, [quotes.data, tab, search]);

  const inst = quotes.data?.instruments.find((i) => i.symbol === selected) ?? null;

  return (
    <>
      <PageTitle title="Trade">
        <MarketPills markets={quotes.data?.markets} />
      </PageTitle>
      <ErrorNote error={quotes.error ?? portfolio.error} />

      <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
        <Card className="p-0 sm:p-0">
          <div className="space-y-3 border-b border-slate-100 p-4">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search stocks, funds, commodities…"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {TABS.map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium ${
                    tab === t ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {t === "ALL" ? "All" : ASSET_CLASS_LABEL[t]}
                </button>
              ))}
            </div>
          </div>
          {!quotes.data ? (
            <div className="h-80 animate-pulse bg-slate-100" />
          ) : (
            <ul className="divide-y divide-slate-100">
              {list.map((i) => (
                <li key={i.symbol}>
                  <button
                    onClick={() => setSelected(i.symbol)}
                    className={`flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50 ${
                      selected === i.symbol ? "bg-emerald-50" : ""
                    }`}
                  >
                    <span className="h-8 w-1 rounded-full" style={{ background: ASSET_CLASS_COLOR[i.assetClass] }} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{i.name}</div>
                      <div className="flex items-center gap-1.5 text-xs text-slate-500">
                        {i.exchange} · {i.symbol} {i.quote ? <SourceTag source={i.quote.source} /> : null}
                      </div>
                    </div>
                    {i.quote ? (
                      <div className="text-right">
                        <div className="font-semibold tabular-nums">{formatINR(i.quote.price)}</div>
                        <div className="text-xs">
                          <Pct value={i.quote.changePct} /> <span className="text-slate-400">/ {i.unit}</span>
                        </div>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">no price</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {quotes.data ? (
            <div className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500">Prices as of {formatIST(quotes.data.asOf)} · refreshes every 10s</div>
          ) : null}
        </Card>

        <div className="lg:sticky lg:top-20 lg:self-start">
          {inst && inst.quote && portfolio.data ? (
            <OrderTicket
              key={inst.symbol}
              inst={inst}
              price={inst.quote.price}
              portfolio={portfolio.data}
              onDone={() => {
                portfolio.refresh();
                quotes.refresh();
              }}
            />
          ) : (
            <Card>
              <p className="text-sm text-slate-500">Pick an instrument to place an order.</p>
              {portfolio.data ? (
                <p className="mt-3 text-sm">
                  Trading as <b>{portfolio.data.student.name}</b> · cash{" "}
                  <b className="tabular-nums">{formatINR(portfolio.data.summary.cash)}</b>
                </p>
              ) : null}
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

function OrderTicket({
  inst,
  price,
  portfolio,
  onDone,
}: {
  inst: QuotesResponse["instruments"][number];
  price: number;
  portfolio: PortfolioResponse;
  onDone: () => void;
}) {
  const [side, setSide] = useState<"BUY" | "SELL">("BUY");
  const [qty, setQty] = useState<string>(String(inst.lotSize));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const cfg = portfolio.config;
  const held = portfolio.positions.find((p) => p.symbol === inst.symbol)?.qty ?? 0;
  const n = Number(qty) || 0;
  const { fillPrice: fill, fees } = tradeCosts(cfg, inst, side, price, n);
  const value = fill * n;
  const total = side === "BUY" ? value + fees : value - fees;
  const isFund = inst.assetClass === "MUTUAL_FUND";

  async function submit() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/trade", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ studentId: portfolio.student.id, symbol: inst.symbol, side, qty: n }),
      });
      const body = await res.json();
      if (!res.ok) setMsg({ ok: false, text: body.error ?? "Order rejected." });
      else {
        setMsg({ ok: true, text: `${side === "BUY" ? "Bought" : "Sold"} ${formatQty(n)} ${inst.unit}(s) at ${formatINR(body.transaction.price)}.` });
        onDone();
      }
    } catch {
      setMsg({ ok: false, text: "Network error. Try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <div className="text-xs text-slate-500">
        {inst.exchange} · {inst.symbol}
      </div>
      <div className="font-semibold">{inst.name}</div>
      <div className="mt-1 text-2xl font-bold tabular-nums">
        {formatINR(price)} <span className="text-sm font-normal text-slate-500">/ {inst.unit}</span>
      </div>

      <div className="mt-4 grid grid-cols-2 rounded-lg bg-slate-100 p-1">
        {(["BUY", "SELL"] as const).map((s) => (
          <button
            key={s}
            onClick={() => setSide(s)}
            className={`rounded-md py-1.5 text-sm font-semibold ${
              side === s ? (s === "BUY" ? "bg-emerald-600 text-white" : "bg-rose-600 text-white") : "text-slate-600"
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      <label className="mt-4 block text-sm font-medium">
        Quantity ({inst.unit}s{!inst.fractional && inst.lotSize > 1 ? `, lots of ${inst.lotSize}` : ""})
        <input
          type="number"
          inputMode="decimal"
          min={0}
          step={inst.fractional ? "0.001" : inst.lotSize}
          value={qty}
          onChange={(e) => setQty(e.target.value)}
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
        />
      </label>

      <dl className="mt-4 space-y-1.5 text-sm">
        <Row k="Est. fill price" v={formatINR(fill)} />
        <Row k="Order value" v={formatINR(value)} />
        <Row k="Brokerage" v={formatINR(fees)} />
        <Row k={side === "BUY" ? "Total debit" : "Net credit"} v={<b>{formatINR(total)}</b>} />
        <Row k="Cash available" v={formatINR(portfolio.summary.cash)} />
        <Row k="You hold" v={`${formatQty(held)} ${inst.unit}s`} />
      </dl>

      <button
        disabled={busy || n <= 0}
        onClick={submit}
        className={`mt-4 w-full rounded-lg py-2.5 font-semibold text-white disabled:opacity-50 ${
          side === "BUY" ? "bg-emerald-600" : "bg-rose-600"
        }`}
      >
        {busy ? "Placing…" : `${side === "BUY" ? "Buy" : "Sell"} ${inst.symbol}`}
      </button>
      {msg ? (
        <p className={`mt-3 rounded-lg px-3 py-2 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>{msg.text}</p>
      ) : null}
      <p className="mt-3 text-xs text-slate-500">
        {isFund
          ? "Direct plan: fills at the latest published NAV, no brokerage."
          : `Fills at the live price${cfg.costsEnabled ? ` ± ${cfg.slippageBps} bps slippage, brokerage ${cfg.brokerageBps} bps (max ₹${cfg.brokerageCap})` : ""}.`}
        {!cfg.allowShort ? " No short selling." : ""}
      </p>
    </Card>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-slate-500">{k}</dt>
      <dd className="tabular-nums">{v}</dd>
    </div>
  );
}
