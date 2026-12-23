// Walks through the packaged app the way a person would: page, account by email, task, sync.
// Usage: node .github/scripts/smoke.mjs [app address] [Mailpit address]
import assert from "node:assert/strict";

const [app = "http://localhost:4100", inbox = "http://localhost:8025"] = process.argv.slice(2);
const email = `smoke-${Date.now()}@example.com`;
let token;

async function api(method, path, body) {
  const response = await fetch(`${app}/api/v1${path}`, {
    method,
    headers: { ...(body ? { "content-type": "application/json" } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body && JSON.stringify(body),
  });
  const answer = await response.json().catch(() => null);
  assert.ok(response.ok, `${method} ${path}: ${response.status} ${JSON.stringify(answer)}`);
  return answer;
}

async function code() {
  for (let attempt = 0; attempt < 40; attempt++) {
    const { messages } = await (await fetch(`${inbox}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)).json();
    if (messages[0]) return /^\d{6}/.exec(messages[0].Subject)[0];
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("The email never arrived.");
}

const page = await fetch(`${app}/app`, { headers: { accept: "text/html" } });
assert.match(await page.text(), /<div id="root">/);
assert.match(page.headers.get("content-security-policy"), /script-src 'self'/);

const { ticket } = await api("POST", "/auth/register", { email, password: "a password for the smoke test" });
({ accessToken: token } = await api("POST", "/auth/register/confirm", { ticket, code: await code() }));

const task = await api("POST", "/tasks", { text: "Weave the first row today #Loom ~30m" });
assert.deepEqual([task.title, task.estimate], ["Weave the first row", 30]);
await api("POST", `/tasks/${task.id}/complete`);
const { snapshot } = await api("POST", "/sync", { cursor: null });
assert.equal(snapshot.length, 2, "the task and the project it created");
console.log("The packaged app creates an account, reads a task from one line and syncs it.");
