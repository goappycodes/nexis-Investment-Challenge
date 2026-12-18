import { cacheLife } from "next/cache";
import type { Instrument } from "../instruments";
import { makeQuote, type PriceProvider } from "./types";

type MfapiResponse = {
  meta: { scheme_name: string };
  data: { date: string; nav: string }[];
};

/**
 * Latest two NAVs for one scheme from mfapi.in (a free community mirror of
 * AMFI's daily NAV file). NAVs change once a day, so cache for an hour.
 * Throws on failure so a bad response is never cached.
 */
async function fetchNav(code: string) {
  "use cache";
  cacheLife("hours");
  const res = await fetch(`https://api.mfapi.in/mf/${code}`, {
    headers: { accept: "application/json" },
  });
  if (!res.ok) throw new Error(`mfapi ${code}: HTTP ${res.status}`);
  const body = (await res.json()) as MfapiResponse;
  const [latest, prev] = body.data;
  if (!latest) throw new Error(`mfapi ${code}: no NAV data`);
  const [d, m, y] = latest.date.split("-");
  return {
    nav: Number(latest.nav),
    prevNav: Number(prev?.nav ?? latest.nav),
    date: `${y}-${m}-${d}`,
  };
}

export const mfapiProvider: PriceProvider = {
  id: "mfapi",
  async getQuotes(instruments: Instrument[]) {
    const funds = instruments.filter((i) => i.amfiCode);
    const results = await Promise.allSettled(funds.map((f) => fetchNav(f.amfiCode!)));
    return results.flatMap((r, idx) =>
      r.status === "fulfilled"
        ? [makeQuote(funds[idx].symbol, r.value.nav, r.value.prevNav, r.value.date, "AMFI NAV")]
        : [],
    );
  },
};
