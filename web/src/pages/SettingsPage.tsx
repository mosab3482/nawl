import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { SETTINGS_ID } from "../../../shared/fields.ts";
import type { Fields } from "../../../shared/merge.ts";
import { Field, PasswordField, ProblemText, Secret } from "../components/Fields.tsx";
import { Page } from "../components/Page.tsx";
import { useToast } from "../components/Toasts.tsx";
import { Confirm, Dialog, Segments } from "../components/ui.tsx";
import { useStore, useSyncState, useToday, useView, useWorkspace } from "../context.tsx";
import { usePrefs, type Theme } from "../prefs.tsx";
import { download, fromJson, toCsv, toJson } from "../transfer.ts";
import { useLoaded, useSubmit } from "../useRequest.ts";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="settings-section">
      <h2>{title}</h2>
      <div>{children}</div>
    </section>
  );
}

function Setting({ label, hint, htmlFor, children }: { label: string; hint?: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="setting">
      <div>
        {htmlFor ? <label htmlFor={htmlFor}>{label}</label> : <span>{label}</span>}
        {hint && <p className="hint">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

export function SettingsPage() {
  const store = useStore();
  const { settings } = useView(store);
  const { t, f, lang, theme, setLang, setTheme } = usePrefs();
  const state = useSyncState();
  const set = (fields: Fields) => void store.run({ kind: "settings", id: SETTINGS_ID, set: fields });
  const capacities = [...new Set([settings.capacity, ...Array.from({ length: 24 }, (_, index) => (index + 1) * 30)])].sort((a, b) => a - b);
  const estimates = [...new Set([settings.defaultEstimate, 10, 15, 20, 30, 45, 60])].sort((a, b) => a - b);

  return (
    <Page title={t.settings.title}>
      <Section title={t.settings.day}>
        <Setting label={t.settings.capacity} hint={t.settings.capacityHint} htmlFor="capacity">
          <select id="capacity" className="input" value={settings.capacity} onChange={(event) => set({ capacity: Number(event.target.value) })}>
            {capacities.map((minutes) => (
              <option key={minutes} value={minutes}>
                {f.minutes(minutes)}
              </option>
            ))}
          </select>
        </Setting>
        <Setting label={t.settings.defaultEstimate} htmlFor="default-estimate">
          <select id="default-estimate" className="input" value={settings.defaultEstimate} onChange={(event) => set({ defaultEstimate: Number(event.target.value) })}>
            {estimates.map((minutes) => (
              <option key={minutes} value={minutes}>
                {f.minutes(minutes)}
              </option>
            ))}
          </select>
        </Setting>
        <Setting label={t.settings.weekStart} htmlFor="week-start">
          <select id="week-start" className="input" value={settings.weekStart} onChange={(event) => set({ weekStart: Number(event.target.value) })}>
            {[6, 0, 1].map((day) => (
              <option key={day} value={day}>
                {f.weekday(day)}
              </option>
            ))}
          </select>
        </Setting>
      </Section>

      <Section title={t.settings.look}>
        <Setting label={t.settings.language}>
          <Segments label={t.settings.language} value={lang} onChange={setLang} options={[{ value: "ar", label: <span lang="ar">العربية</span> }, { value: "en", label: <span lang="en">English</span> }]} />
        </Setting>
        <Setting label={t.settings.theme}>
          <Segments label={t.settings.theme} value={theme} onChange={setTheme} options={(["system", "light", "dark"] as Theme[]).map((value) => ({ value, label: t.settings.themes[value] }))} />
        </Setting>
      </Section>

      <Section title={t.settings.account}>
        {store.meta.account ? (
          <Account signedOut={state === "signed-out"} />
        ) : (
          <div className="stack">
            <p>{t.settings.noAccount}</p>
            <p className="row">
              <Link className="button" href="/sign-in">
                {t.auth.create}
              </Link>
              <Link className="button is-quiet" href="/sign-in?mode=sign-in">
                {t.auth.signIn}
              </Link>
            </p>
          </div>
        )}
      </Section>

      {store.meta.account && state !== "signed-out" && (
        <>
          <Section title={t.settings.devices}>
            <Devices />
          </Section>
          <Section title={t.settings.calendar}>
            <Calendar />
          </Section>
          <Section title={t.settings.keys}>
            <Keys />
          </Section>
        </>
      )}

      <Section title={t.settings.data}>
        <Transfer />
      </Section>
    </Page>
  );
}

function Account({ signedOut }: { signedOut: boolean }) {
  const workspace = useWorkspace();
  const { client, store } = workspace;
  const { t, f } = usePrefs();
  const [, navigate] = useLocation();
  const toast = useToast();
  const [dialog, setDialog] = useState<"leave" | "password" | "delete" | null>(null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const { busy, problem, submit, clear } = useSubmit();
  const close = () => {
    setDialog(null);
    setCurrent("");
    setNext("");
    clear();
  };
  const leave = async () => {
    await workspace.leave();
    navigate("/app");
  };

  const onPassword = (event: FormEvent) => {
    event.preventDefault();
    void submit(async () => {
      await client.call("POST", "/account/password", { current, next });
      close();
      toast({ text: t.settings.passwordChanged });
    });
  };
  const onDelete = (event: FormEvent) => {
    event.preventDefault();
    void submit(async () => {
      await client.call("POST", "/account/delete", { password: current });
      await leave();
      toast({ text: t.settings.deleted });
    });
  };

  return (
    <div className="stack">
      <p>
        {t.settings.signedInAs} <bdi>{store.meta.account!.email}</bdi>
      </p>
      <p className="row">
        {signedOut ? (
          <Link className="button" href="/sign-in">
            {t.sync.signIn}
          </Link>
        ) : (
          <button type="button" className="button is-quiet" onClick={() => setDialog("password")}>
            {t.settings.changePassword}
          </button>
        )}
        <button type="button" className="button is-quiet" onClick={() => setDialog("leave")}>
          {t.settings.signOut}
        </button>
        {!signedOut && (
          <button type="button" className="button is-quiet is-danger" onClick={() => setDialog("delete")}>
            {t.settings.deleteAccount}
          </button>
        )}
      </p>
      {dialog === "leave" && (
        <Confirm title={t.settings.signOutTitle} text={t.settings.signOutText} action={t.settings.signOut} onClose={close} onConfirm={() => void leave()}>
          {store.queue.size > 0 && <ProblemText>{t.settings.signOutUnsent(f.count(store.queue.size, t.count.changes))}</ProblemText>}
        </Confirm>
      )}
      {dialog === "password" && (
        <Dialog title={t.settings.changePassword} onClose={close}>
          <form className="stack" onSubmit={onPassword}>
            <PasswordField label={t.settings.currentPassword} value={current} onChange={setCurrent} />
            <PasswordField fresh label={t.auth.newPassword} hint={t.auth.passwordHint} value={next} onChange={setNext} />
            {problem && <ProblemText>{problem}</ProblemText>}
            <button type="submit" className="button" disabled={busy}>
              {t.settings.changePassword}
            </button>
          </form>
        </Dialog>
      )}
      {dialog === "delete" && (
        <Dialog title={t.settings.deleteTitle} onClose={close}>
          <form className="stack" onSubmit={onDelete}>
            <p>{t.settings.deleteText}</p>
            <PasswordField label={t.settings.currentPassword} value={current} onChange={setCurrent} />
            {problem && <ProblemText>{problem}</ProblemText>}
            <button type="submit" className="button is-danger" disabled={busy}>
              {t.settings.deleteButton}
            </button>
          </form>
        </Dialog>
      )}
    </div>
  );
}

function Devices() {
  const { client } = useWorkspace();
  const { t, f } = usePrefs();
  const { data, failed, reload } = useLoaded(() => client.call<{ id: string; device: string; current: boolean; lastSeenAt: string }[]>("GET", "/sessions"));
  const { problem, submit } = useSubmit();
  if (!data) return <p className="hint">{failed ? t.settings.needsConnection : "…"}</p>;
  return (
    <>
      <ul className="lines">
        {data.map((session) => (
          <li key={session.id}>
            <div>
              <bdi>{session.device}</bdi>
              <p className="hint">{session.current ? t.settings.thisDevice : t.settings.seen(f.instant(session.lastSeenAt))}</p>
            </div>
            {!session.current && (
              <button type="button" className="button is-quiet is-small" onClick={() => submit(async () => (await client.call("DELETE", `/sessions/${session.id}`), reload()))}>
                {t.settings.end}
              </button>
            )}
          </li>
        ))}
      </ul>
      {problem && <ProblemText>{problem}</ProblemText>}
    </>
  );
}

function Calendar() {
  const { client } = useWorkspace();
  const { t } = usePrefs();
  const toast = useToast();
  const { data, failed, reload } = useLoaded(() => client.call<{ active: boolean }>("GET", "/calendar"));
  const [url, setUrl] = useState<string | null>(null);
  const { busy, problem, submit } = useSubmit();
  if (!data) return <p className="hint">{failed ? t.settings.needsConnection : "…"}</p>;
  return (
    <div className="stack">
      <p>{t.settings.calendarText}</p>
      {url ? (
        <>
          <Secret value={url} />
          <p className="hint">{t.settings.calendarOnce}</p>
        </>
      ) : (
        data.active && <p className="hint">{t.settings.calendarActive}</p>
      )}
      <p className="row">
        <button type="button" className="button is-quiet" disabled={busy} onClick={() => submit(async () => (setUrl((await client.call<{ url: string }>("POST", "/calendar")).url), reload()))}>
          {data.active ? t.settings.calendarNew : t.settings.calendarMake}
        </button>
        {data.active && (
          <button
            type="button"
            className="button is-quiet is-danger"
            disabled={busy}
            onClick={() =>
              submit(async () => {
                await client.call("DELETE", "/calendar");
                setUrl(null);
                reload();
                toast({ text: t.settings.calendarStopped });
              })
            }
          >
            {t.settings.calendarStop}
          </button>
        )}
      </p>
      {problem && <ProblemText>{problem}</ProblemText>}
    </div>
  );
}

function Keys() {
  const { client } = useWorkspace();
  const { t, f } = usePrefs();
  const { data, failed, reload } = useLoaded(() => client.call<{ id: string; name: string; scope: "read" | "write"; lastUsedAt: string | null }[]>("GET", "/keys"));
  const [name, setName] = useState("");
  const [scope, setScope] = useState<"read" | "write">("write");
  const [secret, setSecret] = useState<string | null>(null);
  const { busy, problem, submit } = useSubmit();
  if (!data) return <p className="hint">{failed ? t.settings.needsConnection : "…"}</p>;
  const make = (event: FormEvent) => {
    event.preventDefault();
    void submit(async () => {
      setSecret((await client.call<{ key: string }>("POST", "/keys", { name: name.trim(), scope })).key);
      setName("");
      reload();
    });
  };
  return (
    <div className="stack">
      <p>
        {t.settings.keysText} <Link href="/docs">{t.settings.keysDocs}</Link>
      </p>
      {data.length > 0 && (
        <ul className="lines">
          {data.map((key) => (
            <li key={key.id}>
              <div>
                <bdi>{key.name}</bdi>
                <p className="hint">
                  {key.scope === "read" ? t.settings.read : t.settings.write} · {key.lastUsedAt ? t.settings.keyUsed(f.instant(key.lastUsedAt)) : t.settings.keyUnused}
                </p>
              </div>
              <button type="button" className="button is-quiet is-danger is-small" onClick={() => submit(async () => (await client.call("DELETE", `/keys/${key.id}`), reload()))}>
                {t.settings.keyRemove}
              </button>
            </li>
          ))}
        </ul>
      )}
      {secret && (
        <>
          <Secret value={secret} />
          <p className="hint">{t.settings.keyOnce}</p>
        </>
      )}
      <form className="inline-form" onSubmit={make}>
        <Field label={t.settings.keyName} required maxLength={60} value={name} onChange={(event) => setName(event.target.value)} />
        <div className="field">
          <span className="field-label">{t.settings.keyScope}</span>
          <Segments label={t.settings.keyScope} value={scope} onChange={(value) => setScope(value)} options={[{ value: "read", label: t.settings.read }, { value: "write", label: t.settings.write }]} />
        </div>
        <button type="submit" className="button is-quiet" disabled={busy}>
          {t.settings.keyMake}
        </button>
      </form>
      {problem && <ProblemText>{problem}</ProblemText>}
    </div>
  );
}

function Transfer() {
  const store = useStore();
  const { tasks, projects } = useView(store);
  const today = useToday();
  const { t, f } = usePrefs();
  const toast = useToast();
  const file = useRef<HTMLInputElement>(null);
  const [failed, setFailed] = useState(false);
  const read = async (chosen: File | undefined) => {
    if (!chosen) return;
    // The file may be gone by now, for example with the USB stick it was on.
    const changes = fromJson(await chosen.text().catch(() => ""));
    setFailed(!changes);
    if (!changes) return;
    const takeBack = store.run(...changes);
    toast({ text: t.settings.imported(f.count(changes.filter((change) => change.kind === "task").length, t.count.tasks)), action: { label: t.common.undo, run: takeBack } });
  };
  return (
    <div className="stack">
      <p className="row">
        <button type="button" className="button is-quiet" onClick={() => download(`nawl-${today}.json`, toJson(store.state.values()), "application/json")}>
          {t.settings.exportJson}
        </button>
        <button type="button" className="button is-quiet" onClick={() => download(`nawl-${today}.csv`, toCsv(tasks, projects, t.settings.columns), "text/csv")}>
          {t.settings.exportCsv}
        </button>
        <button type="button" className="button is-quiet" onClick={() => file.current!.click()}>
          {t.settings.import}
        </button>
      </p>
      <input
        ref={file}
        type="file"
        hidden
        accept=".json,application/json"
        onChange={async ({ target }) => {
          await read(target.files?.[0]);
          target.value = "";
        }}
      />
      {failed && <ProblemText>{t.settings.importFailed}</ProblemText>}
    </div>
  );
}
