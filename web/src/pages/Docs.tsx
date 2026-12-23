import { Check, Copy } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { LanguageButton } from "../components/LanguageButton.tsx";
import { Logo } from "../components/Logo.tsx";
import { usePageTitle } from "../components/Page.tsx";
import { IconButton } from "../components/ui.tsx";
import { docs } from "../i18n/docs.ts";
import { curlOf, problemsOf, sampleOf, typeOf, type OpenApi, type Operation, type Schema } from "../openapi.ts";
import { usePrefs } from "../prefs.tsx";
import "../styles/docs.css";

const SPEC = "/api/v1/openapi.json";
const PROBLEM = `HTTP/1.1 422 Unprocessable Entity
Content-Type: application/problem+json

{
  "title": "The body is not valid.",
  "status": 422,
  "code": "invalid_input",
  "errors": [
    { "field": "due", "message": "must be a real day, like 2026-05-31" }
  ]
}`;

interface Entry {
  method: string;
  path: string;
  operation: Operation;
}

export function Docs() {
  const { lang, t } = usePrefs();
  const copy = docs[lang];
  const [spec, setSpec] = useState<OpenApi | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  usePageTitle(copy.title);

  useEffect(() => {
    const abort = new AbortController();
    setFailed(false);
    fetch(SPEC, { signal: abort.signal })
      .then(async (response) => (response.ok ? setSpec((await response.json()) as OpenApi) : setFailed(true)))
      .catch(() => abort.signal.aborted || setFailed(true));
    return () => abort.abort();
  }, [attempt]);

  // The address may name an endpoint that was not on the page yet when the browser looked for it.
  useEffect(() => {
    if (spec && location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, [spec]);

  const groups = useMemo(() => {
    const byTag = new Map<string, Entry[]>();
    for (const [path, methods] of Object.entries(spec?.paths ?? {})) {
      for (const [method, operation] of Object.entries(methods)) byTag.set(operation.tags[0]!, [...(byTag.get(operation.tags[0]!) ?? []), { method, path, operation }]);
    }
    return [...byTag];
  }, [spec]);
  const server = spec?.servers[0]?.url ?? `${location.origin}/api/v1`;

  return (
    <div className="docs">
      <header>
        <Link href="/" title={copy.home}>
          <Logo />
        </Link>
        <nav aria-label={t.nav.label}>
          <LanguageButton />
          <Link href="/app">{copy.app}</Link>
        </nav>
      </header>
      <nav className="docs-index" aria-label={copy.index}>
        <a href="#start">{copy.start.title}</a>
        <a href="#errors">{copy.errors.title}</a>
        {groups.map(([tag, entries]) => (
          <section key={tag}>
            <h2>{copy.groups[tag] ?? tag}</h2>
            {entries.map(({ operation }) => (
              <a key={operation.operationId} href={`#${operation.operationId}`} lang="en" dir="ltr">
                {operation.summary}
              </a>
            ))}
          </section>
        ))}
      </nav>
      <main>
        <h1 className="display">{copy.title}</h1>
        <p className="docs-intro">{copy.intro}</p>
        <p>
          <a href={SPEC}>{copy.file}</a>
        </p>

        <section id="start" className="docs-part">
          <div>
            <h2>{copy.start.title}</h2>
            <ol>
              {copy.start.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <p>
              <Link href="/app/settings">{copy.start.settings}</Link>
            </p>
          </div>
          <Code label={copy.request}>{`curl ${server}/tasks \\\n  -H "Authorization: Bearer nawl_..." \\\n  -H "Content-Type: application/json" \\\n  -d '{ "text": "Send the report tomorrow 4pm #work" }'`}</Code>
        </section>

        <section id="errors" className="docs-part">
          <div>
            <h2>{copy.errors.title}</h2>
            <p>{copy.errors.text}</p>
            <dl className="docs-errors">
              {copy.errors.common.map(([status, codes, text]) => (
                <div key={status}>
                  <dt>
                    <code>{status}</code>
                  </dt>
                  <dd>
                    {text}
                    <code dir="ltr">{codes}</code>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
          <Code label={copy.answer}>{PROBLEM}</Code>
        </section>

        {!spec && (
          <p role="status" className="docs-state">
            {failed ? copy.failed : copy.loading}{" "}
            {failed && (
              <button type="button" className="text-button" onClick={() => setAttempt(attempt + 1)}>
                {copy.retry}
              </button>
            )}
          </p>
        )}
        {groups.map(([tag, entries]) => (
          <section key={tag} className="docs-group">
            <h2 className="display">{copy.groups[tag] ?? tag}</h2>
            {entries.map((entry) => (
              <Endpoint key={entry.operation.operationId} {...entry} server={server} />
            ))}
          </section>
        ))}
      </main>
    </div>
  );
}

function Endpoint({ method, path, operation, server }: Entry & { server: string }) {
  const { lang } = usePrefs();
  const copy = docs[lang];
  const [status, answer] = Object.entries(operation.responses).find(([code]) => code !== "default")!;
  const schema = answer.content?.["application/json"]?.schema;
  const body = operation.requestBody?.content["application/json"].schema;
  const access = operation.security.length === 0 ? copy.access.public : operation.security.some((way) => "apiKey" in way) ? copy.access.data : copy.access.account;
  const parameters = (where: "path" | "query") => (operation.parameters ?? []).filter((parameter) => parameter.in === where);
  const problems = problemsOf(operation);
  return (
    <article id={operation.operationId} className="docs-part">
      <div>
        <h3 lang="en" dir="ltr">
          <a href={`#${operation.operationId}`}>{operation.summary}</a>
        </h3>
        <p className="docs-route" dir="ltr">
          <code>
            <strong>{method.toUpperCase()}</strong> {path}
          </code>
        </p>
        <p className="hint">{access}</p>
        {operation.description && (
          <p lang="en" dir="ltr">
            {operation.description}
          </p>
        )}
        {(["path", "query"] as const).map(
          (where) =>
            parameters(where).length > 0 && (
              <Fields key={where} title={copy[where]}>
                {parameters(where).map((parameter) => (
                  <Row key={parameter.name} name={parameter.name} required={parameter.required} schema={parameter.schema} />
                ))}
              </Fields>
            ),
        )}
        {body?.anyOf ? (
          <>
            <h4>{copy.either}</h4>
            {body.anyOf.map((option, index) => (
              <SchemaFields key={index} schema={option} />
            ))}
          </>
        ) : (
          body && <SchemaFields title={copy.body} schema={body} />
        )}
        {problems.length > 0 && (
          <>
            <h4>{copy.problems}</h4>
            <ul className="docs-problems" lang="en" dir="ltr">
              {problems.map(([code, text]) => (
                <li key={code}>
                  <code>{code}</code> {text}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      <div className="docs-examples">
        <Code label={copy.request}>{curlOf(server, method, path, operation)}</Code>
        {schema ? <Code label={`${copy.answer} ${status}`}>{JSON.stringify(sampleOf(schema), null, 2)}</Code> : <p className="hint">{status === "204" ? copy.empty : <bdi>{answer.description}</bdi>}</p>}
      </div>
    </article>
  );
}

function SchemaFields({ title, schema }: { title?: string; schema: Schema }) {
  return (
    <Fields title={title}>
      {Object.entries(schema.properties ?? {}).map(([name, field]) => (
        <Row key={name} name={name} required={schema.required?.includes(name) ?? false} schema={field} />
      ))}
    </Fields>
  );
}

const Fields = ({ title, children }: { title?: string | undefined; children: ReactNode }) => (
  <>
    {title && <h4>{title}</h4>}
    <dl className="docs-fields" dir="ltr">
      {children}
    </dl>
  </>
);

function Row({ name, required, schema }: { name: string; required: boolean; schema: Schema }) {
  const { lang } = usePrefs();
  return (
    <div>
      <dt>
        <code>{name}</code>
      </dt>
      <dd lang="en">
        {typeOf(schema)}
        {schema.default !== undefined && `, ${JSON.stringify(schema.default)} if left out`}
        {required && (
          <em lang={lang}>
            <bdi>{docs[lang].required}</bdi>
          </em>
        )}
        {schema.description && <span>{schema.description}</span>}
      </dd>
    </div>
  );
}

function Code({ label, children }: { label: string; children: string }) {
  const { t } = usePrefs();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1_500);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <figure className="code">
      <figcaption>
        {label}
        <IconButton label={copied ? t.settings.copied : t.settings.copy} onClick={() => void navigator.clipboard.writeText(children).then(() => setCopied(true))}>
          {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
        </IconButton>
      </figcaption>
      <pre dir="ltr" tabIndex={0}>
        <code>{children}</code>
      </pre>
    </figure>
  );
}
