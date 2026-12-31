"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { INSTALL_EVENT } from "@/lib/theme";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

declare global {
  interface Window {
    __outclassInstall?: InstallPromptEvent | null;
  }
}

/**
 * installed: already running as the home-screen app.
 * prompt:    the browser handed us an install prompt (Chrome, Edge, Android).
 * ios:       Safari on iPhone/iPad: install is manual via Share → Add to Home Screen.
 * none:      no install path offered (yet) in this browser.
 */
export type InstallState = "installed" | "prompt" | "ios" | "none";

const listeners = new Set<() => void>();
const STANDALONE = "(display-mode: standalone)";

function notify() {
  listeners.forEach((l) => l());
}

function onInstalled() {
  window.__outclassInstall = null;
  notify();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    window.addEventListener(INSTALL_EVENT, notify);
    window.addEventListener("appinstalled", onInstalled);
    window.matchMedia(STANDALONE).addEventListener("change", notify);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      window.removeEventListener(INSTALL_EVENT, notify);
      window.removeEventListener("appinstalled", onInstalled);
      window.matchMedia(STANDALONE).removeEventListener("change", notify);
    }
  };
}

function snapshot(): InstallState {
  const nav = navigator as Navigator & { standalone?: boolean };
  if (window.matchMedia(STANDALONE).matches || nav.standalone) return "installed";
  if (window.__outclassInstall) return "prompt";
  const iOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return iOS ? "ios" : "none";
}

export function useInstall() {
  const state = useSyncExternalStore(subscribe, snapshot, () => "none" as const);
  const install = useCallback(async () => {
    const e = window.__outclassInstall;
    if (!e) return "unavailable" as const;
    await e.prompt();
    const { outcome } = await e.userChoice;
    // A prompt can only be used once; Chrome fires a fresh event if it may ask again.
    window.__outclassInstall = null;
    notify();
    return outcome;
  }, []);
  return { state, install };
}

/** Registers the service worker in production builds (dev keeps a clean cache-free loop). */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
  }, []);
  return null;
}
