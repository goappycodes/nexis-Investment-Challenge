"use client";

import { useApp } from "./providers/app";
import { TopProgress } from "./ui";

/** Snake bar on first load and during user actions (orders, sign-in). Background polls stay silent. */
export function GlobalProgress() {
  const { busy, ready } = useApp();
  return <TopProgress active={busy > 0 || !ready} />;
}
