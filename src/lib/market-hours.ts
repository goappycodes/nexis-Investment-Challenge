import { MCX_HOLIDAYS, NSE_HOLIDAYS } from "./config";
import type { Instrument } from "./instruments";

type ISTParts = { date: string; weekday: number; minutes: number };

/** Wall-clock parts in Asia/Kolkata, whatever the server's timezone is. */
export function istParts(now: Date = new Date()): ISTParts {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    weekday: "short",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    weekday: weekdays.indexOf(get("weekday")),
    minutes: Number(get("hour")) * 60 + Number(get("minute")),
  };
}

/** US daylight saving: second Sunday of March to first Sunday of November. */
function usDstActive(now: Date) {
  const y = now.getUTCFullYear();
  const nthSunday = (month: number, n: number) => {
    const d = new Date(Date.UTC(y, month, 1));
    const first = (7 - d.getUTCDay()) % 7;
    return Date.UTC(y, month, 1 + first + 7 * (n - 1));
  };
  const t = now.getTime();
  return t >= nthSunday(2, 2) && t < nthSunday(10, 1);
}

export type MarketStatus = {
  market: "NSE" | "BSE" | "NSE · BSE" | "MCX" | "AMFI";
  open: boolean;
  label: string;
};

const NSE_OPEN = 9 * 60 + 15;
const NSE_CLOSE = 15 * 60 + 30;
const MCX_OPEN = 9 * 60;

/** NSE and BSE share equity trading hours and the holiday list. */
export function nseStatus(now = new Date(), market: "NSE" | "BSE" | "NSE · BSE" = "NSE"): MarketStatus {
  const p = istParts(now);
  const weekend = p.weekday === 0 || p.weekday === 6;
  const holiday = NSE_HOLIDAYS.includes(p.date);
  const open = !weekend && !holiday && p.minutes >= NSE_OPEN && p.minutes < NSE_CLOSE;
  return {
    market,
    open,
    label: open ? "Open · closes 3:30 pm" : holiday ? "Closed · holiday" : "Closed · opens 9:15 am",
  };
}

export function mcxStatus(now = new Date()): MarketStatus {
  const p = istParts(now);
  const weekend = p.weekday === 0 || p.weekday === 6;
  const holiday = MCX_HOLIDAYS.includes(p.date);
  // Non-agri MCX evening session closes 11:30 pm during US DST, 11:55 pm otherwise.
  const close = usDstActive(now) ? 23 * 60 + 30 : 23 * 60 + 55;
  const open = !weekend && !holiday && p.minutes >= MCX_OPEN && p.minutes < close;
  const closeLabel = usDstActive(now) ? "11:30 pm" : "11:55 pm";
  return {
    market: "MCX",
    open,
    label: open ? `Open · closes ${closeLabel}` : holiday ? "Closed · holiday" : "Closed · opens 9:00 am",
  };
}

/** Mutual fund orders are accepted any time and fill at the latest published NAV. */
export function amfiStatus(): MarketStatus {
  return { market: "AMFI", open: true, label: "Orders fill at latest NAV" };
}

export function statusFor(inst: Pick<Instrument, "assetClass" | "exchange">, now = new Date()): MarketStatus {
  switch (inst.assetClass) {
    case "EQUITY":
    case "ETF":
      return nseStatus(now, inst.exchange === "BSE" ? "BSE" : "NSE");
    case "BULLION":
    case "COMMODITY":
      return mcxStatus(now);
    case "MUTUAL_FUND":
      return amfiStatus();
  }
}
