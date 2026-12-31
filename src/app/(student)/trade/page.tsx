"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { IconSearch } from "@/components/icons";
import { useApp } from "@/components/providers/app";
import { useMe } from "@/components/providers/selectors";
import { PriceHistory } from "@/components/PriceHistory";
import { useSnackbar } from "@/components/providers/snackbar";
import { AnimatedNumber, Button, Card, Delta, MarketPills, Segmented, Skeleton, SourceTag } from "@/components/ui";
import { formatCompactINR, formatINR, formatQty } from "@/lib/format";
import {
  ASSET_CLASS_COLOR,
  ASSET_CLASS_LABEL,
  FEATURED,
  LISTED_COUNT,
  getInstrument,
  searchInstruments,
  tickerOf,
  type AssetClass,
  type Instrument,
} from "@/lib/instruments";
import { statusFor } from "@/lib/market-hours";
import { XP } from "@/lib/game/levels";
import { todayIST } from "@/lib/game/quests";
import { CAVEATS, quoteOfTheDay, rule, ruleOfTheDay, ruleText } from "@/lib/learn";
import { brokenLock, buyLimits, buyWarnings, lockHeadroom, type LockId } from "@/lib/locks";
import { checkTrade, exposureOf, tradeCosts, type Side } from "@/lib/portfolio";

type Tab = AssetClass | "ALL" | "HELD";

export default function TradePage() {
  return (
    <Suspense fallback={<TradeSkeleton />}>
      <TradeInner />
    </Suspense>
  );
}

function TradeInner() {
  const { board, ready, watch } = useApp();
  const me = useMe();
  const params = useSearchParams();
  const [tab, setTab] = useState<Tab>("ALL");
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<string | null>(params.get("symbol"));
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT") {
        e.preventDefault();
        searchRef.current?.focus();
      }
      if (e.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const held = useMemo(() => new Map(me?.positions.map((p) => [p.symbol, p]) ?? []), [me]);

  const term = q.trim();
  const list = useMemo(() => {
    const inTab = (i: Instrument) => tab === "ALL" || (tab === "HELD" ? held.has(i.symbol) : i.assetClass === tab);
    // Searching covers every listed share; otherwise show the featured board (and holdings).
    if (term) return searchInstruments(term, inTab);
    if (tab === "HELD") return [...held.keys()].map((s) => getInstrument(s)).filter((i): i is Instrument => !!i);
    return FEATURED.filter(inTab);
  }, [tab, term, held]);

  // Keep live prices for what's on screen (search results reach well beyond the featured board).
  useEffect(() => {
    watch([...list.slice(0, 40).map((i) => i.symbol), ...(selected ? [selected] : [])]);
  }, [list, selected, watch]);
  useEffect(() => () => watch([]), [watch]);

  const searchHint = (tab === "ALL" || tab === "EQUITY") && !term;

  if (!ready || !me) return <TradeSkeleton />;
  const inst = selected ? getInstrument(selected) ?? null : null;

  return (
    <>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="kicker text-crimson">Markets</p>
          <h1 className="mt-1 font-serif text-3xl sm:text-4xl">Trade</h1>
        </div>
        <MarketPills markets={board?.markets} />
      </div>
      <ul aria-label="Before you trade" className="-mt-2 mb-4 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
        {CAVEATS.map((c) => (
          <li key={c} className="flex items-center gap-1.5">
            <span className="h-1 w-1 rounded-full bg-muted/60" />
            {c}
          </li>
        ))}
      </ul>

      <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
        <Card className="p-0">
          <div className="sticky top-16 z-10 space-y-3 rounded-t-3xl border-b border-line-soft bg-surface/95 p-4 backdrop-blur">
            <label className="relative block">
              <IconSearch width={18} height={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
              <input
                ref={searchRef}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={`Search ${(LISTED_COUNT.NSE + LISTED_COUNT.BSE).toLocaleString("en-IN")} NSE & BSE shares, funds, gold…`}
                className="field !pl-10"
              />
              <kbd className="absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-md border border-line px-1.5 text-[10px] text-muted sm:block">/</kbd>
            </label>
            <Segmented<Tab>
              value={tab}
              onChange={setTab}
              options={[
                { value: "ALL", label: "All" },
                { value: "HELD", label: `Holdings · ${held.size}` },
                ...(["EQUITY", "ETF", "MUTUAL_FUND", "BULLION", "COMMODITY"] as AssetClass[]).map((c) => ({ value: c, label: ASSET_CLASS_LABEL[c] })),
              ]}
            />
          </div>
          {searchHint ? (
            <p className="border-b border-line-soft bg-paper px-4 py-2.5 text-xs text-muted">
              Featured picks below. Search by name or ticker to trade any of the{" "}
              <b className="text-ink-2">{LISTED_COUNT.NSE.toLocaleString("en-IN")} NSE</b> and{" "}
              <b className="text-ink-2">{LISTED_COUNT.BSE.toLocaleString("en-IN")} BSE</b> listed shares.
            </p>
          ) : null}
          {list.length === 0 ? (
            <div className="p-10 text-center text-sm text-muted">
              {term ? `Nothing matches “${term}”. Try the company name or its NSE / BSE ticker.` : tab === "HELD" ? "You don’t hold anything yet." : "Nothing here yet."}
            </div>
          ) : (
            <ul className="divide-y divide-line-soft">
              {list.map((i) => (
                <InstrumentRow key={i.symbol} inst={i} selected={selected === i.symbol} heldQty={held.get(i.symbol)?.qty} onSelect={() => setSelected(i.symbol)} />
              ))}
            </ul>
          )}
        </Card>

        {/* Desktop ticket */}
        <div className="no-scrollbar hidden lg:sticky lg:top-20 lg:block lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-y-auto lg:rounded-3xl">
          {inst ? (
            <Ticket key={inst.symbol} inst={inst} onClose={() => setSelected(null)} />
          ) : (
            <Card className="text-center">
              <div className="mx-auto mb-3 grid h-14 w-14 animate-float place-items-center rounded-2xl bg-paper-2 text-2xl">⇅</div>
              <div className="font-serif text-lg">Pick something to trade</div>
              <p className="mt-1 text-sm text-muted">
                Cash available <b className="num text-ink">{formatINR(me.summary.cash, { whole: true })}</b>
              </p>
              <QuoteOfTheDay />
            </Card>
          )}
        </div>
      </div>

      {/* Mobile sheet */}
      <AnimatePresence>
        {inst ? (
          <motion.div className="fixed inset-0 z-50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <button aria-label="Close" className="absolute inset-0 bg-night/60 backdrop-blur-[2px]" onClick={() => setSelected(null)} />
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 38 }}
              drag="y"
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0, bottom: 0.6 }}
              onDragEnd={(_, info) => info.offset.y > 120 && setSelected(null)}
              className="absolute inset-x-0 bottom-0 max-h-[92dvh] overflow-y-auto rounded-t-[28px] bg-surface pb-[env(safe-area-inset-bottom)]"
            >
              <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-paper-3" />
              <Ticket key={inst.symbol} inst={inst} onClose={() => setSelected(null)} sheet />
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}

function InstrumentRow({ inst, selected, heldQty, onSelect }: { inst: Instrument; selected: boolean; heldQty?: number; onSelect: () => void }) {
  const { quotes } = useApp();
  const q = quotes.get(inst.symbol);
  return (
    <li>
      <button onClick={onSelect} className={`flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-paper ${selected ? "bg-paper-2" : ""}`}>
        <span className="h-10 w-1.5 shrink-0 rounded-full" style={{ background: ASSET_CLASS_COLOR[inst.assetClass] }} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate font-medium">{inst.name}</span>
            {heldQty ? <span className="rounded-md bg-ink px-1.5 py-px text-[9px] font-bold uppercase tracking-wider text-paper">Held</span> : null}
          </div>
          <div className="flex items-center gap-1.5 text-xs text-muted">
            {inst.exchange} · {tickerOf(inst)}
            {inst.lotSize > 1 && inst.assetClass === "EQUITY" ? <span>· lot {inst.lotSize.toLocaleString("en-IN")}</span> : null}{" "}
            <SourceTag source={q?.source} stale={q?.stale} />
          </div>
        </div>
        {q ? (
          <div className="text-right">
            <AnimatedNumber value={q.price} format={(n) => formatINR(n)} className="block font-semibold" />
            <div className="text-xs">
              <Delta pct={q.changePct} /> <span className="text-muted">/{inst.unit}</span>
            </div>
          </div>
        ) : (
          <Skeleton className="h-9 w-24" />
        )}
      </button>
    </li>
  );
}

function Ticket({ inst, onClose, sheet }: { inst: Instrument; onClose: () => void; sheet?: boolean }) {
  const { quotes, state, trade, busy } = useApp();
  const me = useMe()!;
  const snack = useSnackbar();
  const router = useRouter();
  const q = quotes.get(inst.symbol);
  const position = me.positions.find((p) => p.symbol === inst.symbol);
  const heldQty = position?.qty ?? 0;
  const [side, setSide] = useState<Side>("BUY");
  const [qtyText, setQtyText] = useState(String(inst.lotSize));
  const [review, setReview] = useState(false);
  const qty = Number(qtyText) || 0;
  const cfg = state!.config;

  const costs = q ? tradeCosts(cfg, inst, side, q.price, qty) : null;
  const value = costs ? costs.fillPrice * qty : 0;
  const total = costs ? (side === "BUY" ? value + costs.fees : value - costs.fees) : 0;
  const precheck = q ? checkTrade(cfg, me.student, me.txns, { symbol: inst.symbol, side, qty }, quotes) : null;
  const status = statusFor(inst);

  // Portfolio locks and soft warnings (buys only). The same rules run again on the server at Confirm.
  const ex = useMemo(() => exposureOf(me.student, me.txns, quotes), [me.student, me.txns, quotes]);
  const chargesBrokerage = cfg.costsEnabled && inst.assetClass !== "MUTUAL_FUND";
  const worstFees = chargesBrokerage ? cfg.brokerageCap : 0;
  const room = lockHeadroom(buyLimits(cfg, ex, inst, worstFees));
  const broken = side === "BUY" && costs && precheck && !precheck.ok && precheck.lock ? brokenLock(buyLimits(cfg, ex, inst, costs.fees), value) : undefined;
  const todaysTrades = me.txns.filter((t) => todayIST(new Date(t.at)) === todayIST()).length;
  const warnings =
    side === "BUY" && costs && qty > 0 && !broken ? buyWarnings(cfg, ex, inst, value, costs.fees, todaysTrades, XP.tradesPerDayWithXp) : [];
  const daily = ruleOfTheDay(todayIST());

  const roundQty = (raw: number) =>
    inst.fractional ? Math.floor(raw * 1000) / 1000 : Math.max(0, Math.floor(raw / inst.lotSize) * inst.lotSize);
  const unitFill = q ? tradeCosts(cfg, inst, "BUY", q.price, 1).fillPrice : 0;
  const quickBuy = (amount: number) => q && setQtyText(String(roundQty(Math.max(0, amount) / unitFill)));
  // Max fills to the smallest of: cash, and every lock's headroom (single holding, asset class, month-1 cap).
  const maxBuy = me.summary.cash - worstFees;
  const maxLimitedBy: LockId | null = room.lock && room.headroom < maxBuy ? room.lock.id : null;
  const step = (dir: 1 | -1) => setQtyText(String(Math.max(0, roundQty(qty + dir * (inst.fractional ? 1 : inst.lotSize)))));

  async function submit() {
    const r = await trade({ symbol: inst.symbol, side, qty });
    if (!r.ok) {
      snack.show({ kind: "error", title: "Order rejected", body: r.error });
      setReview(false);
      return;
    }
    snack.show({
      kind: "success",
      icon: side === "BUY" ? "▲" : "▼",
      title: `${side === "BUY" ? "Bought" : "Sold"} ${formatQty(qty)} ${inst.unit}${qty === 1 ? "" : "s"} of ${inst.name}`,
      body: r.txn ? `Filled at ${formatINR(r.txn.price)} · ${formatINR(Math.abs(r.txn.cashFlow), { whole: true })} ${side === "BUY" ? "debited" : "credited"}` : undefined,
      action: { label: "Portfolio", onClick: () => router.push("/") },
    });
    setReview(false);
    onClose();
  }

  return (
    <div className={sheet ? "p-5" : ""}>
      <Card className={sheet ? "border-0 p-0 shadow-none" : ""}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs text-muted">
              <span className="h-2 w-2 rounded-full" style={{ background: ASSET_CLASS_COLOR[inst.assetClass] }} />
              {ASSET_CLASS_LABEL[inst.assetClass]} · {inst.exchange}
              {inst.assetClass === "EQUITY" ? ` · ${tickerOf(inst)}` : ""}
            </div>
            <div className="mt-0.5 truncate font-serif text-xl">{inst.name}</div>
          </div>
          <button onClick={onClose} aria-label="Close ticket" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-paper-2 text-lg text-muted hover:text-ink">
            ×
          </button>
        </div>

        {q ? (
          <div className="mt-3 flex items-end gap-3">
            <AnimatedNumber value={q.price} format={(n) => formatINR(n)} className="font-serif text-3xl leading-none" />
            <span className="pb-0.5 text-sm text-muted">/ {inst.unit}</span>
            <Delta pct={q.changePct} className="ml-auto pb-0.5 text-sm" />
          </div>
        ) : (
          <Skeleton className="mt-3 h-9 w-40" />
        )}

        <PriceHistory inst={inst} quote={q} />

        <div className={`mt-3 rounded-xl px-3 py-2 text-xs font-medium ${status.open ? "bg-gain-soft text-gain" : "bg-paper-2 text-muted"}`}>
          {status.market} · {status.label}
        </div>

        <div className="mt-4 grid grid-cols-2 rounded-2xl bg-paper-2 p-1">
          {(["BUY", "SELL"] as const).map((s) => (
            <button
              key={s}
              onClick={() => {
                setSide(s);
                setReview(false);
                if (s === "SELL" && heldQty) setQtyText(String(heldQty));
              }}
              className={`relative rounded-xl py-2.5 text-sm font-bold transition ${side === s ? "text-white" : "text-muted"}`}
            >
              {side === s ? <motion.span layoutId={`side-${sheet ? "s" : "d"}`} className={`absolute inset-0 rounded-xl ${s === "BUY" ? "bg-gain" : "bg-loss"}`} /> : null}
              <span className="relative">{s === "BUY" ? "Buy" : "Sell"}</span>
            </button>
          ))}
        </div>

        <div className="mt-4">
          <div className="mb-1.5 flex justify-between text-sm">
            <span className="font-medium">Quantity</span>
            <span className="text-muted">
              {inst.fractional ? `${inst.unit}s, decimals ok` : inst.lotSize > 1 ? `lots of ${inst.lotSize} ${inst.unit}s` : `${inst.unit}s`}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => step(-1)} className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-line text-xl font-medium hover:bg-paper-2" aria-label="Decrease">
              −
            </button>
            <input
              value={qtyText}
              onChange={(e) => {
                setQtyText(e.target.value.replace(/[^\d.]/g, ""));
                setReview(false);
              }}
              inputMode="decimal"
              aria-label="Quantity"
              className="field num h-12 text-center text-lg font-semibold"
            />
            <button onClick={() => step(1)} className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-line text-xl font-medium hover:bg-paper-2" aria-label="Increase">
              +
            </button>
          </div>
          <div className="no-scrollbar mt-2.5 flex gap-1.5 overflow-x-auto">
            {side === "BUY"
              ? [
                  ["₹1L", 1_00_000],
                  ["₹5L", 5_00_000],
                  ["₹10L", 10_00_000],
                  ["₹25L", 25_00_000],
                  ["Max", Math.min(maxBuy, room.headroom)],
                ].map(([l, v]) => (
                  <button key={l} onClick={() => quickBuy(v as number)} className="shrink-0 rounded-lg border border-line px-2.5 py-1 text-xs font-semibold text-ink-2 hover:border-ink/40">
                    {l}
                  </button>
                ))
              : heldQty
                ? [
                    ["25%", 0.25],
                    ["50%", 0.5],
                    ["All", 1],
                  ].map(([l, f]) => (
                    <button key={l} onClick={() => setQtyText(String(f === 1 ? heldQty : roundQty(heldQty * (f as number))))} className="shrink-0 rounded-lg border border-line px-2.5 py-1 text-xs font-semibold text-ink-2 hover:border-ink/40">
                      {l}
                    </button>
                  ))
                : <span className="text-xs text-muted">You don’t hold any {tickerOf(inst)} yet.</span>}
          </div>
        </div>

        <dl className="mt-4 space-y-2 rounded-2xl bg-paper p-3.5 text-sm">
          <Row k="Est. fill price" v={costs ? formatINR(costs.fillPrice) : "–"} />
          <Row k="Order value" v={formatINR(value)} />
          <Row k={inst.assetClass === "MUTUAL_FUND" ? "Charges (direct plan)" : "Brokerage"} v={formatINR(costs?.fees ?? 0)} />
          <div className="border-t border-line-soft pt-2">
            <Row k={side === "BUY" ? "Total debit" : "Net credit"} v={<b className="text-base">{formatINR(total)}</b>} />
          </div>
          <Row k="Cash after" v={formatCompactINR(me.summary.cash + (side === "BUY" ? -total : total))} muted />
          <Row k="You hold" v={`${formatQty(heldQty)} ${inst.unit}s`} muted />
          {side === "BUY" && room.lock ? (
            <Row k="Room under your limits" v={formatINR(Math.max(0, Math.min(room.headroom, maxBuy)), { whole: true })} muted />
          ) : null}
        </dl>
        {side === "BUY" && maxLimitedBy ? (
          <p className="mt-2 text-[11px] text-muted">Max stops at {LOCK_NAME[maxLimitedBy]}.</p>
        ) : null}

        {broken && qty > 0 ? (
          <div role="alert" className="mt-3 rounded-xl bg-loss-soft px-3 py-2.5 text-sm text-loss">
            <div className="font-semibold">Locked: {LOCK_NAME[broken.id]}</div>
            <p className="mt-0.5">{broken.message}</p>
            <p className="mt-1.5 text-xs text-loss/80">
              Rule {broken.rule}: {ruleText(rule(broken.rule))}
            </p>
          </div>
        ) : precheck && !precheck.ok && qty > 0 ? (
          <p className="mt-3 rounded-xl bg-loss-soft px-3 py-2 text-sm text-loss">{precheck.error}</p>
        ) : null}
        {warnings.length ? (
          <ul className="mt-3 space-y-1.5">
            {warnings.map((w) => (
              <li key={w.id} className="rounded-xl bg-warn-soft px-3 py-2 text-xs leading-relaxed text-warn">
                {w.message} <span className="opacity-75">Rule {w.rule}: {rule(w.rule).title}</span>
              </li>
            ))}
          </ul>
        ) : null}

        <AnimatePresence mode="wait" initial={false}>
          {!review ? (
            <motion.div key="a" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <Button
                variant={side === "BUY" ? "gain" : "loss"}
                size="lg"
                className="mt-4 w-full"
                disabled={!precheck?.ok || qty <= 0}
                onClick={() => setReview(true)}
              >
                Review {side === "BUY" ? "buy" : "sell"}
              </Button>
            </motion.div>
          ) : (
            <motion.div key="b" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-4 grid grid-cols-[auto_1fr] gap-2">
              <Button variant="outline" size="lg" onClick={() => setReview(false)}>
                Back
              </Button>
              <Button variant={side === "BUY" ? "gain" : "loss"} size="lg" disabled={busy > 0 || !precheck?.ok} onClick={submit}>
                {busy > 0 ? "Placing…" : `Confirm · ${formatCompactINR(total)}`}
              </Button>
            </motion.div>
          )}
        </AnimatePresence>
        <p className="mt-3 text-[11px] leading-relaxed text-muted">
          {inst.assetClass === "MUTUAL_FUND"
            ? "Direct plan: fills at the latest published NAV with no brokerage."
            : `Fills at a fresh live price${cfg.costsEnabled ? ` ± ${cfg.slippageBps} bps slippage, brokerage ${cfg.brokerageBps} bps (max ₹${cfg.brokerageCap})` : ""}.`}
          {!cfg.allowShort ? " No short selling." : ""} +{XP.trade} XP per trade ({XP.tradesPerDayWithXp} a day).
        </p>
        <p className="mt-2 border-t border-line-soft pt-2 text-[11px] leading-relaxed text-ink-2">
          <span className="font-semibold text-crimson">Rule of the day · {daily.n}.</span> {ruleText(daily)}
        </p>
      </Card>
    </div>
  );
}

const LOCK_NAME: Record<LockId, string> = {
  instrument: "the single-holding limit",
  EQUITY: "the equity limit",
  COMMODITY: "the commodities limit",
  PRECIOUS: "the gold and silver limit",
  deploy: "the month-1 cash reserve",
};

function QuoteOfTheDay() {
  const quote = quoteOfTheDay(todayIST());
  return (
    <figure className="mx-auto mt-5 max-w-xs border-t border-line-soft pt-4 text-left">
      <blockquote className="font-serif text-[15px] leading-snug text-ink-2">“{quote.text}”</blockquote>
      <figcaption className="mt-1.5 text-xs text-muted">— {quote.by}</figcaption>
    </figure>
  );
}

function Row({ k, v, muted }: { k: string; v: React.ReactNode; muted?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${muted ? "text-xs text-muted" : ""}`}>
      <dt className={muted ? "" : "text-muted"}>{k}</dt>
      <dd className="num">{v}</dd>
    </div>
  );
}

function TradeSkeleton() {
  return (
    <div>
      <Skeleton className="mb-5 h-12 w-48" />
      <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
        <div className="space-y-2">
          <Skeleton className="h-28 rounded-3xl" />
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-16 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="hidden h-96 rounded-3xl lg:block" />
      </div>
    </div>
  );
}
