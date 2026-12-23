import assert from "node:assert/strict";
import { test } from "node:test";
import { PASSWORD, startServer } from "./helpers.ts";

const { call, signUp } = await startServer({ limited: true });

test("guessing one password stops after ten wrong attempts", async () => {
  const { email } = await signUp();
  const attempt = (password: string) => call("POST", "/auth/login", { body: { email, password } });
  const wrong = await Promise.all(Array.from({ length: 10 }, () => attempt("not the password")));
  assert.ok(wrong.every((answer) => answer.status === 401));
  const blocked = await attempt(PASSWORD);
  assert.equal(blocked.status, 429);
  assert.equal(blocked.body.code, "too_many_requests");
  assert.ok(blocked.headers.get("retry-after"));
});
