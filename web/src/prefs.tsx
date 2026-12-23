import { createContext, use, useCallback, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { createFormat, type Format } from "./format.ts";
import { ar } from "./i18n/ar.ts";
import { en, type Copy } from "./i18n/en.ts";

export type Lang = "ar" | "en";
export type Theme = "system" | "light" | "dark";

interface Prefs {
  lang: Lang;
  theme: Theme;
  t: Copy;
  f: Format;
  setLang(lang: Lang): void;
  setTheme(theme: Theme): void;
}

const Context = createContext<Prefs | null>(null);
const KEY = "nawl:prefs";

function save(prefs: { lang: Lang; theme: Theme }): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // Storage can be blocked. The choice then lasts until the page closes.
  }
}

export function PrefsProvider({ children }: { children: ReactNode }) {
  const root = document.documentElement;
  // boot.js has already decided both, before the first paint.
  const [lang, setLangState] = useState<Lang>(root.lang === "ar" ? "ar" : "en");
  const [theme, setThemeState] = useState<Theme>((root.dataset.theme as Theme | undefined) ?? "system");

  useLayoutEffect(() => {
    root.lang = lang;
    root.dir = lang === "ar" ? "rtl" : "ltr";
    if (theme === "system") delete root.dataset.theme;
    else root.dataset.theme = theme;
  }, [root, lang, theme]);

  const setLang = useCallback((next: Lang) => (setLangState(next), save({ lang: next, theme })), [theme]);
  const setTheme = useCallback((next: Theme) => (setThemeState(next), save({ lang, theme: next })), [lang]);
  const value = useMemo(() => ({ lang, theme, t: lang === "ar" ? ar : en, f: createFormat(lang), setLang, setTheme }), [lang, theme, setLang, setTheme]);
  return <Context value={value}>{children}</Context>;
}

export function usePrefs(): Prefs {
  const prefs = use(Context);
  if (!prefs) throw new Error("usePrefs needs a PrefsProvider");
  return prefs;
}
