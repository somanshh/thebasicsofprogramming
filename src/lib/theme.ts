/**
 * Theme rules (SPEC §0d.1). Auto (the default) follows the visitor's local clock:
 * dark from 19:00 to 08:59, light from 09:00 to 18:59. Light/Dark are explicit choices stored in localStorage.
 * The inline <head> script in Base.astro mirrors themeForHour(); keep the two in sync (unit-tested).
 */
export type ThemePref = "auto" | "light" | "dark";
export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "tbop-theme";
export const DARK_FROM_HOUR = 19;
export const LIGHT_FROM_HOUR = 9;
export const AUTO_HINT = "Auto: dark from 7 pm to 9 am, light the rest of the day";

export function themeForHour(hour: number): Theme {
  return hour >= DARK_FROM_HOUR || hour < LIGHT_FROM_HOUR ? "dark" : "light";
}

export function parsePref(raw: string | null | undefined): ThemePref {
  return raw === "light" || raw === "dark" ? raw : "auto";
}

export function resolveTheme(pref: ThemePref, now: Date = new Date()): Theme {
  return pref === "auto" ? themeForHour(now.getHours()) : pref;
}

/** Inline head script (no flash): sets data-theme + data-theme-pref before first paint. */
export const THEME_HEAD_SCRIPT = `(function(){var d=document.documentElement;d.classList.add("js");var p="auto";try{p=localStorage.getItem("${THEME_STORAGE_KEY}")}catch(e){}if(p!=="light"&&p!=="dark")p="auto";var h=new Date().getHours();d.dataset.themePref=p;d.dataset.theme=p==="auto"?(h>=${DARK_FROM_HOUR}||h<${LIGHT_FROM_HOUR}?"dark":"light"):p})();`;
