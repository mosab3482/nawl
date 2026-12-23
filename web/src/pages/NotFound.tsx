import { Link } from "wouter";
import { usePageTitle } from "../components/Page.tsx";
import { usePrefs } from "../prefs.tsx";

export function NotFound({ title }: { title?: string }) {
  const { t } = usePrefs();
  const text = title ?? t.common.notFound;
  usePageTitle(text);
  return (
    <div className="page empty is-loom">
      <div className="warp" aria-hidden="true" />
      <h1>{text}</h1>
      <p>{t.common.notFoundHint}</p>
      <Link className="button" href="/app">
        {t.common.toToday}
      </Link>
    </div>
  );
}
