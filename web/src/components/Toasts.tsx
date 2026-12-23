import { X } from "lucide-react";
import { createContext, use, useCallback, useEffect, useState, type ReactNode } from "react";
import { usePrefs } from "../prefs.tsx";
import { ICON } from "./ui.tsx";

interface Toast {
  text: string;
  action?: { label: string; run(): void } | undefined;
  /** Stays until it is closed. */
  sticky?: boolean | undefined;
}

const Context = createContext<(toast: Toast) => void>(() => {});
export const useToast = () => use(Context);

/** Shows what just happened, usually with a way back. Only the latest one: the older ones are still in the undo history. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const { t } = usePrefs();
  const [toast, setToast] = useState<(Toast & { key: number }) | null>(null);
  const [held, setHeld] = useState(false);
  const show = useCallback((next: Toast) => setToast((last) => ({ ...next, key: (last?.key ?? 0) + 1 })), []);

  useEffect(() => {
    if (!toast || toast.sticky || held) return;
    const timer = setTimeout(() => setToast(null), 7_000);
    return () => clearTimeout(timer);
  }, [toast, held]);

  const { action } = toast ?? {};
  return (
    <Context value={show}>
      {children}
      <div role="status">
        {toast && (
          <div key={toast.key} className="toast" onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
            <p>{toast.text}</p>
            {action && (
              <button
                type="button"
                onClick={() => {
                  setToast(null);
                  setHeld(false);
                  action.run();
                }}
              >
                {action.label}
              </button>
            )}
            <button type="button" aria-label={t.common.dismiss} onClick={() => (setToast(null), setHeld(false))}>
              <X {...ICON} />
            </button>
          </div>
        )}
      </div>
    </Context>
  );
}
