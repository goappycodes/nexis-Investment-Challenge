/** Chart tabs for an instrument's price history (shared by the API and the trade ticket). */
export const HISTORY_RANGES = ["1D", "1W", "1M", "6M", "1Y", "5Y"] as const;
export type HistoryRange = (typeof HISTORY_RANGES)[number];

/** Mutual funds publish one NAV a day, so intraday tabs would be empty. */
export const NAV_RANGES: HistoryRange[] = ["1M", "6M", "1Y", "5Y"];

export const RANGE_LABEL: Record<HistoryRange, string> = {
  "1D": "today",
  "1W": "past week",
  "1M": "past month",
  "6M": "past 6 months",
  "1Y": "past year",
  "5Y": "past 5 years",
};
