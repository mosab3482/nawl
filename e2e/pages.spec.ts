import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Device } from "./fixtures.ts";

const PAGES = ["/", "/docs", "/sign-in", "/app", "/app/next", "/app/all", "/app/cloth", "/app/settings", "/app/trash", "/nowhere"];

async function withSample(device: Device) {
  await device.page.goto("/app");
  await device.page.locator(".empty .button").click();
  await expect(device.page.locator(".task").first()).toBeVisible();
  // The message about it would cover part of every page after this one.
  await device.page.locator(".toast button").last().click();
}

for (const [lang, width, colorScheme] of [["en", 1280, "light"], ["ar", 1280, "dark"], ["ar", 360, "light"], ["en", 360, "dark"]] as const) {
  test(`every page is accessible and fits: ${lang}, ${width}, ${colorScheme}`, async ({ another }) => {
    test.setTimeout(60_000);
    const device = await another({ lang, width, height: 800, colorScheme });
    const { page } = device;
    await withSample(device);
    const problems: string[] = [];
    for (const path of PAGES) {
      await page.goto(path);
      await page.locator("h1").first().waitFor();
      if (path === "/docs") await page.locator("article").first().waitFor();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (overflow > 0) problems.push(`${path} is ${overflow}px too wide`);
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
      for (const { id, nodes } of violations) problems.push(`${path} ${id}: ${nodes.slice(0, 3).map((node) => `${node.target.join(" ")} ${node.any[0]?.message ?? node.failureSummary ?? ""}`).join(" | ")}`);
    }
    expect(problems).toEqual([]);
  });
}

test("the loom on the home page is the real thing", async ({ device }) => {
  const { page } = device;
  await page.goto("/");
  const loom = page.locator(".hero-loom");
  await loom.getByRole("button").first().click();
  await expect(loom.locator(".loom li")).toHaveCount(1);
});

test("the two devices on the home page agree after working apart", async ({ device }) => {
  const { page } = device;
  await page.goto("/");
  const devices = page.locator(".devices");
  await devices.getByRole("button", { name: "Do it for me" }).click();
  await expect(devices.getByText("The two cloths are different now.")).toBeVisible();
  await expect(devices.getByText(/The change on the phone came later/)).toBeVisible({ timeout: 15_000 });
  await expect(devices.getByText("Both devices weave the same cloth.")).toBeVisible();
  for (const name of ["Laptop", "Phone"]) await expect(page.getByRole("region", { name }).getByRole("textbox").first()).toHaveValue("Call the museum");
});

test("the documentation lists every endpoint", async ({ device, server }) => {
  const { body } = await server.call("GET", "/openapi.json");
  const endpoints = Object.values(body.paths as Record<string, object>).flatMap((methods) => Object.keys(methods)).length;
  await device.page.goto("/docs");
  await expect(device.page.locator("article")).toHaveCount(endpoints);
});

test("a shared link shows a picture, whose address is complete", async ({ server }) => {
  const page = await (await fetch(`${server.url}/app`, { headers: { accept: "text/html" } })).text();
  const image = /<meta property="og:image" content="([^"]*)"/.exec(page)?.[1];
  expect(image).toBe(`${server.url}/social.png`);
  expect((await fetch(image!)).headers.get("content-type")).toBe("image/png");
});

test("nothing moves for people who asked for less motion", async ({ device }) => {
  const { page } = device;
  await page.emulateMedia({ reducedMotion: "reduce" });
  await device.open();
  await device.add("Water the plants today");
  await device.finish("Water the plants");
  await expect(page.locator(".loom li")).toHaveCount(1);
  const longest = await page.evaluate(() => Math.max(0, ...document.getAnimations().map((animation) => Number(animation.effect?.getComputedTiming().duration ?? 0))));
  expect(longest).toBeLessThan(20);
});
