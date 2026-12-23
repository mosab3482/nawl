import { usePrefs } from "../prefs.tsx";

/** Says the other language in that language. */
export function LanguageButton() {
  const { lang, setLang } = usePrefs();
  const other = lang === "ar" ? "en" : "ar";
  return (
    <button type="button" className="language-button" lang={other} onClick={() => setLang(other)}>
      {other === "ar" ? "العربية" : "English"}
    </button>
  );
}
