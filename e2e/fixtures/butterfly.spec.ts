import { test, expect, type Page } from "@playwright/test";

function button(page: Page, name: string | RegExp) {
  return page.getByRole("button", { name, exact: typeof name === "string" });
}

test.use({ reducedMotion: "reduce", launchOptions: { args: ["--enable-unsafe-swiftshader"] } });

test("Explore opens the island, inspects a route, and switches maps", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (r) => requests.push(new URL(r.url()).pathname));
  await page.goto("/explore");
  await page.getByRole("link", { name: "Play The Butterfly Effect" }).click();
  await expect(page).toHaveURL(/\/play$/);
  await expect(page.locator(".town")).toHaveAttribute("data-renderer", "three");
  await expect(page.getByRole("heading", { name: "An ordinary morning" })).toBeVisible();
  expect(requests).toContain("/play/sim.worker.js");
  await button(page, "Inspect Factory").click();
  await expect(page.locator(".packet")).toContainText("Plant");
  await button(page, "Next pack").click();
  await expect(page.getByText(/Ledger sample · Pack #2$/)).toBeVisible();
  await button(page, "Whole island").click();
  await button(page, "Use lightweight map").click();
  await expect(page.locator(".town")).toHaveAttribute("data-renderer", "map");
  await button(page, "Inspect Depot").click();
  await page.getByLabel("Follow a van").selectOption({ label: "Hilltop route" });
  await expect(page.getByRole("heading", { name: "Delivery van" })).toBeVisible();
  await expect(page.locator(".panel")).toContainText("Hilltop · Shop");
  await button(page, "Close inspection").click();
  await button(page, "Try 3D view").click();
  await expect(page.locator(".town")).toHaveAttribute("data-renderer", "three");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("historical evidence, fictional lot matching, replay, takeover and local resume", async ({ page }) => {
  await page.goto("/explore/cases/waffles");
  await page.getByRole("link", { name: "Play a fictional scenario" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Historical record · 1");
  await button(page, "Later").click();
  await expect(dialog).toContainText("Historical record · 2");
  await expect(dialog.getByRole("link", { name: "Read the source" })).toHaveAttribute("href", /^https:\/\//);
  await button(page, "Play the fictional scenario").click();
  await expect(button(page, /Take the call/)).toBeInViewport({ ratio: 1 });
  await button(page, /Take the call/).click();
  await expect(page.locator(".decisions button")).toHaveCount(2);
  await expect(button(page, /Hold Sunfield stock/)).toBeInViewport({ ratio: 1 });
  await button(page, /Inspect the line log/).click();
  await button(page, /^Trace deliveries/).click();
  await expect(page.getByRole("group", { name: "1 of 3 stars" })).toBeVisible();
  await button(page, /Hold traced packs/).click();
  await expect(page.locator(".shelf button")).toHaveCount(3);
  await page
    .locator(".drill")
    .getByRole("button", { name: /^Sunfield/ })
    .first()
    .click();
  await expect(page.getByRole("status")).toContainText("outside the listed lots");
  await button(page, /^Finch & Co/).click();
  await button(page, /Issue a notice/).click();
  await expect(page.locator(".panel")).toContainText("Updated notice · 10:54");
  await button(page, /Expand the response/).click();
  await expect(page.getByRole("group", { name: "2 of 3 stars" })).toBeVisible();
  await button(page, /See the outcome/).click();
  await expect(page.locator(".panel")).toContainText("Response score");
  const outcome = await page.locator(".metrics").innerText();
  await button(page, "Share replay").click();
  const link = await page.getByLabel("Replay link").inputValue();
  expect(link).toContain("/play#replay=v1.archive.waffles");
  await page.goto(link);
  await expect(button(page, "Take over here")).toBeEnabled();
  await page.getByRole("slider", { name: "Time of day" }).press("End");
  await expect.poll(() => page.locator(".metrics").innerText()).toBe(outcome);
  await button(page, /Change the first decision/).click();
  await button(page, /Hold Sunfield stock/).click();
  await button(page, /See the outcome/).click();
  await expect(page.locator(".panel")).toContainText("fewer located");
  await expect(page.locator(".board")).toContainText("Comparing at 16:00");
  await expect(page).toHaveURL(/\/play$/);
  await expect(page.getByText("Saved locally · 16:00")).toBeVisible();
  await page.reload();
  await button(page, /Resume Pancakes · 16:00/).click();
  await expect(page.locator(".panel")).toContainText("unrelated packs held");
  await button(page, /Next incident/).click();
  await expect(button(page, "Sandbox")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".clock")).toContainText("08:00");
  await expect(page.getByRole("group", { name: "0 of 3 stars" })).toBeVisible();
});

test("blocked WebGL, worker and storage still allow play and sandbox changes", async ({ page }) => {
  await page.addInitScript(() => {
    for (const key of ["Worker", "indexedDB"]) Object.defineProperty(window, key, { value: undefined });
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { value: () => null });
  });
  await page.goto("/play#replay=broken");
  await expect(page.getByRole("alert")).toContainText("invalid");
  await expect(page.locator(".town")).toHaveAttribute("data-renderer", "map");
  await expect(page.getByText("Local saves unavailable")).toBeVisible();
  await button(page, "Sandbox").click();
  await page.getByLabel("World seed").fill("0");
  await expect(button(page, "Build this world")).toBeDisabled();
  await page.getByLabel("World seed").fill("42");
  await page.getByRole("combobox", { name: "Incident" }).selectOption("label");
  await button(page, "Build this world").click();
  await button(page, /Take the call/).click();
  await expect(page.getByRole("heading", { name: "The wrong wrapper" })).toBeVisible();
  await button(page, /Hold Sunfield stock/).click();
  await button(page, /See the outcome/).click();
  await expect(page.locator(".panel")).toContainText("Response score");
  await button(page, "Rewind 2 hours").click();
  await expect(page.locator(".clock")).toContainText("14:00");
});

test("the clock pauses at the first report, animated actions and rewind", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/play");
  await button(page, "Use lightweight map").click();
  await button(page, "Playback speed").click();
  await button(page, "Playback speed").click();
  await expect(page.locator(".clock")).toHaveText("09:14Paused", { timeout: 8000 });
  await button(page, /^Inspect the line log/).click();
  await expect(button(page, /^Trace deliveries/)).toBeEnabled();
  await expect(page.locator(".clock")).toContainText("Paused");
  await button(page, /See the outcome/).click();
  await button(page, /Change the first decision/).click();
  await expect(page.locator(".clock")).toHaveText("09:14Paused");
  await expect(button(page, /^Inspect the line log/)).toBeEnabled();
});
