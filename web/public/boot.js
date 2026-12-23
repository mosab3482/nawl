/* Sets the language and the colours before the first paint, so that neither of them flashes. */
(() => {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem("nawl:prefs") ?? "{}");
  } catch {}
  const wanted = new URLSearchParams(location.search).get("lang");
  const lang = ["ar", "en"].includes(wanted) ? wanted : (saved.lang ?? (/^ar\b/.test(navigator.language) ? "ar" : "en"));
  const root = document.documentElement;
  root.lang = lang;
  root.dir = lang === "ar" ? "rtl" : "ltr";
  if (saved.theme === "light" || saved.theme === "dark") root.dataset.theme = saved.theme;
})();
