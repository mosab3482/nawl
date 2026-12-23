import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { cookieOf, PASSWORD, startServer } from "./helpers.ts";

const server = await startServer();
const { call, code, signUp } = server;

describe("creating an account", { concurrency: true }, () => {
  test("a code from the email creates it and signs in", async () => {
    const email = "New.Person@Example.com";
    const asked = await call("POST", "/auth/register", { body: { email, password: PASSWORD, language: "ar" } });
    assert.equal(asked.status, 202);
    const confirmed = await call("POST", "/auth/register/confirm", { body: { ticket: asked.body.ticket, code: await code("new.person@example.com") } });
    assert.equal(confirmed.status, 201);
    assert.equal(confirmed.body.account.email, "new.person@example.com");
    assert.match(confirmed.headers.getSetCookie()[0]!, /HttpOnly; SameSite=Strict/);
    assert.equal((await call("GET", "/tasks", { token: confirmed.body.accessToken })).status, 200);
  });

  test("a known address gets the same answer, and its owner gets a note", async () => {
    const { email } = await signUp();
    const again = await call("POST", "/auth/register", { body: { email, password: PASSWORD } });
    assert.equal(again.status, 202);
    assert.equal(typeof again.body.ticket, "string");
    while (!server.mails.some((mail) => mail.to === email)) await new Promise((resolve) => setTimeout(resolve, 10));
    assert.match(server.mails.find((mail) => mail.to === email)!.subject, /already have/);
  });

  test("a code only fits the browser that asked for it", async () => {
    const email = "victim@example.com";
    const mine = await call("POST", "/auth/register", { body: { email, password: PASSWORD } });
    const myCode = await code(email);
    await call("POST", "/auth/register", { body: { email, password: "chosen by someone else" } });
    const theirCode = await code(email);
    assert.equal((await call("POST", "/auth/register/confirm", { body: { ticket: mine.body.ticket, code: theirCode } })).status, theirCode === myCode ? 201 : 400);
    assert.equal((await call("POST", "/auth/register/confirm", { body: { ticket: mine.body.ticket, code: myCode } })).status, 201);
    assert.equal((await call("POST", "/auth/login", { body: { email, password: PASSWORD } })).status, 200);
  });

  test("fifty guesses at the same moment count as fifty", async () => {
    const email = "guess@example.com";
    const { body } = await call("POST", "/auth/register", { body: { email, password: PASSWORD } });
    const right = await code(email);
    const guesses = Array.from({ length: 50 }, (_, index) => String((Number(right) + index + 1) % 1_000_000).padStart(6, "0"));
    const answers = await Promise.all(guesses.map((guess) => call("POST", "/auth/register/confirm", { body: { ticket: body.ticket, code: guess } })));
    assert.ok(answers.every((answer) => answer.status === 400));
    assert.equal((await call("POST", "/auth/register/confirm", { body: { ticket: body.ticket, code: right } })).status, 400);
  });

  test("a code works once, even when it is sent twice at the same moment", async () => {
    const email = "twice@example.com";
    const { body } = await call("POST", "/auth/register", { body: { email, password: PASSWORD } });
    const right = await code(email);
    const answers = await Promise.all([1, 2, 3].map(() => call("POST", "/auth/register/confirm", { body: { ticket: body.ticket, code: right } })));
    assert.deepEqual(answers.map((answer) => answer.status).sort(), [201, 400, 400]);
  });

  test("one address gets five messages an hour at most", async () => {
    const email = "flood@example.com";
    for (let index = 0; index < 8; index++) assert.equal((await call("POST", "/auth/register", { body: { email, password: PASSWORD } })).status, 202);
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(server.mails.filter((mail) => mail.to === email).length, 5);
  });

  test("a weak password or a broken address is explained", async () => {
    const { status, body } = await call("POST", "/auth/register", { body: { email: "nope", password: "short" } });
    assert.equal(status, 422);
    assert.deepEqual(body.errors.map((error: { field: string }) => error.field), ["email", "password"]);
  });
});

describe("signing in", { concurrency: true }, () => {
  test("a wrong password and an unknown address look the same", async () => {
    const { email } = await signUp();
    const wrong = await call("POST", "/auth/login", { body: { email, password: "not the password" } });
    const unknown = await call("POST", "/auth/login", { body: { email: "nobody@example.com", password: "not the password" } });
    assert.equal(wrong.status, 401);
    assert.deepEqual(wrong.body, unknown.body);
  });

  test("a reset does not reveal who has an account, and signs out every device", async () => {
    const account = await signUp();
    const unknown = await call("POST", "/auth/reset", { body: { email: "nobody@example.com" } });
    const { status, body } = await call("POST", "/auth/reset", { body: { email: account.email } });
    assert.deepEqual([unknown.status, status], [202, 202]);
    assert.equal(unknown.body.ticket.length, body.ticket.length);
    const tickets = server.services.database.tickets;
    assert.ok(await tickets.findOne({ _id: unknown.body.ticket }), "both addresses cost the same work, so the time taken says nothing either");

    const right = await code(account.email);
    const change = { ticket: body.ticket, code: right, password: "a brand new password" };
    assert.equal((await call("POST", "/auth/reset/confirm", { body: change })).status, 200);
    assert.equal((await call("POST", "/auth/reset/confirm", { body: change })).status, 400, "a code works once");
    assert.equal((await call("POST", "/auth/refresh", { cookie: account.cookie })).status, 401);
    assert.equal((await call("POST", "/auth/login", { body: { email: account.email, password: PASSWORD } })).status, 401);
    assert.equal((await call("POST", "/auth/login", { body: { email: account.email, password: change.password } })).status, 200);
    assert.equal(server.mails.some((mail) => mail.to === "nobody@example.com"), false);
  });
});

describe("staying signed in", { concurrency: true }, () => {
  test("the refresh token is replaced each time", async () => {
    const { cookie } = await signUp();
    const first = await call("POST", "/auth/refresh", { cookie });
    assert.equal(first.status, 200);
    assert.notEqual(cookieOf(first), cookie);
    assert.equal((await call("POST", "/auth/refresh", { cookie: cookieOf(first) })).status, 200);
  });

  test("losing an answer on a bad connection does not sign you out", async () => {
    const { cookie } = await signUp();
    await call("POST", "/auth/refresh", { cookie }); // The new cookie never arrives.
    const retry = await call("POST", "/auth/refresh", { cookie });
    assert.equal(retry.status, 200);
    assert.equal((await call("POST", "/auth/refresh", { cookie: cookieOf(retry) })).status, 200);
  });

  test("a copied token ends the session for the thief and the owner", async () => {
    const { cookie: stolen } = await signUp();
    const second = cookieOf(await call("POST", "/auth/refresh", { cookie: stolen }));
    const third = cookieOf(await call("POST", "/auth/refresh", { cookie: second }));
    assert.equal((await call("POST", "/auth/refresh", { cookie: stolen })).status, 401);
    assert.equal((await call("POST", "/auth/refresh", { cookie: third })).status, 401);
  });

  test("signing out ends this device only", async () => {
    const account = await signUp();
    const other = cookieOf(await call("POST", "/auth/login", { body: { email: account.email, password: PASSWORD } }));
    assert.equal((await call("POST", "/auth/logout", { cookie: account.cookie })).status, 204);
    assert.equal((await call("POST", "/auth/refresh", { cookie: account.cookie })).status, 401);
    assert.equal((await call("POST", "/auth/refresh", { cookie: other })).status, 200);
  });

  test("another device can be signed out, but not one of another person", async () => {
    const [account, stranger] = await Promise.all([signUp(), signUp()]);
    const phone = await call("POST", "/auth/login", { body: { email: account.email, password: PASSWORD }, headers: { "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0) Safari/604.1" } });
    const list = await call("GET", "/sessions", { token: account.token });
    const target = list.body.find((session: { current: boolean }) => !session.current);
    assert.equal(target.device, "Safari · iPhone");
    assert.equal((await call("DELETE", `/sessions/${target.id}`, { token: stranger.token })).status, 404);
    assert.equal((await call("DELETE", `/sessions/${target.id}`, { token: account.token })).status, 204);
    assert.equal((await call("POST", "/auth/refresh", { cookie: cookieOf(phone) })).status, 401);
  });
});

describe("the account", { concurrency: true }, () => {
  test("changing the password needs the current one and signs out the others", async () => {
    const account = await signUp();
    const other = cookieOf(await call("POST", "/auth/login", { body: { email: account.email, password: PASSWORD } }));
    const next = "another good password";
    assert.equal((await call("POST", "/account/password", { token: account.token, body: { current: "wrong", next } })).status, 403);
    assert.equal((await call("POST", "/account/password", { token: account.token, body: { current: PASSWORD, next } })).status, 204);
    assert.equal((await call("POST", "/auth/refresh", { cookie: other })).status, 401);
    assert.equal((await call("POST", "/auth/refresh", { cookie: account.cookie })).status, 200);
  });

  test("deleting it leaves nothing behind", async () => {
    const account = await signUp();
    await call("POST", "/tasks", { token: account.token, body: { title: "Private" } });
    await call("POST", "/keys", { token: account.token, body: { name: "script", scope: "read" } });
    assert.equal((await call("POST", "/account/delete", { token: account.token, body: { password: PASSWORD } })).status, 204);
    const { users, sessions, keys, log, entities, workspaces, tickets } = server.services.database;
    const left = await Promise.all([
      users.countDocuments({ _id: account.id }), sessions.countDocuments({ userId: account.id }), keys.countDocuments({ userId: account.id }), tickets.countDocuments({ email: account.email }),
      log.countDocuments({ workspace: account.id }), entities.countDocuments({ workspace: account.id }), workspaces.countDocuments({ _id: account.id }),
    ]);
    assert.deepEqual(left, [0, 0, 0, 0, 0, 0, 0]);
  });

  test("API keys reach tasks, within their scope, and nothing else", async () => {
    const { token } = await signUp();
    const make = async (scope: string) => (await call("POST", "/keys", { token, body: { name: scope, scope } })).body;
    const [read, write] = await Promise.all([make("read"), make("write")]);
    assert.equal((await call("GET", "/tasks", { token: read.key })).status, 200);
    assert.equal((await call("POST", "/tasks", { token: read.key, body: { title: "No" } })).status, 403);
    assert.equal((await call("POST", "/tasks", { token: write.key, body: { title: "Yes" } })).status, 201);
    assert.equal((await call("GET", "/sessions", { token: write.key })).status, 403);
    assert.equal((await call("POST", "/keys", { token: write.key, body: { name: "more", scope: "write" } })).status, 403);
    await call("DELETE", `/keys/${read.id}`, { token });
    assert.equal((await call("GET", "/tasks", { token: read.key })).status, 401);
    const list = await call("GET", "/keys", { token });
    assert.ok(!JSON.stringify(list.body).includes(write.key));
  });

  test("tokens signed by someone else, or not at all, are refused", async () => {
    const { token } = await signUp();
    const [header, payload] = token.split(".");
    const none = Buffer.from(JSON.stringify({ alg: "none" })).toString("base64url");
    for (const forged of [`${header}.${payload}.${"A".repeat(43)}`, `${none}.${payload}.`, "nawl_".padEnd(48, "x"), "x".repeat(30)]) {
      assert.equal((await call("GET", "/tasks", { token: forged })).status, 401);
    }
  });
});
