import { useCallback, useEffect, useState } from "react";
import { usePrefs } from "./prefs.tsx";
import { Refused } from "./store/sync.ts";

/** What went wrong, in the person's language. */
export function useProblem(): (error: unknown) => string {
  const { t } = usePrefs();
  return useCallback((error) => (error instanceof Refused ? (t.errors[error.code] ?? t.errors.other!) : t.errors.network!), [t]);
}

/** Loads something from the server when the page opens, and again on request. */
export function useLoaded<T>(load: () => Promise<T>): { data: T | null; failed: boolean; reload(): void } {
  const [state, setState] = useState<{ data: T | null; failed: boolean }>({ data: null, failed: false });
  const reload = useCallback(() => {
    load().then((data) => setState({ data, failed: false }), () => setState((old) => ({ ...old, failed: true })));
    // The function is written inline where it is used and always does the same.
  }, []);
  useEffect(reload, [reload]);
  return { ...state, reload };
}

/** One request at a time, with its error. */
export function useSubmit() {
  const say = useProblem();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const submit = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await action();
    } catch (error) {
      setProblem(say(error));
    } finally {
      setBusy(false);
    }
  };
  return { busy, problem, submit, clear: () => setProblem(null) };
}
