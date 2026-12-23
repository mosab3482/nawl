import { useCallback } from "react";
import { useLocation, useSearch } from "wouter";

/** The open task is part of the address, so it can be linked to and the back button closes it. */
export function useTaskParam() {
  const [path, navigate] = useLocation();
  const search = useSearch();
  const href = useCallback(
    (id: string | null) => {
      const params = new URLSearchParams(search);
      if (id) params.set("task", id);
      else params.delete("task");
      return params.size > 0 ? `${path}?${params}` : path;
    },
    [path, search],
  );
  return { id: new URLSearchParams(search).get("task"), href, open: (id: string) => navigate(href(id)), close: () => navigate(href(null), { replace: true }) };
}
