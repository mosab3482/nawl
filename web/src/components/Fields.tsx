import { CircleAlert } from "lucide-react";
import { useId, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { usePrefs } from "../prefs.tsx";
import { ICON } from "./ui.tsx";

export function Field({ label, hint, invalid, ...input }: { label: string; hint?: ReactNode; invalid?: boolean } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} className="input" aria-describedby={hint ? `${id}-hint` : undefined} aria-invalid={invalid || undefined} {...input} />
      {hint && (
        <p id={`${id}-hint`} className="hint">
          {hint}
        </p>
      )}
    </div>
  );
}

export function PasswordField({ label, hint, value, onChange, fresh }: { label: string; hint?: string; value: string; onChange(value: string): void; fresh?: boolean }) {
  const { t } = usePrefs();
  const id = useId();
  const [shown, setShown] = useState(false);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="password">
        <input
          id={id}
          className="input"
          type={shown ? "text" : "password"}
          dir="ltr"
          required
          minLength={fresh ? 10 : 1}
          maxLength={200}
          autoComplete={fresh ? "new-password" : "current-password"}
          autoCapitalize="none"
          spellCheck={false}
          aria-describedby={hint ? `${id}-hint` : undefined}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        <button type="button" className="text-button" aria-pressed={shown} onClick={() => setShown(!shown)}>
          {shown ? t.auth.hide : t.auth.show}
        </button>
      </div>
      {hint && (
        <p id={`${id}-hint`} className="hint">
          {hint}
        </p>
      )}
    </div>
  );
}

export function ProblemText({ children }: { children: ReactNode }) {
  return (
    <p className="problem" role="alert">
      <CircleAlert {...ICON} />
      <span>{children}</span>
    </p>
  );
}

/** A secret that is shown once. */
export function Secret({ value }: { value: string }) {
  const { t } = usePrefs();
  const [copied, setCopied] = useState(false);
  return (
    <div className="secret">
      <input className="input" readOnly dir="ltr" aria-label={value} value={value} onFocus={(event) => event.target.select()} />
      <button type="button" className="button is-quiet" onClick={() => navigator.clipboard.writeText(value).then(() => setCopied(true))}>
        {copied ? t.settings.copied : t.settings.copy}
      </button>
    </div>
  );
}
