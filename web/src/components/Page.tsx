import { useEffect, type ReactNode } from "react";
import { usePrefs } from "../prefs.tsx";

export function usePageTitle(title: string): void {
  const { t } = usePrefs();
  useEffect(() => {
    document.title = title === t.name ? title : `${title} · ${t.name}`;
  }, [title, t]);
}

/** A page of the app: its name, a line about it, and what can be done with all of it. */
export function Page({ title, detail, actions, wide, children }: { title: string; detail?: ReactNode; actions?: ReactNode; wide?: boolean; children: ReactNode }) {
  usePageTitle(title);
  return (
    <div className={wide ? "page is-wide" : "page"}>
      <header className="page-header">
        <h1 className="display">
          <bdi>{title}</bdi>
        </h1>
        {detail && <p>{detail}</p>}
        {actions && <div className="page-actions">{actions}</div>}
      </header>
      {children}
    </div>
  );
}
