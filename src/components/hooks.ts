"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

/** Poll a JSON endpoint so prices and rankings move without a page reload. */
export function useLive<T>(url: string | null, intervalMs = 15_000, init?: RequestInit) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const initKey = JSON.stringify(init?.headers ?? {});

  const refresh = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch(url, { cache: "no-store", headers: JSON.parse(initKey) });
        const body = await res.json();
        if (cancelled) return;
        if (!res.ok) setError(body.error ?? `HTTP ${res.status}`);
        else {
          setData(body);
          setError(null);
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Network error");
      }
    };
    load();
    const id = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, intervalMs);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [url, intervalMs, tick, initKey]);

  return { data, error, refresh };
}

const STUDENT_KEY = "challenge.studentId";
const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

/**
 * Which student this browser is acting as. Demo only: real login replaces this.
 */
export function useStudentId(): [string | null, (id: string) => void] {
  const id = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(STUDENT_KEY),
    () => null,
  );
  const set = useCallback((next: string) => {
    localStorage.setItem(STUDENT_KEY, next);
    listeners.forEach((l) => l());
  }, []);
  return [id, set];
}

const ADMIN_KEY = "challenge.adminKey";

export function useAdminKey(): [string, (k: string) => void] {
  const key = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(ADMIN_KEY) ?? "",
    () => "",
  );
  const set = useCallback((k: string) => {
    localStorage.setItem(ADMIN_KEY, k);
    listeners.forEach((l) => l());
  }, []);
  return [key, set];
}
