import { Component, lazy, Suspense, useEffect, type ReactNode } from "react";
import { Route, Switch, useLocation } from "wouter";
import { SETTINGS_ID } from "../../shared/fields.ts";
import { AppShell } from "./components/AppShell.tsx";
import { useReady, useStore } from "./context.tsx";
import { usePrefs } from "./prefs.tsx";
import { All } from "./pages/All.tsx";
import { Next } from "./pages/Next.tsx";
import { NotFound } from "./pages/NotFound.tsx";
import { ProjectPage } from "./pages/ProjectPage.tsx";
import { Today } from "./pages/Today.tsx";
import { Trash } from "./pages/Trash.tsx";

const Home = lazy(() => import("./pages/Home.tsx").then((module) => ({ default: module.Home })));
const Docs = lazy(() => import("./pages/Docs.tsx").then((module) => ({ default: module.Docs })));
const SignIn = lazy(() => import("./pages/SignIn.tsx").then((module) => ({ default: module.SignIn })));
const ClothPage = lazy(() => import("./pages/ClothPage.tsx").then((module) => ({ default: module.ClothPage })));
const SettingsPage = lazy(() => import("./pages/SettingsPage.tsx").then((module) => ({ default: module.SettingsPage })));

/** A mistake on one page should not take the others down. The tasks are saved in any case. */
class Fence extends Component<{ children: ReactNode; fallback: ReactNode }, { broken: boolean }> {
  override state = { broken: false };
  static getDerivedStateFromError = () => ({ broken: true });
  override render = () => (this.state.broken ? this.props.fallback : this.props.children);
}

function Broken() {
  const { t } = usePrefs();
  return (
    <div className="page empty">
      <h1>{t.common.crash}</h1>
      <p>{t.common.crashHint}</p>
      <button type="button" className="button" onClick={() => location.reload()}>
        {t.common.reload}
      </button>
    </div>
  );
}

function Tasks() {
  useReady();
  const store = useStore();
  const [path] = useLocation();

  // The API and the calendar have to know which day it is where you are.
  useEffect(() => {
    const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
    if (store.meta.account && store.view.settings.timeZone !== timeZone) store.run({ kind: "settings", id: SETTINGS_ID, set: { timeZone } });
  }, [store, path]);

  return (
    <AppShell>
      <Fence key={path} fallback={<Broken />}>
        <Suspense>
          <Switch>
            <Route path="/app" component={Today} />
            <Route path="/app/next" component={Next} />
            <Route path="/app/all" component={All} />
            <Route path="/app/project/:id">{({ id }) => <ProjectPage key={id} id={id} />}</Route>
            <Route path="/app/cloth" component={ClothPage} />
            <Route path="/app/trash" component={Trash} />
            <Route path="/app/settings" component={SettingsPage} />
            <Route>
              <NotFound />
            </Route>
          </Switch>
        </Suspense>
      </Fence>
    </AppShell>
  );
}

export function App() {
  const [path] = useLocation();

  // A new page starts at its top. Going back keeps the place, which the browser does by itself.
  useEffect(() => {
    if (!location.hash) window.scrollTo(0, 0);
  }, [path]);

  return (
    <Fence fallback={<Broken />}>
      <Suspense>
        <Switch>
          <Route path="/" component={Home} />
          <Route path="/docs" component={Docs} />
          <Route path="/sign-in" component={SignIn} />
          <Route path="/app/*?" component={Tasks} />
          <Route>
            <main>
              <NotFound />
            </main>
          </Route>
        </Switch>
      </Suspense>
    </Fence>
  );
}
