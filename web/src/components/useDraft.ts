import { useEffect, useRef, useState } from "react";

const IDLE_MS = 1_000;

/**
 * Text that is saved when you pause, leave the field or close the panel, so that undo goes back by
 * edits and not by letters. A change from another device shows up unless you are typing.
 */
export function useDraft(value: string, save: (value: string) => void) {
  const [draft, setDraft] = useState<string | null>(null);
  const latest = useRef({ draft, value, save });
  latest.current = { draft, value, save };

  const commit = () => {
    const { draft: text, value: saved, save: write } = latest.current;
    if (text !== null && text !== saved) write(text);
  };
  useEffect(() => {
    if (draft === null) return;
    const timer = setTimeout(commit, IDLE_MS);
    return () => clearTimeout(timer);
  }, [draft]);
  useEffect(() => commit, []);

  return {
    value: draft ?? value,
    onChange: (event: { target: { value: string } }) => setDraft(event.target.value),
    onBlur: () => {
      commit();
      setDraft(null);
    },
  };
}
