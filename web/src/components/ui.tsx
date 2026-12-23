import { X } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { usePrefs } from "../prefs.tsx";

/** One size and stroke for every icon. */
export const ICON = { size: 18, strokeWidth: 1.75, "aria-hidden": true } as const;
export const SMALL_ICON = { size: 14, strokeWidth: 2, "aria-hidden": true } as const;

export function IconButton({ label, className, children, ...rest }: { label: string; children: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" aria-label={label} title={label} className={className ? `icon-button ${className}` : "icon-button"} {...rest}>
      {children}
    </button>
  );
}

/** Open for as long as it is mounted. The browser traps the focus and gives it back. */
export function Dialog({ title, onClose, className = "", closable = true, children }: { title: string; onClose(): void; className?: string; closable?: boolean; children: ReactNode }) {
  const { t } = usePrefs();
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} className={`dialog ${className}`} aria-labelledby={heading} onClose={() => ref.current?.open || onClose()} onMouseDown={(event) => event.target === ref.current && onClose()}>
      <div>
        <header className="dialog-header">
          <h2 id={heading}>{title}</h2>
          {closable && (
            <IconButton label={t.panel.close} onClick={onClose}>
              <X {...ICON} />
            </IconButton>
          )}
        </header>
        {children}
      </div>
    </dialog>
  );
}

/** Next to the button, on the side where there is room. Decided before it shows, so nothing jumps. */
function place(popover: HTMLElement, button: HTMLElement, height: number): void {
  const box = button.getBoundingClientRect();
  const above = box.bottom + height > innerHeight && box.top > innerHeight - box.bottom;
  const fromRight = box.left + box.width / 2 > innerWidth / 2;
  Object.assign(popover.style, {
    top: above ? "auto" : `${box.bottom + 4}px`,
    bottom: above ? `${innerHeight - box.top + 4}px` : "auto",
    left: fromRight ? "auto" : `${Math.max(8, box.left)}px`,
    right: fromRight ? `${Math.max(8, innerWidth - box.right)}px` : "auto",
  });
}

export interface MenuItem {
  label: string;
  icon?: ReactNode;
  run(): void;
  danger?: boolean;
  /** Set for items that are a choice. */
  checked?: boolean;
}

interface MenuProps {
  label: string;
  /** What the button shows. */
  children: ReactNode;
  className?: string;
  /** Groups of items, with a line between them. Asked for when the menu opens. */
  items(): MenuItem[][];
}

export function Menu({ label, children, className = "icon-button", items }: MenuProps) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState<MenuItem[][] | null>(null);
  const move = (menu: HTMLElement, to: (index: number, count: number) => number) => {
    const all = [...menu.querySelectorAll<HTMLElement>("[role^=menuitem]")];
    all.at(to(all.indexOf(document.activeElement as HTMLElement), all.length) % all.length)?.focus();
  };
  return (
    <>
      <button ref={button} type="button" className={className} aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open !== null} popoverTarget={id}>
        {children}
      </button>
      <div
        id={id}
        popover="auto"
        role="menu"
        aria-label={label}
        className="menu"
        onBeforeToggle={(event) => {
          if (event.newState !== "open") return setOpen(null);
          const groups = items().filter((group) => group.length > 0);
          place(event.currentTarget, button.current!, groups.flat().length * 36 + groups.length * 9 + 12);
          setOpen(groups);
        }}
        onToggle={(event) => event.newState === "open" && event.currentTarget.querySelector<HTMLElement>("[role^=menuitem]")?.focus()}
        onKeyDown={(event) => {
          // The page has shortcuts of its own. They do not apply while a menu is open.
          event.stopPropagation();
          if (event.key === "ArrowDown") move(event.currentTarget, (index) => index + 1);
          else if (event.key === "ArrowUp") move(event.currentTarget, (index, count) => index - 1 + count);
          else if (event.key === "Home") move(event.currentTarget, () => 0);
          else if (event.key === "End") move(event.currentTarget, (_, count) => count - 1);
          else if (event.key === "Tab") event.currentTarget.hidePopover();
          else return;
          event.preventDefault();
        }}
      >
        {open?.map((group, index) => (
          <div key={index} role="group">
            {index > 0 && <hr />}
            {group.map((item) => (
              <button
                key={item.label}
                type="button"
                role={item.checked === undefined ? "menuitem" : "menuitemradio"}
                aria-checked={item.checked}
                className={item.danger ? "is-danger" : undefined}
                onClick={(event) => {
                  event.currentTarget.closest<HTMLElement>("[popover]")!.hidePopover();
                  item.run();
                }}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}

/** A small panel that belongs to a button. */
export function Popover({ label, trigger, className, height = 240, children }: { label: string; trigger: ReactNode; className?: string; height?: number; children: ReactNode }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button ref={button} type="button" className={className} aria-expanded={open} popoverTarget={id}>
        {trigger}
      </button>
      <div
        id={id}
        popover="auto"
        role="group"
        aria-label={label}
        className="popover"
        onBeforeToggle={(event) => {
          setOpen(event.newState === "open");
          if (event.newState === "open") place(event.currentTarget, button.current!, height);
        }}
      >
        {open && children}
      </div>
    </>
  );
}

interface SegmentsProps<Value extends string | number> {
  label: string;
  value: Value | null;
  options: { value: Value; label: ReactNode; title?: string }[];
  onChange(value: Value): void;
}

export function Segments<Value extends string | number>({ label, value, options, onChange }: SegmentsProps<Value>) {
  const name = useId();
  return (
    <div className="segments" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <label key={option.value} title={option.title}>
          <input type="radio" name={name} checked={option.value === value} aria-label={option.title} onChange={() => onChange(option.value)} />
          {option.label}
        </label>
      ))}
    </div>
  );
}

/** Asks before something that cannot be undone. */
export function Confirm({ title, text, action, onConfirm, onClose, children }: { title: string; text: string; action: string; onConfirm(): void; onClose(): void; children?: ReactNode }) {
  const { t } = usePrefs();
  return (
    <Dialog title={title} onClose={onClose} closable={false}>
      <p>{text}</p>
      {children}
      <div className="actions">
        <button type="button" className="button is-quiet" onClick={onClose}>
          {t.project.cancel}
        </button>
        <button
          type="button"
          className="button is-danger"
          onClick={() => {
            onClose();
            onConfirm();
          }}
        >
          {action}
        </button>
      </div>
    </Dialog>
  );
}
