import { test as base, expect, type BrowserContext, type Page } from "@playwright/test";
import { openServer, PASSWORD, type TestServer } from "../server/test/server.ts";

export { expect, PASSWORD };
export type { Page };

type Lang = "ar" | "en";

/** The app in one browser, with the steps that most tests share. */
export class Device {
  readonly page: Page;
  readonly context: BrowserContext;

  constructor(page: Page) {
    this.page = page;
    this.context = page.context();
  }

  async open(path = "/app") {
    await this.page.goto(path);
    await expect(this.page.locator("main")).toBeVisible();
  }

  async add(text: string) {
    await this.page.locator("#quick-add").fill(text);
    await this.page.locator("#quick-add").press("Enter");
  }

  /** The row of a task in the list of open tasks. */
  task(title: string) {
    return this.page.locator(".task", { hasText: title });
  }

  finish(title: string) {
    return this.task(title).getByRole("checkbox").first().click();
  }

  async signIn(email: string) {
    await this.page.goto("/sign-in?mode=sign-in");
    await this.page.getByLabel("Email").fill(email);
    await this.page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await this.page.getByRole("button", { name: "Sign in" }).click();
    await expect(this.page).toHaveURL(/\/app$/);
    await this.synced();
  }

  state(name: "local" | "synced" | "offline" | "paused" | "signed-out") {
    return expect(this.page.locator(`[data-state="${name}"]`).first()).toBeVisible();
  }

  synced() {
    return this.state("synced");
  }

  /** The woven picture itself, to compare with that of another device. */
  async cloth() {
    await this.page.getByRole("link", { name: "Cloth", exact: true }).click();
    const canvas = this.page.locator(".cloth-view canvas").first();
    await expect(canvas).toBeVisible();
    await this.page.waitForTimeout(150);
    return canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL());
  }
}

interface Fixtures {
  device: Device;
  /** Another browser that shares nothing with the first. */
  another(options?: { lang?: Lang; width?: number; height?: number; colorScheme?: "light" | "dark" }): Promise<Device>;
  /** What a page wrote to the console as an error. Checked after every test. */
  quiet: string[];
}

export const test = base.extend<Fixtures, { server: TestServer }>({
  server: [
    async ({}, use, { workerIndex }) => {
      const server = await openServer({ port: 4300 + workerIndex });
      await use(server);
      await server.close();
    },
    { scope: "worker" },
  ],
  baseURL: async ({ server }, use) => use(server.url),
  quiet: [
    async ({}, use) => {
      const problems: string[] = [];
      await use(problems);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
  another: async ({ browser, server, quiet }, use) => {
    const contexts: BrowserContext[] = [];
    await use(async ({ lang = "en", width = 1280, height = 800, colorScheme = "light" } = {}) => {
      const context = await browser.newContext({ baseURL: server.url, locale: lang === "ar" ? "ar-EG" : "en-GB", viewport: { width, height }, colorScheme, hasTouch: width < 600, isMobile: width < 600 });
      contexts.push(context);
      const page = await context.newPage();
      page.on("pageerror", (error) => quiet.push(String(error)));
      // The browser itself reports requests that fail without a connection. Tests cut it on purpose.
      page.on("console", (message) => message.type() === "error" && !/ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(message.text()) && quiet.push(message.text()));
      return new Device(page);
    });
    await Promise.all(contexts.map((context) => context.close()));
  },
  device: async ({ another }, use) => use(await another()),
});
