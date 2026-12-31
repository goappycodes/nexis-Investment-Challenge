"use client";

import { useState } from "react";
import type { ThemePref } from "@/lib/theme";
import { IconDownload, IconMonitor, IconMoon, IconSun } from "./icons";
import { useInstall } from "./providers/pwa";
import { useSnackbar } from "./providers/snackbar";
import { useTheme } from "./providers/theme";
import { Segmented } from "./ui";

/** One-tap light/dark switch for headers. */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const { resolved, setTheme } = useTheme();
  const dark = resolved === "dark";
  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? "light" : "dark")}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Light mode" : "Dark mode"}
      className={`grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line-soft bg-surface text-ink-2 shadow-sm transition hover:border-line hover:text-ink ${className}`}
    >
      {dark ? <IconSun width={18} height={18} /> : <IconMoon width={18} height={18} />}
    </button>
  );
}

/** Light / Dark / Auto (follow the device). */
export function AppearancePicker() {
  const { pref, setTheme } = useTheme();
  const opt = (value: ThemePref, label: string, Icon: typeof IconSun) => ({
    value,
    label: (
      <span className="flex items-center gap-1.5">
        <Icon width={14} height={14} />
        {label}
      </span>
    ),
  });
  return (
    <Segmented
      value={pref}
      onChange={setTheme}
      options={[opt("light", "Light", IconSun), opt("dark", "Dark", IconMoon), opt("system", "Auto", IconMonitor)]}
    />
  );
}

/**
 * "Install app" for Chrome/Edge/Android (native prompt) and iPhone/iPad (Share-sheet steps).
 * Renders nothing once installed or where the browser offers no install path.
 */
export function InstallButton({ variant = "pill", onDone }: { variant?: "pill" | "menu"; onDone?: () => void }) {
  const { state, install } = useInstall();
  const snack = useSnackbar();
  const [busy, setBusy] = useState(false);
  if (state !== "prompt" && state !== "ios") return null;

  const onClick = async () => {
    if (state === "ios") {
      snack.show({
        kind: "info",
        icon: "📲",
        title: "Add OUTCLASS to your Home Screen",
        body: "In Safari, tap the Share button, then “Add to Home Screen”.",
        duration: 9000,
      });
      onDone?.();
      return;
    }
    setBusy(true);
    const outcome = await install();
    setBusy(false);
    if (outcome === "accepted") snack.show({ kind: "success", icon: "📲", title: "OUTCLASS installed", body: "Open it from your home screen or app list." });
    onDone?.();
  };

  if (variant === "menu") {
    return (
      <button role="menuitem" onClick={onClick} disabled={busy} className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-ink-2 hover:bg-paper-2 disabled:opacity-50">
        <IconDownload width={18} height={18} /> Install app
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      aria-label="Install app"
      title="Install app"
      className="flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-line-soft bg-surface px-3 text-sm font-semibold text-ink-2 shadow-sm transition hover:border-line hover:text-ink disabled:opacity-50 sm:px-3.5"
    >
      <IconDownload width={16} height={16} />
      <span className="hidden sm:inline">Install app</span>
    </button>
  );
}
