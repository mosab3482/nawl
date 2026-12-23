import { Check, Minus } from "lucide-react";
import { startTransition, Suspense, useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { momentOf } from "../../../shared/actions.ts";
import { bandRows, clothRows, dayBorder, weave, type Row } from "../../../shared/cloth.ts";
import { Cloth } from "../components/Cloth.tsx";
import { LanguageButton } from "../components/LanguageButton.tsx";
import { Logo } from "../components/Logo.tsx";
import { usePageTitle } from "../components/Page.tsx";
import { ICON } from "../components/ui.tsx";
import { useReady, useStore } from "../context.tsx";
import { home } from "../i18n/home.ts";
import { usePrefs } from "../prefs.tsx";
import { sampleDone, sampleProjects } from "../sample.ts";
import { MemoryStorage } from "../store/storage.ts";
import { Store } from "../store/store.ts";
import { DayPlan } from "./home/DayPlan.tsx";
import { Devices } from "./home/Devices.tsx";
import { HeroLoom } from "./home/HeroLoom.tsx";
import { Playground } from "./home/Playground.tsx";
import "../styles/home.css";

const SOURCE = "https://github.com/mosab3482/nawl";
const LARGE = { width: 9, height: 8 };
const EDGE = { width: 10, height: 8 };

const PIECES: { key: "one" | "line" | "wide"; rows: Row[] }[] = [
  { key: "one", rows: bandRows({ dye: "madder", motif: "eye", shift: 0, wide: false }) },
  { key: "line", rows: dayBorder() },
  { key: "wide", rows: bandRows({ dye: "indigo", motif: "star", shift: 0, wide: true }) },
];

const REQUEST = (text: string) => `curl ${location.origin}/api/v1/tasks \\
  -H "Authorization: Bearer nawl_..." \\
  -H "Content-Type: application/json" \\
  -d '{ "text": "${text}" }'`;

function SignInLink() {
  useReady();
  const { t } = usePrefs();
  return useStore().meta.account ? null : <Link href="/sign-in?mode=sign-in">{t.auth.signIn}</Link>;
}

export function Home() {
  const { t, lang } = usePrefs();
  const copy = home[lang];
  usePageTitle(t.name);

  // The opening comes on the screen first. The demos below it follow in the next moment.
  const [rest, setRest] = useState(false);
  useEffect(() => startTransition(() => setRest(true)), []);

  return (
    <div className="home">
      <header className="home-header">
        <Logo />
        <nav aria-label={t.nav.label}>
          <LanguageButton />
          <Suspense>
            <SignInLink />
          </Suspense>
        </nav>
      </header>
      <main>
        <section className="hero">
          <div className="hero-text">
            <h1 className="display">{copy.title}</h1>
            <p>{copy.intro}</p>
            <p className="hero-actions">
              <Link className="button" href="/app">
                {copy.open}
              </Link>
              <span>{copy.free}</span>
            </p>
          </div>
          <HeroLoom />
        </section>

        {rest && <Below />}
      </main>
      {rest && <Footer />}
    </div>
  );
}

/** Everything below the opening. */
function Below() {
  const { lang } = usePrefs();
  const copy = home[lang];
  const edge = useMemo(() => {
    const memory = new Store(new MemoryStorage());
    memory.run(...sampleProjects("en"), ...sampleDone("en", momentOf().today, 8));
    return clothRows(weave(memory.view.tasks, memory.view.projects)).slice(0, 44);
  }, []);
  const mark = (value: boolean) => (
    <td>
      {value ? <Check {...ICON} strokeWidth={2.5} /> : <Minus {...ICON} />}
      <span className="hidden">{value ? copy.account.yes : copy.account.no}</span>
    </td>
  );

  return (
    <>
      <section className="band is-ground">
        <div className="lead">
          <h2 className="display">{copy.devices.title}</h2>
          <p>{copy.devices.text}</p>
        </div>
        <Devices />
      </section>

      <section className="band is-weld">
        <div className="lead">
          <h2 className="display">{copy.write.title}</h2>
          <p>{copy.write.text}</p>
        </div>
        <Playground key={lang} />
      </section>

      <section className="band is-ground is-split">
        <div className="lead">
          <h2 className="display">{copy.day.title}</h2>
          <p>{copy.day.text}</p>
        </div>
        <DayPlan />
      </section>

      <section className="band is-indigo">
        <h2 className="display">{copy.read.title}</h2>
        <dl className="reading">
          {PIECES.map(({ key, rows }) => (
            <div key={key}>
              <Cloth rows={rows} cell={LARGE} seed={key} />
              <dt>{copy.read[key][0]}</dt>
              <dd>{copy.read[key][1]}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="band is-ground is-split">
        <div className="lead">
          <h2 className="display">{copy.account.title}</h2>
          <p>{copy.account.text}</p>
        </div>
        <table>
          <thead>
            <tr>
              <td />
              <th scope="col">{copy.account.without}</th>
              <th scope="col">{copy.account.with}</th>
            </tr>
          </thead>
          <tbody>
            {copy.account.rows.map(([feature, without, withAccount]) => (
              <tr key={feature}>
                <th scope="row">{feature}</th>
                {mark(without)}
                {mark(withAccount)}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="band is-ink">
        <h2 className="display">{copy.developers.title}</h2>
        <div className="developers">
          <dl>
            {copy.developers.points.map(([title, text]) => (
              <div key={title}>
                <dt>{title}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
          <figure>
            <figcaption>{copy.developers.sample}</figcaption>
            <pre dir="ltr" tabIndex={0}>
              <code>{REQUEST("Send the report tomorrow 4pm #work")}</code>
            </pre>
            <p>
              <Link href="/docs">{copy.developers.docs}</Link>
              <a href={SOURCE}>{copy.developers.source}</a>
            </p>
          </figure>
        </div>
      </section>

      <section className="end">
        <Cloth rows={edge} cell={EDGE} seed="edge" />
        <div className="warp" aria-hidden="true" />
        <h2 className="display">{copy.end.title}</h2>
        <p>{copy.end.text}</p>
        <Link className="button" href="/app">
          {copy.open}
        </Link>
      </section>
    </>
  );
}

function Footer() {
  const { lang } = usePrefs();
  const copy = home[lang];
  return (
    <footer className="home-footer">
      <p>
        {copy.footer.made} <a href="https://github.com/mosab3482">Mosab Mohammed Alawad</a>, {copy.footer.with} <a href="https://github.com/Zaa3ter">Zaater</a>
      </p>
      <p>
        <a href={`${SOURCE}/blob/master/LICENSE`}>{copy.footer.license}</a>
        <Link href="/docs">{copy.footer.docs}</Link>
        <span>{copy.footer.fonts}</span>
      </p>
    </footer>
  );
}
