#!/usr/bin/env node
/**
 * Rebuilds src/lib/universe.json: every share listed on NSE (main board and
 * Emerge SME) and BSE (all equity groups, including SME), from the
 * exchanges' own public files:
 *
 *   NSE  EQUITY_L.csv + SME_EQUITY_L.csv   (names, series)
 *   NSE  + BSE daily bhavcopies, last few trading days (lot sizes, closes,
 *        and on BSE the list of equity scrips itself)
 *
 * Then every symbol is checked against the free Yahoo Finance feed the app
 * prices from; anything it can't price, or has stopped updating (last price
 * over 7 days old), is left out: the app would never let it be traded.
 *
 *   node scripts/update-universe.mjs            # full run (~2 minutes)
 *   node scripts/update-universe.mjs --no-check # skip the Yahoo check
 *
 * Re-run every few weeks to pick up new listings, then commit the JSON.
 */
import { writeFileSync } from "node:fs";
import { inflateRawSync } from "node:zlib";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const OUT = new URL("../src/lib/universe.json", import.meta.url);
const CHECK = !process.argv.includes("--no-check");
const BHAV_DAYS = 5;
/** Same rule as the app (src/lib/prices/yahoo.ts): older prices are not live. */
const MAX_AGE_MS = 7 * 24 * 3600_000;

/** BSE equity groups (F = debt/ETFs, G = gold bonds, E = ETFs, IF = InvITs, R = rights: left out). */
const BSE_EQUITY_GROUPS = new Set(["A", "B", "T", "X", "XT", "M", "MT", "MS", "TS", "Z", "P"]);
const NSE_SERIES = new Set(["EQ", "BE", "BZ", "SM", "ST", "SZ"]);

async function get(url, referer) {
  const res = await fetch(url, { headers: { "user-agent": UA, accept: "*/*", ...(referer ? { referer } : {}) }, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

/** Minimal CSV parser (quoted fields, commas inside quotes). */
function parseCsv(text) {
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  const head = rows.shift().map((h) => h.trim().replace(/^\uFEFF/, ""));
  return rows.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? "").trim()])));
}

/** First file of a zip archive. */
function unzipFirst(buf) {
  let eocd = buf.length - 22;
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  if (eocd < 0) throw new Error("not a zip");
  const cd = buf.readUInt32LE(eocd + 16);
  const method = buf.readUInt16LE(cd + 10);
  const size = buf.readUInt32LE(cd + 20);
  const local = buf.readUInt32LE(cd + 42);
  const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
  const data = buf.subarray(start, start + size);
  return method === 0 ? data : inflateRawSync(data);
}

const ymd = (d) => d.toISOString().slice(0, 10).replaceAll("-", "");

/** Last few trading days' bhavcopies for one exchange, oldest first. */
async function bhavcopies(exchange) {
  const out = [];
  for (let back = 0; back < 15 && out.length < BHAV_DAYS; back++) {
    const d = new Date(Date.now() + 5.5 * 3600_000 - back * 86400_000);
    if (d.getUTCDay() === 0 || d.getUTCDay() === 6) continue;
    const day = ymd(d);
    try {
      const rows =
        exchange === "NSE"
          ? parseCsv(unzipFirst(await get(`https://nsearchives.nseindia.com/content/cm/BhavCopy_NSE_CM_0_0_0_${day}_F_0000.csv.zip`)).toString("utf8"))
          : parseCsv((await get(`https://www.bseindia.com/download/BhavCopy/Equity/BhavCopy_BSE_CM_0_0_0_${day}_F_0000.CSV`, "https://www.bseindia.com/")).toString("utf8"));
      // A file published mid-session can be partial: only full days count.
      if (rows.length < 1000) continue;
      out.unshift(rows);
      console.log(`${exchange} bhavcopy ${day}: ${rows.length} rows`);
    } catch {
      /* holiday or not published yet */
    }
  }
  if (!out.length) throw new Error(`No ${exchange} bhavcopy found`);
  return out;
}

const SMALL = new Set(["AND", "OF", "THE", "FOR", "IN", "ON"]);

/** "AMBALAL SARABHAI ENTERPRISES L" -> "Ambalal Sarabhai Enterprises" */
function cleanName(raw) {
  let n = raw.replace(/\s+/g, " ").trim();
  if (n === n.toUpperCase()) {
    n = n
      .split(" ")
      .map((w, i) => {
        if ((/^[A-Z]{1,3}$/.test(w) && !SMALL.has(w)) || /\d/.test(w)) return w; // acronyms and codes: ABB, SRG, 3B
        if (SMALL.has(w) && i > 0) return w.toLowerCase();
        return w.toLowerCase().replace(/(^|[-(&./])([a-z])/g, (_, p, c) => p + c.toUpperCase());
      })
      .join(" ");
  }
  // Drop the legal suffix, including BSE's 30-character truncations ("Ltd.", "L", "Limi").
  return (
    n
      .replace(/[\s.,]+(limited|limite|limit|limi|lim|li|ltd\.?|ltd|lt|l)\.?$/i, "")
      .replace(/\s*\([^)]*$/, "") // a bracket the 30-character cut left open
      .replace(/[\s.,-]+$/, "") || raw.trim()
  );
}

const num = (s) => {
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

async function main() {
  // ---------------------------------------------------------------- NSE
  const nseMain = parseCsv((await get("https://nsearchives.nseindia.com/content/equities/EQUITY_L.csv")).toString("utf8"));
  const nseSme = parseCsv((await get("https://nsearchives.nseindia.com/emerge/corporates/content/SME_EQUITY_L.csv")).toString("utf8"));
  const nseBhav = new Map();
  for (const day of await bhavcopies("NSE")) for (const r of day) if (NSE_SERIES.has(r.SctySrs)) nseBhav.set(r.TckrSymb, r);

  const nse = new Map(); // symbol -> { name, isin, lot, ref }
  for (const r of [...nseMain, ...nseSme]) {
    const symbol = r.SYMBOL;
    const series = r.SERIES ?? r[" SERIES"];
    if (!symbol || symbol.endsWith("-RE") || !NSE_SERIES.has(series)) continue;
    const b = nseBhav.get(symbol);
    nse.set(symbol, {
      name: cleanName(r["NAME OF COMPANY"] ?? r.NAME_OF_COMPANY),
      isin: r["ISIN NUMBER"] ?? r.ISIN_NUMBER,
      lot: Math.max(1, num(b?.NewBrdLotQty) || num(r["MARKET LOT"]) || 1),
      ref: num(b?.ClsPric),
    });
  }
  const nseByIsin = new Map([...nse].map(([s, v]) => [v.isin, s]));
  console.log(`NSE: ${nse.size} shares`);

  // ---------------------------------------------------------------- BSE
  const bse = new Map();
  for (const day of await bhavcopies("BSE")) {
    for (const r of day) {
      if (r.FinInstrmTp !== "STK" || !BSE_EQUITY_GROUPS.has(r.SctySrs) || !r.ISIN.startsWith("INE") || r.TckrSymb.endsWith("-RE")) continue;
      const twin = nseByIsin.get(r.ISIN);
      bse.set(r.TckrSymb, {
        name: twin ? nse.get(twin).name : cleanName(r.FinInstrmNm),
        twin,
        lot: Math.max(1, num(r.NewBrdLotQty) || 1),
        ref: num(r.ClsPric),
      });
    }
  }
  console.log(`BSE: ${bse.size} shares (${[...bse.values()].filter((v) => v.twin).length} also on NSE)`);

  // ------------------------------------------------- Yahoo price check
  if (CHECK) {
    for (const [map, suffix, label] of [
      [nse, ".NS", "NSE"],
      [bse, ".BO", "BSE"],
    ]) {
      const symbols = [...map.keys()];
      const priced = new Map();
      const chunks = [];
      for (let i = 0; i < symbols.length; i += 20) chunks.push(symbols.slice(i, i + 20));
      let next = 0;
      await Promise.all(
        Array.from({ length: 4 }, async () => {
          while (next < chunks.length) {
            const chunk = chunks[next++];
            for (let attempt = 0; attempt < 3; attempt++) {
              try {
                const url = `https://query1.finance.yahoo.com/v7/finance/spark?symbols=${encodeURIComponent(chunk.map((s) => s + suffix).join(","))}&range=1d&interval=1d`;
                const body = JSON.parse((await get(url)).toString("utf8"));
                for (const r of body.spark?.result ?? []) {
                  const m = r.response?.[0]?.meta;
                  const fresh = Date.now() - (m?.regularMarketTime ?? 0) * 1000 < MAX_AGE_MS;
                  if (m?.regularMarketPrice > 0 && fresh) priced.set(r.symbol.slice(0, -suffix.length), m.regularMarketPrice);
                }
                break;
              } catch {
                await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
              }
            }
          }
        }),
      );
      const dropped = symbols.filter((s) => !priced.has(s));
      for (const s of dropped) map.delete(s);
      for (const [s, p] of priced) if (map.has(s) && !map.get(s).ref) map.get(s).ref = p;
      console.log(`${label}: ${priced.size} live on Yahoo, ${dropped.length} left out${dropped.length ? ` (e.g. ${dropped.slice(0, 6).join(", ")})` : ""}`);
    }
  }

  // ------------------------------------------------------------- write
  // Compact rows: [symbol, name, refPrice, lot?]. A BSE row whose name is
  // "@" (same ticker) or "@SYMBOL" borrows the name of its NSE twin.
  const round = (n) => Math.round(n * 100) / 100;
  const row = (s, v, name) => (v.lot > 1 ? [s, name, round(v.ref), v.lot] : [s, name, round(v.ref)]);
  const out = {
    asOf: new Date().toISOString().slice(0, 10),
    source: "NSE EQUITY_L + SME_EQUITY_L, NSE/BSE bhavcopies; priced on Yahoo Finance",
    nse: [...nse].sort(([a], [b]) => a.localeCompare(b)).map(([s, v]) => row(s, v, v.name)),
    bse: [...bse]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([s, v]) => row(s, v, v.twin && nse.has(v.twin) ? (v.twin === s ? "@" : `@${v.twin}`) : v.name)),
  };
  writeFileSync(OUT, JSON.stringify(out).replace(/\],\[/g, "],\n["));
  console.log(`Wrote ${out.nse.length} NSE + ${out.bse.length} BSE shares to src/lib/universe.json`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
