import { expect, PASSWORD, test } from "./fixtures.ts";

test("the app opens and works without a connection", async ({ device }) => {
  const { page, context } = device;
  await device.open();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.reload();
  await device.add("Written on a train today");
  await page.reload();
  await expect(device.task("Written on a train")).toBeVisible();
  await page.goto("/app/cloth");
  await expect(page.getByRole("heading", { name: "Cloth", exact: true })).toBeVisible();
  await context.setOffline(false);
});

test("an account is made with a code, and the tasks of this browser move into it", async ({ device, another, server }) => {
  const { page } = device;
  const email = "weaver@example.com";
  await device.open();
  await device.add("Already here today");
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Send me a code" }).click();
  await page.getByLabel("Six-digit code").fill(await server.code(email));
  const next = page.getByRole("button", { name: "Continue", exact: true });
  if (await next.isVisible()) await next.click().catch(() => {});
  await expect(page).toHaveURL(/\/app$/);
  await device.synced();
  const second = await another();
  await second.signIn(email);
  await expect(second.task("Already here")).toBeVisible();
});

test("two devices that worked apart weave the same cloth", async ({ device: laptop, another, server }) => {
  const phone = await another();
  const { email } = await server.signUp();
  await laptop.signIn(email);
  await phone.signIn(email);

  await laptop.add("Finish the catalogue today #Studio ~2h");
  await laptop.add("Water the plants today #Home");
  await expect(phone.task("Water the plants")).toBeVisible();

  await Promise.all([laptop.context.setOffline(true), phone.context.setOffline(true)]);
  await laptop.finish("Finish the catalogue");
  await laptop.add("Only on the laptop today");
  await phone.finish("Water the plants");
  await phone.task("Finish the catalogue").getByRole("link").click();
  await phone.page.getByRole("complementary", { name: "Task" }).getByLabel("Notes").fill("Paper is ordered");
  await phone.page.keyboard.press("Escape");
  await expect(phone.task("Only on the laptop")).toHaveCount(0);

  await Promise.all([laptop.context.setOffline(false), phone.context.setOffline(false)]);
  await expect(phone.task("Only on the laptop")).toBeVisible({ timeout: 15_000 });
  await expect(laptop.page.locator(".loom li")).toHaveCount(2, { timeout: 15_000 });
  await expect(phone.page.locator(".loom li")).toHaveCount(2);
  const [one, other] = await Promise.all([laptop.cloth(), phone.cloth()]);
  expect(one.length).toBeGreaterThan(1_000);
  expect(one).toBe(other);
});

test("a task that a script adds shows up at once", async ({ device, server }) => {
  const { email, token } = await server.signUp();
  const { body: key } = await server.call("POST", "/keys", { token, body: { name: "Shell", scope: "write" } });
  await device.signIn(email);
  const answer = await server.call("POST", "/tasks", { token: key.key ?? key.token ?? key.secret, body: { text: "From the terminal today 5pm" } });
  expect(answer.status).toBe(201);
  await expect(device.task("From the terminal")).toContainText("17:00", { timeout: 3_000 });
});

test("signing out leaves nothing behind", async ({ device, server }) => {
  const { page } = device;
  const { email, token } = await server.signUp();
  await device.signIn(email);
  await device.add("Private matter today");
  await device.synced();
  await page.goto("/app/settings");
  await page.getByRole("button", { name: "Sign out", exact: true }).first().click();
  // The server is out of reach at that moment, and still hears about it later.
  await device.context.setOffline(true);
  await page.getByRole("dialog").getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByText("Private matter")).toHaveCount(0);
  await device.state("local");
  const kept = await page.evaluate(async () => {
    const texts: string[] = [JSON.stringify({ ...localStorage })];
    for (const { name } of await indexedDB.databases()) {
      const db = await new Promise<IDBDatabase>((resolve) => (indexedDB.open(name!).onsuccess = (event) => resolve((event.target as IDBOpenDBRequest).result)));
      for (const store of db.objectStoreNames) texts.push(await new Promise((resolve) => (db.transaction(store).objectStore(store).getAll().onsuccess = (event) => resolve(JSON.stringify((event.target as IDBRequest).result)))));
      db.close();
    }
    return texts.join();
  });
  expect(kept).not.toContain("Private matter");
  expect(kept).not.toContain(email);
  const sessions = async () => (await server.call("GET", "/sessions", { token })).body.length;
  expect(await sessions()).toBe(2);
  await device.context.setOffline(false);
  await expect.poll(sessions).toBe(1);
});
