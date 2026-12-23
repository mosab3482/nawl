import { usePrefs } from "../prefs.tsx";

/** The eye pattern, one square of cloth wide. */
export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
      <path fill="#a8152d" d="M0 0h16v16H0z" />
      <path fill="#fff" d="M7 2h2v1H7zM6 3h4v1H6zM5 4h6v1H5zM4 5h8v1H4zM3 6h10v1H3zM2 7h12v2H2zM3 9h10v1H3zM4 10h8v1H4zM5 11h6v1H5zM6 12h4v1H6zM7 13h2v1H7z" />
      <path fill="#f2b01e" d="M7 5h2v1H7zM6 6h4v1H6zM5 7h6v2H5zM6 9h4v1H6zM7 10h2v1H7z" />
      <path fill="#1b1326" d="M7 7h2v2H7z" />
    </svg>
  );
}

export function Logo({ size }: { size?: number }) {
  const { t } = usePrefs();
  return (
    <span className="logo">
      <Mark size={size} />
      <span className="display">{t.name}</span>
    </span>
  );
}

/** A piece of cloth on its warp, drawn like the lucide icons it stands next to. */
export function ClothIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9h16v12H4zM4 13h16M4 17h16M7 9V3M12 9V3M17 9V3" />
    </svg>
  );
}
