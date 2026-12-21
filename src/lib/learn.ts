/**
 * Learning text shown across the portal: the 12 student rules (Rewards tab,
 * trade-ticket footnote, lock messages), short investing quotes (empty
 * states) and the caveats on the Trade screen.
 */

export type Rule = { n: number; title: string; body?: string };

export const RULES: Rule[] = [
  { n: 1, title: "Don’t put it all in one stock.", body: "Spread across names and asset classes." },
  { n: 2, title: "Only buy what you can explain in one sentence." },
  { n: 3, title: "Know your exit before you enter.", body: "Write down why you bought and what would make you sell." },
  { n: 4, title: "Time in the market beats timing the market." },
  { n: 5, title: "Don’t chase tips or hype.", body: "FOMO is the most expensive emotion." },
  { n: 6, title: "Fear and greed are the real enemy.", body: "Decide with a plan, not a mood." },
  { n: 7, title: "Costs and taxes quietly eat returns.", body: "Churning makes your broker rich, not you." },
  { n: 8, title: "Higher return always means higher risk.", body: "There is no free lunch." },
  { n: 9, title: "Keep some cash ready,", body: "so you can buy when others are scared." },
  { n: 10, title: "Size your bets so one loss can’t ruin you." },
  { n: 11, title: "Review on a schedule, not every tick." },
  { n: 12, title: "Diversify across asset classes, not just stocks." },
];

export const ruleText = (r: Rule) => (r.body ? `${r.title} ${r.body}` : r.title);
export const rule = (n: number) => RULES[n - 1];

const dayNumber = (isoDate: string) => Math.floor(Date.parse(`${isoDate}T00:00:00Z`) / 86_400_000);

/** One rule a day, the same for everyone (date is an IST yyyy-mm-dd). */
export function ruleOfTheDay(isoDate: string) {
  return RULES[((dayNumber(isoDate) % RULES.length) + RULES.length) % RULES.length];
}

export type Quote = { text: string; by: string };

export const QUOTES: Quote[] = [
  { text: "The stock market is a device for transferring money from the impatient to the patient.", by: "Warren Buffett" },
  { text: "Know what you own, and know why you own it.", by: "Peter Lynch" },
  { text: "The investor’s chief problem, and even his worst enemy, is likely to be himself.", by: "Benjamin Graham" },
  { text: "Risk comes from not knowing what you’re doing.", by: "Warren Buffett" },
  { text: "Don’t look for the needle in the haystack. Just buy the haystack.", by: "John Bogle" },
  { text: "Be fearful when others are greedy, and greedy when others are fearful.", by: "Warren Buffett" },
  { text: "The four most dangerous words in investing are: this time it’s different.", by: "John Templeton" },
];

export function quoteOfTheDay(isoDate: string) {
  return QUOTES[((dayNumber(isoDate) % QUOTES.length) + QUOTES.length) % QUOTES.length];
}

export const CAVEATS = [
  "Virtual money for learning, not advice.",
  "Prices are live but can lag up to 15 minutes.",
  "Past performance does not predict future returns.",
];
