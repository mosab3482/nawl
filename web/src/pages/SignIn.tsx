import { useMemo, useState, type FormEvent } from "react";
import { Link, useLocation, useSearchParams } from "wouter";
import { momentOf } from "../../../shared/actions.ts";
import { clothRows, weave } from "../../../shared/cloth.ts";
import { Cloth } from "../components/Cloth.tsx";
import { Field, PasswordField, ProblemText } from "../components/Fields.tsx";
import { LanguageButton } from "../components/LanguageButton.tsx";
import { Logo } from "../components/Logo.tsx";
import { usePageTitle } from "../components/Page.tsx";
import { useToast } from "../components/Toasts.tsx";
import { useWorkspace, useReady } from "../context.tsx";
import { usePrefs } from "../prefs.tsx";
import { sampleDone, sampleProjects } from "../sample.ts";
import type { Account } from "../store/storage.ts";
import { MemoryStorage } from "../store/storage.ts";
import { Store } from "../store/store.ts";
import { useLoaded, useSubmit } from "../useRequest.ts";

type Mode = "create" | "sign-in" | "reset";
const CELL = { width: 8, height: 7 };

export function SignIn() {
  useReady();
  const workspace = useWorkspace();
  const { client } = workspace;
  const { t, lang } = usePrefs();
  const [, navigate] = useLocation();
  const [params] = useSearchParams();
  const toast = useToast();
  const { data: server } = useLoaded(() => client.meta());
  const { busy, problem, submit, clear } = useSubmit();
  const [mode, setMode] = useState<Mode>(params.get("mode") === "sign-in" || workspace.store.meta.account ? "sign-in" : "create");
  const [email, setEmail] = useState(workspace.store.meta.account?.email ?? "");
  const [password, setPassword] = useState("");
  const [ticket, setTicket] = useState<string | null>(null);
  const [code, setCode] = useState("");

  const title = mode === "create" ? t.auth.create : mode === "sign-in" ? t.auth.signIn : t.auth.reset;
  usePageTitle(title);

  const change = (next: Mode) => {
    setMode(next);
    setTicket(null);
    setCode("");
    setPassword("");
    clear();
  };
  const enter = async (account: Account) => {
    await workspace.enter(account);
    toast({ text: t.auth.welcome(account.email) });
    navigate("/app", { replace: true });
  };
  const ask = async () => setTicket((mode === "create" ? await client.register(email, password, lang) : await client.askReset(email, lang)).ticket);
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void submit(async () => {
      if (mode === "sign-in") await enter(await client.signIn(email, password));
      else if (!ticket) await ask();
      else if (mode === "create") await enter(await client.confirmRegistration(ticket, code));
      else await enter(await client.confirmReset(ticket, code, password));
    });
  };

  const noMail = server?.mail === false && mode !== "sign-in";
  return (
    <div className="sign-in">
      <main>
        <header>
          <Link href="/" aria-label={t.nav.home}>
            <Logo />
          </Link>
          <LanguageButton />
        </header>
        <form onSubmit={onSubmit}>
          <h1 className="display">{title}</h1>
          <p>{ticket ? t.auth.codeSent(email) : mode === "create" ? t.auth.createIntro : mode === "sign-in" ? t.auth.signInIntro : t.auth.resetIntro}</p>
          {noMail ? (
            <ProblemText>{t.auth.noMail}</ProblemText>
          ) : ticket ? (
            <>
              {server?.inboxUrl && (
                <p className="notice">
                  <span>{t.auth.testServer}</span>
                  <a href={server.inboxUrl} target="_blank" rel="noreferrer">
                    {t.auth.openInbox}
                  </a>
                </p>
              )}
              <Field label={t.auth.code} hint={t.auth.codeHint} className="input is-code" required autoFocus dir="ltr" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9٠-٩]{6}" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660)).replace(/\D/g, ""))} />
              {mode === "reset" && <PasswordField fresh label={t.auth.newPassword} hint={t.auth.passwordHint} value={password} onChange={setPassword} />}
            </>
          ) : (
            <>
              <Field label={t.auth.email} type="email" required dir="ltr" autoComplete="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} />
              {mode !== "reset" && <PasswordField key={mode} fresh={mode === "create"} label={t.auth.password} {...(mode === "create" ? { hint: t.auth.passwordHint } : {})} value={password} onChange={setPassword} />}
            </>
          )}
          {problem && <ProblemText>{problem}</ProblemText>}
          {!noMail && (
            <button type="submit" className="button" disabled={busy}>
              {ticket ? t.auth.submitCode : mode === "create" ? t.auth.submitCreate : mode === "sign-in" ? t.auth.submitSignIn : t.auth.submitReset}
            </button>
          )}
          <p className="sign-in-links">
            {ticket && (
              <>
                <button type="button" className="text-button" disabled={busy} onClick={() => (setTicket(null), setCode(""), clear())}>
                  {t.auth.back}
                </button>
                {/* A reset asks for the new password on this screen, so only the address is needed again. */}
                <button type="button" className="text-button" disabled={busy} onClick={() => (setCode(""), void submit(ask))}>
                  {t.auth.another}
                </button>
              </>
            )}
            {!ticket && mode !== "sign-in" && (
              <button type="button" className="text-button" onClick={() => change("sign-in")}>
                {t.auth.haveAccount}
              </button>
            )}
            {!ticket && mode === "sign-in" && (
              <>
                <button type="button" className="text-button" onClick={() => change("create")}>
                  {t.auth.noAccount}
                </button>
                <button type="button" className="text-button" onClick={() => change("reset")}>
                  {t.auth.reset}
                </button>
              </>
            )}
            {!ticket && <Link href="/app">{t.auth.continueWithout}</Link>}
          </p>
        </form>
      </main>
      <Backdrop />
    </div>
  );
}

/** The sample cloth, large. Purely something to look at. */
function Backdrop() {
  const rows = useMemo(() => {
    const store = new Store(new MemoryStorage());
    store.run(...sampleProjects("en"), ...sampleDone("en", momentOf().today));
    return clothRows(weave(store.view.tasks, store.view.projects)).slice(0, 220);
  }, []);
  return (
    <div className="sign-in-cloth">
      <Cloth rows={rows} cell={CELL} seed="door" />
    </div>
  );
}
