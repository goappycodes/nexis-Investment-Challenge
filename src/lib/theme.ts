export type ThemePref = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

export const THEME_KEY = "outclass-theme";
export const THEME_COLORS: Record<ResolvedTheme, string> = { light: "#fbfaf7", dark: "#0c0c0f" };
/** Global the boot script parks Chrome's deferred install prompt on, before React mounts. */
export const INSTALL_EVENT = "outclass:installable";

/**
 * Runs in <head> before first paint: applies the saved (or system) theme so the page never
 * flashes light, and catches `beforeinstallprompt`, which can fire before hydration.
 */
export const BOOT_SCRIPT = `(function(){try{var p=localStorage.getItem("${THEME_KEY}");var d=p==="dark"||(p!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);var r=document.documentElement;r.classList.toggle("dark",d);r.style.colorScheme=d?"dark":"light"}catch(e){}window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__outclassInstall=e;window.dispatchEvent(new Event("${INSTALL_EVENT}"))})})()`;
