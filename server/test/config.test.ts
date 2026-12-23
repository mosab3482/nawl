import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { readConfig } from "../src/config.ts";

const SECRET = "a".repeat(32);

describe("the configuration", () => {
  test("needs nothing to try it out", () => {
    const config = readConfig({});
    assert.equal(config.PORT, 4100);
    assert.equal(config.APP_SECRET, undefined);
  });

  test("an empty value counts as missing, because that is what hosting forms send", () => {
    const config = readConfig({ SMTP_URL: "", MAIL_INBOX_URL: "", MAIL_FROM: "" });
    assert.deepEqual([config.SMTP_URL, config.MAIL_INBOX_URL, config.MAIL_FROM], [undefined, undefined, "Nawl <nawl@localhost>"]);
  });

  test("in production the secret has to come from outside the database it protects", () => {
    assert.throws(() => readConfig({ NODE_ENV: "production" }), /APP_SECRET/);
    assert.throws(() => readConfig({ NODE_ENV: "production", APP_SECRET: "" }), /APP_SECRET/);
    assert.equal(readConfig({ NODE_ENV: "production", APP_SECRET: SECRET }).APP_SECRET, SECRET);
  });

  test("on Render the address is known without being typed, and a custom one wins", () => {
    const RENDER_EXTERNAL_URL = "https://nawl.onrender.com";
    assert.equal(readConfig({ RENDER_EXTERNAL_URL }).PUBLIC_URL, RENDER_EXTERNAL_URL);
    assert.equal(readConfig({ RENDER_EXTERNAL_URL, PUBLIC_URL: "" }).PUBLIC_URL, RENDER_EXTERNAL_URL);
    assert.equal(readConfig({ RENDER_EXTERNAL_URL, PUBLIC_URL: "https://nawl.example" }).PUBLIC_URL, "https://nawl.example");
  });

  test("names every wrong value at once", () => {
    assert.throws(() => readConfig({ PORT: "many", PUBLIC_URL: "nawl", APP_SECRET: "short" }), (error: Error) => ["PORT", "PUBLIC_URL", "APP_SECRET"].every((name) => error.message.includes(name)));
  });
});
