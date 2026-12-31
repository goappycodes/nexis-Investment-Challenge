"use client";

import { useCallback, useSyncExternalStore } from "react";
import { THEME_COLORS, THEME_KEY, type ResolvedTheme, type ThemePref } from "@/lib/theme";

const listeners = new Set<() => void>();
const DARK_QUERY = "(prefers-color-scheme: dark)";

function readPref(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system";
  }
}

function resolve(pref: ThemePref): ResolvedTheme {
  if (pref !== "system") return pref;
  return window.matchMedia(DARK_QUERY).matches ? "dark" : "light";
}

/** Put the resolved theme on <html> and the browser chrome (status bar / title bar). */
function apply() {
  const theme = resolve(readPref());
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.style.colorScheme = theme;
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", THEME_COLORS[theme]));
}

function notify() {
  apply();
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    apply();
    window.matchMedia(DARK_QUERY).addEventListener("change", notify);
    window.addEventListener("storage", notify);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      window.matchMedia(DARK_QUERY).removeEventListener("change", notify);
      window.removeEventListener("storage", notify);
    }
  };
}

const snapshot = () => `${readPref()}|${resolve(readPref())}`;
const serverSnapshot = () => "system|light";

export function useTheme() {
  const [pref, resolved] = useSyncExternalStore(subscribe, snapshot, serverSnapshot).split("|") as [ThemePref, ResolvedTheme];
  const setTheme = useCallback((next: ThemePref) => {
    try {
      if (next === "system") localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, next);
    } catch {
      /* storage blocked: the preference can't be saved, so the system theme stays */
    }
    notify();
  }, []);
  return { pref, resolved, setTheme };
}
