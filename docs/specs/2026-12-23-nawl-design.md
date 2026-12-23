# Nawl: design

23 December 2026

## Why

The repository held Tasky API, a REST backend for tasks with registration by email. It had no
interface, and running it showed that several of the features in its README did not work. This document
lists what was wrong, what replaced it, and which other ways were turned down.

## What was wrong

"Run" means that the original server was started against an empty database and the request was sent.
"Read" means that the problem is visible in the code but was not tried.

| Problem | Confirmed by |
|---|---|
| The link in the verification email leads to a 404, so nobody can confirm an address | Run |
| `GET /tasks` always answers 500 | Run |
| `PATCH /tasks/:id` accepts `userId`, so a task can be moved into someone else's account | Run |
| "Forgot password" says whether an address has an account | Run |
| The six-digit code can be guessed without limit. The right one was still accepted after 43 wrong ones | Run |
| A password-reset token works more than once | Run |
| An id that is not an ObjectId answers 500 | Run |
| Broken JSON answers with an HTML page that contains a stack trace | Run |
| `npm audit`: 13 known vulnerabilities, 4 of them critical | Run |
| The code comes from `Math.random` | Read |
| Refresh tokens are stored as plain text | Read |
| There is one session per user, and the check accepts any session of that user | Read |
| Changing the password leaves other devices signed in | Read |
| The container runs as root, on MongoDB 4.4, which no longer gets updates | Read |
| `.gitignore` ignored itself | Read |

## Goals

- A task manager that a person would choose to use, in Arabic and English equally.
- Everything works without a connection and without an account. The account adds other devices.
- Two devices that worked apart end up the same, and this can be shown, not only claimed.
- An API that scripts can use, with documentation that cannot drift from the code.

Not goals: shared projects, comments, attachments, native apps.

## The idea

*Nawl* (نَوْل) is Arabic for a loom. Each finished task becomes a band of cloth. The project gives the
band its pattern and dye, and the task's id decides where the pattern starts. The cloth is worked out
from the tasks and never stored, so two devices with the same tasks draw the same cloth, thread by
thread. A person sees a record of their work. A programmer sees a checksum of the sync.

## Architecture

```mermaid
flowchart LR
    subgraph Browser
      UI[React] --> S[Store]
      S --> I[(IndexedDB)]
      S --> Q[Queue of changes]
    end
    subgraph Server
      A[Express] --> L[(Change log)]
      L --> E[(Current state)]
      H[Live connections]
    end
    Q -- "POST /sync" --> A
    H -- "something changed" --> Q
    R[Scripts] -- "REST + API key" --> A
```

`shared/` holds everything both sides must agree on: the clock, the merge, validation, repeating
tasks, the day plan, quick add and the cloth. The browser and the server import the same files.

### A change

A change names a task, the fields it sets, and a time from a hybrid logical clock. Merging looks at each
field on its own: the later change wins. Tags and "waits for" links are stored as one field per member,
so adding a tag on one device and removing another on a second device both survive.

### Sending changes

1. The browser applies a change at once and stores it with a queue entry in one IndexedDB transaction.
2. The queue is sent in batches. Each batch has an id chosen by the browser, so a batch that is sent
   twice because the answer was lost is stored once.
3. The server gives each batch the next position in the log of that account. A unique index lets only one
   writer have a position, and the others try again. Positions therefore have no gaps, and a device that
   has seen position 7 cannot miss a slow writer that appears at 6 later.
4. Other devices get a nudge over server-sent events and fetch what is new. The nudge has no content.

### Cases that need a rule

- **Two devices each add half of a circle**, A waits for B and B waits for A. Links are taken from oldest to
  newest and the one that closes the circle is ignored, on every device.
- **A repeating task is finished on two devices.** The id of the next round is derived from the
  task and the day, so both create the same one. Its values carry the oldest possible time, so an edit
  that somebody made always wins over them.
- **A device whose clock is wrong.** The server refuses changes from more than two minutes in the future
  and sends its own time. The browser corrects itself, stamps the changes again and sends them.
- **Delete forever.** The entity is replaced with a mark, and its old values are removed from the log too.

## Signing in

- The access token lasts five minutes and lives in memory. The refresh token lives in an `HttpOnly`,
  `SameSite=Strict` cookie and is replaced each time it is used. The one before it keeps working until the
  new one has been seen, because the answer may be lost on a poor connection. An older one ends the
  session.
- Codes come from `crypto.randomInt`, are stored as a keyed hash, last ten minutes and allow five
  attempts. A code only fits the browser that asked for it. Without this rule, someone could register
  your address with their password and wait for you to type the code.
- Passwords use scrypt. Registration, sign-in and reset give the same answer, and do the same work,
  whether or not the address is known.
- An API key can read or change tasks and projects. It cannot reach the account.

## Other ways that were turned down

| Instead of | Why not |
|---|---|
| A CRDT library such as Yjs or Automerge | Made for text that several people edit at once. For small records with separate fields, a clock and a merge module of 88 lines are enough and can be read in one sitting. The cost: two edits to the same note do not merge, the later one wins. The history keeps the other |
| "Last request wins" over REST | Loses changes as soon as two devices were offline |
| WebSockets | The connection only has to say "something changed", in one direction. Server-sent events do that over plain HTTP |
| MongoDB transactions for the log | They need a replica set, which makes `docker compose up` harder. A unique index is enough |
| Mongoose | The schemas already exist in zod and TypeScript. A third description would only drift |
| A component library | The interface should look like this product |

## Design rules

- The only decoration is cloth, and all of it is real: every band on screen is a task, a sample task or
  a pattern that can be chosen.
- One display typeface, Handjet, whose letters are built from cells like the cloth. Everything else is
  set in Rubik, which draws Arabic and Latin with the same care.
- Colour means a project. Late, high priority and selected are also written or marked with a sign.
- Arabic is not a mirrored translation. Quick add reads Arabic the way people write it ("بعد بكرة الساعة
  4 العصر"), and names are kept as they were typed.
- Every action works with the keyboard. All of them can be undone, except deleting forever, which asks first.
- Motion stops for people who asked for less.

## How it is checked

- Properties, with fast-check: any order of any changes gives the same state, and applying a change twice
  does nothing.
- The API tests run against a real MongoDB, each file with a database of its own.
- The browser tests drive two separate browsers through one account, offline and back, and compare the
  cloth. Every page is checked with axe in both languages, light and dark, at 360 and 1280 pixels.
