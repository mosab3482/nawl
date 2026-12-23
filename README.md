<div align="center">

<img src="web/public/favicon.svg" width="72" alt="">

# Nawl · نَوْل

A task manager that weaves what you finish.

[![CI](https://github.com/mosab3482/nawl/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/mosab3482/nawl/actions/workflows/ci.yml) [![MIT License](https://img.shields.io/badge/license-MIT-a8152d)](LICENSE)

**[Open Nawl](https://nawl.onrender.com)** · [Run it](#try-it) · [Decisions](#decisions-and-what-they-cost) · [Code worth reading](#code-worth-reading) · [Authors](#authors) · [اقرأ بالعربية](README.ar.md)

</div>

![The home page: four tasks on a loom, above a cloth woven from finished ones](docs/images/home-en.webp)

Open the page and add a task. There is no account to create, and it keeps working on a plane. Each
task you finish becomes a band of cloth, in the pattern of its project. When you want your tasks on a
second device, add an email, and both devices weave the same cloth.

The [live copy](https://nawl.onrender.com) runs on a free plan and needs up to a minute to wake after a
quiet spell.

*Nawl* is Arabic for a loom. The whole interface works in Arabic and English, in light and dark, with
the mouse, the keyboard or a thumb.

Built with TypeScript, Node.js 24, Express 5, MongoDB, React 19 and Docker. More than 130 tests run on
every pull request, against a real database and in a real browser.

## Try it

You need Docker.

```bash
git clone https://github.com/mosab3482/nawl.git
cd nawl
docker compose up --build
```

Open <http://localhost:4100>. For something to look at right away, choose **Load the sample**: four
projects and five weeks of finished work, labelled as a sample and gone with one click.

To try an account, use any address you like. The message with the code arrives in a test inbox at
<http://localhost:8025>.

## Three things worth a look

### Two devices, one cloth

![A laptop and a phone show the same cloth. Below: the title changed on both devices, and the later change won](docs/images/devices-en.webp)

On the home page, cut the thread between two devices, change something on both sides and tie it again.
They end up with the same cloth, and the page says which change won and why. This is the sync code the
app uses, with the server running inside the page. The only thing that is pretended is the network.

The cloth doubles as a check. It is worked out from the tasks and never stored, so if two devices ever
disagreed about anything you finished, you would see it.

### Write it the way you say it

![“Send the report tomorrow 4pm #Studio ~45m” is read as a day, a time, a project and a duration](docs/images/today-en.webp)

The day, the time, the project, the duration and "every Monday" are read from the line itself. Arabic
is read the way people write it, so `بعد بكرة الساعة 4 العصر` works too. Every part shows what was
understood, and one click puts it back into the title.

### A day that can be full

Give tasks a duration and the bar shows what still fits. Urgent work comes first, and a task never comes
before one it waits for. When the day is too full, Nawl offers to move what does not fit to tomorrow.

## What else it does

- Projects with nine patterns and eight dyes, steps, tags, priorities, notes, repeating tasks and tasks that wait for others
- The next days on one page, with drag and drop between them, by mouse, touch or keyboard
- Undo and redo, changes to several tasks at once, a trash, and search over tasks and commands with <kbd>Ctrl</kbd> <kbd>K</kbd>
- The cloth as a picture to share, or as a list to read
- A history for each task: what changed, when, and on which device
- A private address that calendar apps can subscribe to
- A backup file that brings everything back, and a table for spreadsheets
- API keys, and [OpenAPI 3.1](server/src/api/openapi.ts) documentation at `/docs`, generated from the endpoints
- A list of signed-in devices, each of which can be signed out from the others

![The cloth page: twelve weeks of finished tasks, with totals by project and weekday](docs/images/cloth.webp)

## How a change travels

```mermaid
sequenceDiagram
    participant L as Laptop
    participant S as Server
    participant P as Phone
    L->>L: show it, store it and queue it
    Note over L: works the same without a connection
    L->>S: POST /sync with a batch and the last position seen
    S->>S: give the batch the next position in the log
    S->>S: merge each field, the later change wins
    S-->>L: what happened elsewhere
    S-)P: "something changed", no content
    P->>S: POST /sync
    S-->>P: the changes
    P->>P: merge with the same function
```

## Decisions, and what they cost

Nawl replaced a REST API whose confirmation emails led nowhere and whose task list always answered
with an error. The [design document](docs/specs/2026-12-23-nawl-design.md) lists what was wrong, how
each problem was confirmed, and the approaches that were turned down.

**The browser owns the tasks.** They live in IndexedDB, and the server is one more device to agree with.
Nothing ever waits for the network. The cost is that "save" can no longer mean "the server has it",
so the sidebar always says where your work is.

**Each field is merged on its own, and the later change wins.** Rename a task here and move it there, and
both survive. If both devices change the same note, the later version wins and the other one stays in
the history. A library for shared text editing would merge the two, for much more code than the
[88 lines](shared/merge.ts) this needs.

**The change log has no gaps.** A writer takes the next number, and a unique index makes sure that only
one can. A device that has seen number 7 will never miss a slow number 6. Writers to the same account
take turns, which is fine for one person's devices and would not be for a team of hundreds.

**Clocks are not trusted.** A phone that runs an hour fast would win every conflict. The server refuses
changes from the future and says what time it is, and the browser stamps them again.

**A stolen sign-in ends itself.** The refresh token changes with every use. If an old one comes back,
someone copied it, and that session ends for both. An access token that was already handed out still
works for up to five minutes.

**Node runs the TypeScript directly.** There is no build step for the server. `tsc` only checks types,
which means no enums or other syntax that needs compiling.

## Code worth reading

| Question | Where it is answered |
|---|---|
| Why do two devices always agree, whatever order the changes arrive in? | [`merge.ts`](shared/merge.ts), and the property tests at the top of [`shared.test.ts`](shared/shared.test.ts) |
| What if A waits for B on one device and B waits for A on another? | `resolveLinks` in [`plan.ts`](shared/plan.ts) |
| What if a repeating task is finished on two devices? | `nextRound` in [`actions.ts`](shared/actions.ts) |
| How are log positions given out without gaps and without transactions? | [`log.ts`](server/src/sync/log.ts) |
| What happens when the answer with the new refresh token is lost? | [`sessions.ts`](server/src/auth/sessions.ts) |
| How do the API, its validation and its documentation stay in step? | [`endpoint.ts`](server/src/api/endpoint.ts): one definition mounts, checks and documents a route |
| How does a sentence become a task in two languages? | [`quickAdd.ts`](shared/quickAdd.ts) |
| Where does the cloth come from? | [`cloth.ts`](shared/cloth.ts) for the threads, [`drawCloth.ts`](web/src/components/drawCloth.ts) for the pixels |

## What it does not do

There are no shared projects, comments, attachments or reminders. Two edits to the same note are not
merged into one. An account holds up to 20,000 tasks and projects, and the REST API reads all of them
for each request, which suits one person and not a company. There is no second factor for signing in.

## Working on it

Node 24 or later, and Docker for the database.

```bash
npm ci
npm run services:up     # a throwaway MongoDB on port 27217, in memory
npm run build           # the web app, once: the server delivers it
MONGO_URL=mongodb://127.0.0.1:27217/nawl npm run dev
```

The app is at <http://localhost:4100>. For the interface with hot reload, run `npm run dev:web` next to it
and open port 4101. Without a mail server, codes are printed in the terminal.

| Command | What it checks |
|---|---|
| `npm run typecheck` | Server, web and browser tests |
| `npm run test:unit` | Merge, plan, dates, quick add, cloth, and the offline store |
| `npm run test:api` | The API against MongoDB, each file with a database of its own |
| `npm run test:e2e` | The app in a browser, including offline use, two devices and accessibility |

The browser tests need `npx playwright install chromium` once, or `E2E_CHANNEL=chrome` to use the Chrome
you have.

```
shared/   what both sides must agree on: clock, merge, validation, plan, quick add, cloth
server/   Express, MongoDB, sign-in, the change log
web/      React, IndexedDB, the sync client, the service worker
e2e/      browser tests
```

## Putting it online

[`render.yaml`](render.yaml) runs it on Render with a free MongoDB Atlas cluster. Anywhere else, run the
[`Dockerfile`](Dockerfile) and set these:

| Variable | Why |
|---|---|
| `NODE_ENV=production` | Codes are never written to the log |
| `APP_SECRET` | Signs access tokens and codes: `openssl rand -hex 32` |
| `MONGO_URL` | Where accounts are kept |
| `PUBLIC_URL` | With `https`, the sign-in cookie is only sent over a secure connection. Render fills it in by itself |
| `SMTP_URL`, `MAIL_FROM` | Without them Nawl works, but nobody can create an account. Render's free plan blocks ports 465 and 587, so use a mail service that also listens on another one, such as 2525 |
| `TRUST_PROXY` | How many proxies stand in front, so that limits count visitors and not the proxy |

With `compose.yaml`, also set `MAIL_INBOX_URL=` to nothing, so that the app stops pointing to the test inbox.

## Authors

[Mosab Mohammed Alawad](https://github.com/mosab3482), with [Zaater](https://github.com/Zaa3ter).

The typefaces are [Rubik](https://github.com/googlefonts/rubik) and [Handjet](https://github.com/rosettatype/handjet),
under the SIL Open Font License. The code is under the [MIT License](LICENSE).
