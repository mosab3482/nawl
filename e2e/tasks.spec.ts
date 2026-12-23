import { readFile } from "node:fs/promises";
import { expect, test } from "./fixtures.ts";

const titles = (page: import("@playwright/test").Page) => page.locator(".task .task-title").allTextContents();

test("a line becomes a task with a day, a time, a project and a duration", async ({ device }) => {
  await device.open();
  await device.page.locator("#quick-add").fill("Send the report today 11:45pm #Work ~45m !!");
  await expect(device.page.locator(".quick-add-chips li")).toHaveCount(5);
  await device.page.keyboard.press("Enter");
  const row = device.task("Send the report");
  for (const text of ["23:45", "45 m", "Urgent"]) await expect(row).toContainText(text);
  await expect(device.page.getByRole("navigation").getByRole("link", { name: "Work" })).toBeVisible();
  await device.page.reload();
  await expect(device.task("Send the report")).toBeVisible();
});

test("the same works in Arabic, from right to left", async ({ another }) => {
  const { page, ...device } = await another({ lang: "ar" });
  await page.goto("/app");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.locator("#quick-add").fill("أرسل التقرير اليوم 11 بالليل #العمل ~45د");
  await page.keyboard.press("Enter");
  await expect(page.locator(".task", { hasText: "أرسل التقرير" })).toContainText("11:00 م");
  await expect(page.getByRole("link", { name: "العمل" }).first()).toBeVisible();
  void device;
});

test("a finished task is woven, and can be taken out again", async ({ device }) => {
  const { page } = device;
  await device.open();
  await device.add("Water the plants today");
  await device.finish("Water the plants");
  const band = page.locator(".loom li");
  await expect(band).toHaveCount(1);
  await expect(page.getByText("Everything for today is done")).toBeVisible();
  await page.keyboard.press("Control+z");
  await expect(band).toHaveCount(0);
  await expect(device.task("Water the plants")).toBeVisible();
  await page.keyboard.press("Control+Shift+z");
  await expect(band).toHaveCount(1);
  await band.getByRole("button").click();
  await expect(device.task("Water the plants")).toBeVisible();
});

test("a repeating task comes back on its next day", async ({ device }) => {
  await device.open();
  await device.add("Read the news every day");
  await device.finish("Read the news");
  await device.page.getByRole("link", { name: "Next days" }).click();
  await expect(device.page.getByRole("heading", { name: "Tomorrow" })).toBeVisible();
  await expect(device.task("Read the news")).toHaveCount(1);
});

test("a day can be worked through with the keyboard alone", async ({ device }) => {
  const { page } = device;
  await device.open();
  await page.keyboard.press("n");
  await expect(page.locator("#quick-add")).toBeFocused();
  for (const title of ["First", "Second", "Third"]) {
    await page.keyboard.type(`${title} today`);
    await page.keyboard.press("Enter");
  }
  await page.keyboard.press("Escape");
  await page.keyboard.press("j");
  await expect(page.locator(".task-title").first()).toBeFocused();
  await page.keyboard.press("Space");
  await expect(page.locator(".loom li")).toHaveCount(1);
  await page.keyboard.press("t");
  await expect.poll(() => titles(page)).toHaveLength(1);
  await page.keyboard.press("Enter");
  const panel = page.getByRole("complementary", { name: "Task" });
  await expect(panel).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await page.keyboard.press("g");
  await page.keyboard.press("n");
  await expect(page).toHaveURL(/\/app\/next$/);
});

test("the panel changes a task, adds steps and makes it wait", async ({ device }) => {
  const { page } = device;
  await device.open();
  await device.add("Print the catalogue today");
  await device.add("Draw the cover today");
  await device.task("Print the catalogue").getByRole("link").click();
  const panel = page.getByRole("complementary", { name: "Task" });
  await panel.getByLabel("Title").first().fill("Print the spring catalogue");
  await panel.getByLabel("Add a step").fill("Choose the paper");
  await page.keyboard.press("Enter");
  await panel.getByLabel("Waits for").selectOption({ label: "Draw the cover" });
  await panel.getByRole("button", { name: "Close", exact: true }).click();
  await expect(device.task("Print the spring catalogue")).toContainText("Waits for Draw the cover");
  await expect(device.task("Print the spring catalogue")).toContainText("0/1");
  await device.finish("Draw the cover");
  await expect(device.task("Print the spring catalogue")).not.toContainText("Waits for");
});

test("tasks are sorted by dragging, with the mouse and with the keyboard", async ({ device }) => {
  const { page } = device;
  await device.open();
  for (const title of ["One", "Two", "Three"]) await device.add(`${title} #Shelf`);
  await page.getByRole("link", { name: "Shelf" }).first().click();
  await expect.poll(() => titles(page)).toEqual(["One", "Two", "Three"]);
  await device.task("Three").hover();
  const handle = (await device.task("Three").getByRole("button", { name: "Drag" }).boundingBox())!;
  const target = (await device.task("One").boundingBox())!;
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x + 5, target.y + 40, { steps: 8 });
  await page.mouse.move(handle.x + 5, target.y + 4, { steps: 4 });
  await page.mouse.up();
  await expect.poll(() => titles(page)).toEqual(["Three", "One", "Two"]);
  await page.locator(".task-title", { hasText: "Three" }).focus();
  await page.keyboard.press("Alt+ArrowDown");
  await expect.poll(() => titles(page)).toEqual(["One", "Three", "Two"]);
});

test("search finds tasks and runs commands", async ({ device }) => {
  const { page } = device;
  await device.open();
  await device.add("Renew the passport next week @papers");
  await page.keyboard.press("Control+k");
  await page.keyboard.type("papers");
  await expect(page.getByRole("option", { name: /Renew the passport/ })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("complementary", { name: "Task" }).getByLabel("Title").first()).toHaveValue("Renew the passport");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+k");
  await page.keyboard.type("التبديل");
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
});

test("several tasks change together, and one undo takes all of it back", async ({ device }) => {
  const { page } = device;
  await device.open("/app/all");
  for (const title of ["Alpha", "Beta", "Gamma"]) await device.add(title);
  await page.getByRole("button", { name: "Select", exact: true }).click();
  for (const title of ["Alpha", "Beta"]) await page.getByRole("checkbox", { name: `Select: ${title}` }).click();
  await page.getByRole("toolbar", { name: "Select" }).getByRole("button", { name: "Delete" }).click();
  await expect(page.locator(".task")).toHaveCount(1);
  await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
  await expect(page.locator(".task")).toHaveCount(3);
});

test("a saved file brings everything back in another browser", async ({ device, another }) => {
  await device.open();
  await device.add("Order wool tomorrow #Studio");
  await device.page.getByRole("link", { name: "Settings" }).click();
  const [download] = await Promise.all([device.page.waitForEvent("download"), device.page.getByRole("button", { name: "Save everything (JSON)" }).click()]);
  const saved = await readFile(await download.path());
  const second = await another();
  await second.open("/app/settings");
  await second.page.locator('input[type="file"]').setInputFiles({ name: download.suggestedFilename(), mimeType: "application/json", buffer: saved });
  await expect(second.page.getByText(/Added 1 task from the file/)).toBeVisible();
  await second.page.getByRole("link", { name: "All tasks" }).click();
  await expect(second.task("Order wool")).toContainText("Studio");
});
