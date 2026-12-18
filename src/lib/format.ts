const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
  minimumFractionDigits: 2,
});

const inrWhole = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const num = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 });

/** ₹1,00,00,000.00 — Indian comma grouping. */
export function formatINR(value: number, opts: { whole?: boolean } = {}) {
  return (opts.whole ? inrWhole : inr).format(value);
}

/** ₹1.00 Cr, ₹45.20 L, ₹12,345 — compact lakh/crore form for cards. */
export function formatCompactINR(value: number) {
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  if (abs >= 1_00_00_000) return `${sign}₹${(abs / 1_00_00_000).toFixed(2)} Cr`;
  if (abs >= 1_00_000) return `${sign}₹${(abs / 1_00_000).toFixed(2)} L`;
  return `${sign}${inrWhole.format(abs)}`;
}

/** Signed P&L: +₹12,345.00 */
export function formatSignedINR(value: number) {
  const s = formatINR(Math.abs(value));
  return value > 0 ? `+${s}` : value < 0 ? `-${s}` : s;
}

export function formatPct(value: number, digits = 2) {
  const s = `${Math.abs(value).toFixed(digits)}%`;
  return value > 0 ? `+${s}` : value < 0 ? `-${s}` : s;
}

export function formatQty(value: number) {
  return num.format(value);
}

const istFmt = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: true,
});

/** "just now", "5m ago", "3h ago", "2d ago" */
export function formatAgo(date: Date | string | number, now = Date.now()) {
  const s = Math.max(0, Math.round((now - new Date(date).getTime()) / 1000));
  if (s < 45) return "just now";
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}

/** 18 Dec 2026, 03:45:10 pm IST */
export function formatIST(date: Date | string | number) {
  return `${istFmt.format(new Date(date))} IST`;
}
