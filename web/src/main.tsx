import { StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { ToastProvider, useToast } from "./components/Toasts.tsx";
import { StoreContext, WorkspaceContext } from "./context.tsx";
import { PrefsProvider, usePrefs } from "./prefs.tsx";
import { Workspace } from "./store/workspace.ts";
import "./styles/base.css";
import "./styles/controls.css";
import "./styles/app.css";

/** Keeps the app available without a connection, and says when a newer one is ready. */
function Updates() {
  const toast = useToast();
  const { t } = usePrefs();
  useEffect(() => {
    if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
    let updating = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => updating && location.reload());
    const offer = (worker: ServiceWorker) => {
      updating = true;
      toast({ text: t.common.updated, sticky: true, action: { label: t.common.update, run: () => worker.postMessage("update") } });
    };
    void navigator.serviceWorker.register("/sw.js").then((registration) => {
      if (registration.waiting && navigator.serviceWorker.controller) offer(registration.waiting);
      registration.addEventListener("updatefound", () => {
        const worker = registration.installing;
        worker?.addEventListener("statechange", () => worker.state === "installed" && navigator.serviceWorker.controller && offer(worker));
      });
    });
    // Once per page load, whatever the language is at that moment.
  }, []);
  return null;
}

const workspace = new Workspace();
void workspace.start();
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PrefsProvider>
      <WorkspaceContext value={workspace}>
        <StoreContext value={workspace.store}>
          <ToastProvider>
            <Updates />
            <App />
          </ToastProvider>
        </StoreContext>
      </WorkspaceContext>
    </PrefsProvider>
  </StrictMode>,
);
