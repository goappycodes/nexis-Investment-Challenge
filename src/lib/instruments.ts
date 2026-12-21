import universe from "./universe.json";

export type AssetClass = "EQUITY" | "MUTUAL_FUND" | "BULLION" | "COMMODITY" | "ETF";

export const ASSET_CLASS_LABEL: Record<AssetClass, string> = {
  EQUITY: "Equities",
  MUTUAL_FUND: "Mutual funds",
  BULLION: "Gold & silver",
  COMMODITY: "Commodities",
  ETF: "ETFs & index",
};

/** Validated categorical slots 1-5 (CVD-safe in this fixed order; always shown with labels). */
export const ASSET_CLASS_COLOR: Record<AssetClass, string> = {
  EQUITY: "#257de0",
  MUTUAL_FUND: "#f47230",
  ETF: "#00b894",
  BULLION: "#f2a600",
  COMMODITY: "#ee7fac",
};

export type Instrument = {
  symbol: string;
  name: string;
  assetClass: AssetClass;
  exchange: "NSE" | "BSE" | "MCX" | "AMFI";
  /** Exchange ticker shown to students, when it differs from the internal key (e.g. BSE:ABB -> ABB). */
  ticker?: string;
  /** Lock bucket when it isn't implied by the asset class (Gold BeES counts as precious metal). */
  bucket?: "PRECIOUS";
  /** Price unit shown next to the price. */
  unit: string;
  /** Orders must be a multiple of this. */
  lotSize: number;
  /** Fractional quantities allowed (MF units, grams of bullion). */
  fractional: boolean;
  /** AMFI scheme code, for mutual funds. */
  amfiCode?: string;
  /** Reference price used only by the mock provider. Not a real quote. */
  mockBase: number;
};

/**
 * Featured instruments: shown on the Trade screen before anyone searches,
 * and used for the demo class. Every other NSE / BSE share comes from
 * universe.json below. Mutual fund scheme codes are real AMFI codes.
 */
export const FEATURED: Instrument[] = [
  // NSE equities
  { symbol: "RELIANCE", name: "Reliance Industries", assetClass: "EQUITY", exchange: "NSE", unit: "share", lotSize: 1, fractional: false, mockBase: 1540 },
  { symbol: "TCS", name: "Tata Consultancy Services", assetClass: "EQUITY", exchange: "NSE", unit: "share", lotSize: 1, fractional: false, mockBase: 3250 },
  { symbol: "HDFCBANK", name: "HDFC Bank", assetClass: "EQUITY", exchange: "NSE", unit: "share", lotSize: 1, fractional: false, mockBase: 1010 },
  { symbol: "INFY", name: "Infosys", assetClass: "EQUITY", exchange: "NSE", unit: "share", lotSize: 1, fractional: false, mockBase: 1620 },
  { symbol: "ICICIBANK", name: "ICICI Bank", assetClass: "EQUITY", exchange: "NSE", unit: "share", lotSize: 1, fractional: false, mockBase: 1390 },
  { symbol: "SBIN", name: "State Bank of India", assetClass: "EQUITY", exchange: "NSE", unit: "share", lotSize: 1, fractional: false, mockBase: 960 },
  { symbol: "BHARTIARTL", name: "Bharti Airtel", assetClass: "EQUITY", exchange: "NSE", unit: "share", lotSize: 1, fractional: false, mockBase: 2080 },
  { symbol: "ITC", name: "ITC", assetClass: "EQUITY", exchange: "NSE", unit: "share", lotSize: 1, fractional: false, mockBase: 415 },
  { symbol: "LT", name: "Larsen & Toubro", assetClass: "EQUITY", exchange: "NSE", unit: "share", lotSize: 1, fractional: false, mockBase: 3950 },
  { symbol: "MARUTI", name: "Maruti Suzuki", assetClass: "EQUITY", exchange: "NSE", unit: "share", lotSize: 1, fractional: false, mockBase: 15800 },

  // BSE equities (Sensex constituents, priced from BSE)
  { symbol: "HINDUNILVR", name: "Hindustan Unilever", assetClass: "EQUITY", exchange: "BSE", unit: "share", lotSize: 1, fractional: false, mockBase: 2180 },
  { symbol: "KOTAKBANK", name: "Kotak Mahindra Bank", assetClass: "EQUITY", exchange: "BSE", unit: "share", lotSize: 1, fractional: false, mockBase: 520 },
  { symbol: "BAJFINANCE", name: "Bajaj Finance", assetClass: "EQUITY", exchange: "BSE", unit: "share", lotSize: 1, fractional: false, mockBase: 1090 },
  { symbol: "ASIANPAINT", name: "Asian Paints", assetClass: "EQUITY", exchange: "BSE", unit: "share", lotSize: 1, fractional: false, mockBase: 2540 },
  { symbol: "TITAN", name: "Titan Company", assetClass: "EQUITY", exchange: "BSE", unit: "share", lotSize: 1, fractional: false, mockBase: 4660 },
  { symbol: "SUNPHARMA", name: "Sun Pharmaceutical", assetClass: "EQUITY", exchange: "BSE", unit: "share", lotSize: 1, fractional: false, mockBase: 2170 },
  { symbol: "HCLTECH", name: "HCL Technologies", assetClass: "EQUITY", exchange: "BSE", unit: "share", lotSize: 1, fractional: false, mockBase: 1450 },
  { symbol: "NTPC", name: "NTPC", assetClass: "EQUITY", exchange: "BSE", unit: "share", lotSize: 1, fractional: false, mockBase: 320 },
  { symbol: "ULTRACEMCO", name: "UltraTech Cement", assetClass: "EQUITY", exchange: "BSE", unit: "share", lotSize: 1, fractional: false, mockBase: 12100 },
  { symbol: "TATASTEEL", name: "Tata Steel", assetClass: "EQUITY", exchange: "BSE", unit: "share", lotSize: 1, fractional: false, mockBase: 163 },

  // ETFs / index
  { symbol: "NIFTYBEES", name: "Nippon India ETF Nifty 50 BeES", assetClass: "ETF", exchange: "NSE", unit: "unit", lotSize: 1, fractional: false, mockBase: 290 },
  { symbol: "BANKBEES", name: "Nippon India ETF Nifty Bank BeES", assetClass: "ETF", exchange: "NSE", unit: "unit", lotSize: 1, fractional: false, mockBase: 600 },
  { symbol: "GOLDBEES", name: "Nippon India ETF Gold BeES", assetClass: "ETF", bucket: "PRECIOUS", exchange: "NSE", unit: "unit", lotSize: 1, fractional: false, mockBase: 105 },

  // Mutual funds (real AMFI scheme codes, direct-growth plans)
  { symbol: "MF-122639", name: "Parag Parikh Flexi Cap Fund", assetClass: "MUTUAL_FUND", exchange: "AMFI", unit: "unit", lotSize: 1, fractional: true, amfiCode: "122639", mockBase: 90 },
  { symbol: "MF-118989", name: "HDFC Mid Cap Fund", assetClass: "MUTUAL_FUND", exchange: "AMFI", unit: "unit", lotSize: 1, fractional: true, amfiCode: "118989", mockBase: 210 },
  { symbol: "MF-120716", name: "UTI Nifty 50 Index Fund", assetClass: "MUTUAL_FUND", exchange: "AMFI", unit: "unit", lotSize: 1, fractional: true, amfiCode: "120716", mockBase: 170 },
  { symbol: "MF-118825", name: "Mirae Asset Large Cap Fund", assetClass: "MUTUAL_FUND", exchange: "AMFI", unit: "unit", lotSize: 1, fractional: true, amfiCode: "118825", mockBase: 125 },
  { symbol: "MF-125497", name: "SBI Small Cap Fund", assetClass: "MUTUAL_FUND", exchange: "AMFI", unit: "unit", lotSize: 1, fractional: true, amfiCode: "125497", mockBase: 190 },
  { symbol: "MF-120503", name: "Axis ELSS Tax Saver Fund", assetClass: "MUTUAL_FUND", exchange: "AMFI", unit: "unit", lotSize: 1, fractional: true, amfiCode: "120503", mockBase: 105 },

  // Bullion (priced off MCX, quoted per gram / per kg)
  { symbol: "GOLD", name: "Gold (999)", assetClass: "BULLION", exchange: "MCX", unit: "gram", lotSize: 1, fractional: true, mockBase: 12900 },
  { symbol: "SILVER", name: "Silver (999)", assetClass: "BULLION", exchange: "MCX", unit: "kg", lotSize: 1, fractional: true, mockBase: 175000 },

  // MCX commodities (full-value, no leverage in this challenge)
  { symbol: "CRUDEOIL", name: "Crude Oil", assetClass: "COMMODITY", exchange: "MCX", unit: "barrel", lotSize: 10, fractional: false, mockBase: 5400 },
  { symbol: "NATURALGAS", name: "Natural Gas", assetClass: "COMMODITY", exchange: "MCX", unit: "mmBtu", lotSize: 250, fractional: false, mockBase: 320 },
  { symbol: "COPPER", name: "Copper", assetClass: "COMMODITY", exchange: "MCX", unit: "kg", lotSize: 250, fractional: false, mockBase: 1010 },
  { symbol: "ZINC", name: "Zinc", assetClass: "COMMODITY", exchange: "MCX", unit: "kg", lotSize: 1000, fractional: false, mockBase: 290 },
  { symbol: "ALUMINIUM", name: "Aluminium", assetClass: "COMMODITY", exchange: "MCX", unit: "kg", lotSize: 1000, fractional: false, mockBase: 255 },
];

// ---------------------------------------------------------------------------
// Every share listed on NSE (main board + SME) and BSE (all equity groups).
// Built by `node scripts/update-universe.mjs` from the exchanges' own files.

/**
 * Keys: an NSE share is its ticker (RELIANCE), a BSE share is BSE:ticker
 * (BSE:RELIANCE). The ten BSE stocks above went live under their bare ticker
 * before the full list existed and trades are stored under those keys, so
 * those ten keep them and only their NSE twins use NSE:ticker.
 */
const LEGACY_BSE = new Set(FEATURED.filter((i) => i.exchange === "BSE").map((i) => i.symbol));
export const nseKey = (ticker: string) => (LEGACY_BSE.has(ticker) ? `NSE:${ticker}` : ticker);
export const bseKey = (ticker: string) => (LEGACY_BSE.has(ticker) ? ticker : `BSE:${ticker}`);

type Row = [ticker: string, name: string, refPrice: number, lot?: number];
const LISTED = universe as unknown as { asOf: string; nse: Row[]; bse: Row[] };

/** Date the share list was last rebuilt. */
export const UNIVERSE_AS_OF = LISTED.asOf;

function share(exchange: "NSE" | "BSE", [ticker, name, ref, lot]: Row): Instrument {
  return {
    symbol: exchange === "NSE" ? nseKey(ticker) : bseKey(ticker),
    ticker,
    name,
    assetClass: "EQUITY",
    exchange,
    unit: "share",
    lotSize: lot && lot > 1 ? lot : 1,
    fractional: false,
    mockBase: ref > 0 ? ref : 100,
  };
}

const nseShares = LISTED.nse.map((r) => share("NSE", r));
const nseName = new Map(LISTED.nse.map(([t, n]) => [t, n]));
// A BSE row named "@" (same ticker) or "@TICKER" shares its NSE twin's name.
const bseShares = LISTED.bse.map(([t, n, ref, lot]) =>
  share("BSE", [t, n.startsWith("@") ? (nseName.get(n.slice(1) || t) ?? t) : n, ref, lot]),
);

const FEATURED_KEYS = new Set(FEATURED.map((i) => i.symbol));

/** Everything tradable: featured first, then every NSE and BSE share. */
export const INSTRUMENTS: Instrument[] = [...FEATURED, ...[...nseShares, ...bseShares].filter((i) => !FEATURED_KEYS.has(i.symbol))];

/** Shares listed on each exchange (featured ones included). */
export const LISTED_COUNT = { NSE: LISTED.nse.length, BSE: LISTED.bse.length };

const BY_SYMBOL = new Map(INSTRUMENTS.map((i) => [i.symbol, i]));

export function getInstrument(symbol: string) {
  return BY_SYMBOL.get(symbol);
}

/** The exchange ticker or code shown to students. */
export function tickerOf(inst: Instrument) {
  return inst.ticker ?? inst.symbol.replace("MF-", "AMFI ");
}

// ---------------------------------------------------------------- search
const HAY = INSTRUMENTS.map((i) => ({ inst: i, t: tickerOf(i).toLowerCase(), n: i.name.toLowerCase() }));

/**
 * Best matches first: exact ticker, ticker prefix, name prefix, word prefix
 * in the name, then anywhere. Featured instruments win ties.
 */
export function searchInstruments(term: string, pick: (i: Instrument) => boolean = () => true, limit = 60): Instrument[] {
  const q = term.trim().toLowerCase();
  if (!q) return [];
  const scored: { inst: Instrument; score: number; idx: number }[] = [];
  HAY.forEach(({ inst, t, n }, idx) => {
    let score = 0;
    if (t === q) score = 100;
    else if (t.startsWith(q)) score = 80;
    else if (n.startsWith(q)) score = 70;
    else if (n.includes(` ${q}`)) score = 50;
    else if (n.includes(q) || t.includes(q)) score = 30;
    if (score && pick(inst)) scored.push({ inst, score, idx });
  });
  scored.sort((a, b) => b.score - a.score || a.idx - b.idx);
  return scored.slice(0, limit).map((s) => s.inst);
}
