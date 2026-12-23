import { createContext, use, useEffect, useState, useSyncExternalStore } from "react";
import { momentOf, type Moment } from "../../shared/actions.ts";
import type { SyncState } from "./store/sync.ts";
import type { Store, View } from "./store/store.ts";
import type { Workspace } from "./store/workspace.ts";

/** The home page has small stores of its own, so components ask the context and not a global. */
export const StoreContext = createContext<Store | null>(null);
export const WorkspaceContext = createContext<Workspace | null>(null);

export function useStore(): Store {
  const store = use(StoreContext);
  if (!store) throw new Error("There is no store here");
  return store;
}

export function useView(store = useStore()): View {
  return useSyncExternalStore(store.subscribe, store.getView);
}

export function useWorkspace(): Workspace {
  const workspace = use(WorkspaceContext);
  if (!workspace) throw new Error("There is no workspace here");
  return workspace;
}

/** Suspends until the tasks are loaded. */
export function useReady(): void {
  use(useWorkspace().ready);
}

export function useSyncState(): SyncState {
  const { sync } = useWorkspace();
  return useSyncExternalStore(sync.subscribe, sync.getState);
}

/** Today. Changes by itself at midnight in a tab that stays open. */
export function useToday(): Moment["today"] {
  const [today, setToday] = useState(() => momentOf().today);
  useEffect(() => {
    const check = () => setToday(momentOf().today);
    const timer = setInterval(check, 30_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  return today;
}
