import { CloudAlert, CloudCheck, CloudOff, CloudUpload, HardDrive, LogIn, Pause } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "wouter";
import { useStore, useSyncState, useView, useWorkspace } from "../context.tsx";
import { usePrefs } from "../prefs.tsx";
import type { SyncState } from "../store/sync.ts";
import { ICON, Popover } from "./ui.tsx";

const ICONS: Record<SyncState, ReactNode> = {
  local: <HardDrive {...ICON} />,
  syncing: <CloudUpload {...ICON} />,
  synced: <CloudCheck {...ICON} />,
  offline: <CloudOff {...ICON} />,
  paused: <Pause {...ICON} />,
  "signed-out": <LogIn {...ICON} />,
  failed: <CloudAlert {...ICON} />,
};

/** Where the tasks are right now, and what can be done about it. */
export function SyncBadge() {
  const workspace = useWorkspace();
  const store = useStore();
  useView(store);
  const state = useSyncState();
  const { t, f } = usePrefs();
  const waiting = store.queue.size;
  const { account } = store.meta;
  return (
    <Popover
      label={t.sync[state]}
      className="sync-badge"
      height={160}
      trigger={
        <span data-state={state}>
          {ICONS[state]}
          <span role="status">{t.sync[state]}</span>
        </span>
      }
    >
      <div className="sync-detail">
        {account && (
          <p>
            <bdi>{account.email}</bdi>
          </p>
        )}
        {!store.durable && <p className="problem">{t.sync.notDurable}</p>}
        {state === "local" && <p>{t.sync.localHint}</p>}
        {state === "failed" && <p>{t.sync.failedHint}</p>}
        {account && waiting > 0 && <p>{t.sync.waiting(f.count(waiting, t.count.changes))}</p>}
        {state === "local" || state === "signed-out" ? (
          <Link className="button is-small" href="/sign-in">
            {state === "local" ? t.auth.create : t.sync.signIn}
          </Link>
        ) : state === "paused" || state === "failed" ? (
          <button type="button" className="button is-small" onClick={() => workspace.ask("resume")}>
            {state === "paused" ? t.sync.resume : t.sync.retry}
          </button>
        ) : (
          <button type="button" className="button is-quiet is-small" onClick={() => workspace.ask("pause")}>
            {t.sync.pause}
          </button>
        )}
      </div>
    </Popover>
  );
}
