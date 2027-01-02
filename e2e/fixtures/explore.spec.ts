import { expect, test } from "@playwright/test";

test.beforeEach(async ({ context, baseURL, page }) => {
  await context.addCookies([{ name: "eat-or-yeet-analytics", value: "v1.declined", url: baseURL! }]);
  page.on("pageerror", (error) => {
    throw error;
  });
});

test("replay, deep links, publication months and downloadable evidence", async ({ page, request }) => {
  await page.goto("/explore");
  await expect(page.getByRole("heading", { name: "2 notices · 2 countries" })).toBeVisible();
  await page.getByLabel("Zoom map").selectOption("Europe");
  await page.getByRole("button", { name: "Previous", exact: true }).click();
  await expect(page).toHaveURL(/month=2026-05/);
  await page.reload();
  await page.getByRole("link", { name: "Read these notices" }).click();
  await expect(page.getByText("Fixture sausage")).toBeVisible();
  await expect(page.getByText("Fixture oat biscuits")).toHaveCount(0);
  await page
    .getByRole("link", { name: /From cucumbers to sushi/ })
    .first()
    .click();
  // The archive and the investigation both have a Timeline slider.
  await expect(page.getByRole("heading", { level: 1, name: "From cucumbers to sushi" })).toBeVisible();
  await page.getByRole("slider", { name: "Timeline" }).press("Home");
  for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page).toHaveURL(/step=5/);
  await page.reload();
  await expect(page.locator(".ex-event h2")).toHaveText("Slicer cucumbers added");
  await page.getByLabel("Map layer").selectOption("origin");
  await expect(page.locator(".ex-pins")).toContainText("Mexico");
  await page.getByLabel("Map layer").selectOption("distribution");
  await expect(page.locator(".ex-pins")).toContainText("Canada");
  await page.getByLabel("Name or identifier").selectOption("SunFed Produce");
  await expect(page.locator(".ex-network")).toContainText("Whole cucumbers");
  await page.locator(".ex-network").getByRole("button", { name: "Agrotato" }).click();
  await expect(page).toHaveURL(/focus=Agrotato/);
  await expect(page.locator(".ex-network")).toContainText("Grower");
  const url = await page.getByRole("link", { name: "Download evidence" }).getAttribute("href");
  const evidence = await request.get(url!);
  expect(evidence.headers()["content-disposition"]).toContain("cucumbers.csv");
  expect(await evidence.text()).toContain("2024-12-04");
});

test("the timeline, compact archive and list-only links share the selected month", async ({ page }) => {
  await page.goto("/explore");
  await page.getByRole("button", { name: "Previous", exact: true }).click();
  await expect(page).toHaveURL(/month=2026-05/);
  await expect(page.getByRole("heading", { name: "1 notice · 1 country" })).toBeVisible();
  const archive = page.locator("#notices");
  await expect(archive).toContainText("Fixture sausage");
  await expect(archive).not.toContainText("Fixture oat biscuits");
  await expect(archive.getByRole("link", { name: "Browse the archive" })).toHaveAttribute(
    "href",
    /from=2026-05-01.*to=2026-05-31/,
  );
  await page.getByRole("link", { name: "List only", exact: true }).click();
  await expect(page.getByRole("link", { name: "Fixture sausage" })).toBeVisible();
  await expect(page.getByText("Fixture oat biscuits")).toHaveCount(0);
  await page.goto("/explore?month=2026-05");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByRole("heading", { name: "2 notices · 2 countries" })).toBeVisible();
  await expect(archive).toContainText("Fixture oat biscuits");
});

test("a valid empty date range does not substitute a historical case", async ({ page }) => {
  await page.goto("/explore?from=1900-01-01&to=1900-01-02");
  await expect(page.getByText(/No mapped results/)).toBeVisible();
  await expect(page.locator(".ex-figure")).toHaveCount(0);
  await expect(page.locator("#notices")).toContainText("0 notices");
});

test("find an exact field, compare two versions and inspect the source", async ({ page, request }) => {
  await page.goto("/explore/products");
  await page.getByRole("searchbox").fill("X17");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByRole("link", { name: /Batch.*X17/ }).click();
  await page.getByRole("link", { name: /Fixture oat biscuits/ }).click();
  await expect(page.getByRole("heading", { name: "What changed?" })).toBeVisible();
  await expect(page.locator(".ex-diff").filter({ hasText: "Added" })).toContainText("Batch · X17");
  const url = await page.getByRole("link", { name: "Evidence JSON" }).getAttribute("href");
  const record = await (await request.get(url!)).json();
  expect(record.notice.reference).toBe("FSA-PRIN-0-2026");
  await page.getByRole("link", { name: "Compare with selected" }).click();
  await expect(page).toHaveURL(/compare=/);
  await page.getByRole("link", { name: /2026-04-20 12:00:00 UTC/ }).click();
  await expect(page.getByRole("heading", { name: "History starts here" })).toBeVisible();
  await page.getByRole("link", { name: "Open recall page" }).click();
  await page.getByRole("button", { name: "Show UK recalls" }).click();
  await expect(page.getByRole("link", { name: "What changed?" })).toBeVisible();
});

test("reading the archive without scripts", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 320, height: 740 } });
  try {
    const page = await context.newPage();
    await page.goto(baseURL + "/explore");
    await page
      .getByRole("link", { name: /without JavaScript/ })
      .first()
      .click();
    await page.getByRole("link", { name: "Fixture oat biscuits" }).click();
    await expect(page.getByText("Batch · X17")).toBeVisible();
  } finally {
    await context.close();
  }
});

test("narrow layouts with reduced motion", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 320, height: 740 } });
  try {
    const page = await context.newPage();
    for (const path of [
      "/explore",
      "/explore/products",
      "/explore/cases/cucumbers",
      "/explore/record?change=Codes+and+dates",
      "/explore/coverage",
    ]) {
      await page.goto(baseURL + path);
      await expect(page.locator(".explore h1")).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(320);
    }
  } finally {
    await context.close();
  }
});
