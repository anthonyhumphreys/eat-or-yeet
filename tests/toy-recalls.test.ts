import { afterEach, describe, expect, it, vi } from "vitest";
import { api, internal } from "@backend/api";

import { cpscTitle, cpscToySource, isCpscToyRecall, parseCpscRecall } from "@/lib/incidents/cpsc";
import { classifyHazard } from "@/lib/incidents/hazard";
import { includeOpssNotice, opssField, opssToySource, parseOpssNotice } from "@/lib/incidents/opss";
import { recallName, recallReason } from "@/lib/incidents/product-name";
import { noticeReference, publicOfficialSource } from "@/lib/incidents/public-source";
import { serialiseSourceIncident } from "@/lib/incidents/serialise";
import { incidentSuperCategories } from "@/lib/incidents/super-categories";
import { toyBrowseCategories } from "@/lib/incidents/toy-categories";
import { classifyToyHazard, isToyRecall, toyCategory, toyShops } from "@/lib/incidents/toys";
import cpsc from "./fixtures/cpsc-toy-recalls.json";
import opss from "./fixtures/opss-toy-notices.json";
import { createBackend } from "./backend-harness";

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json" } });
}

const byType = (incident: { targets: Array<{ type: string; value: string; notes?: string | null; groupId?: string | null }> }, type: string) =>
  incident.targets.filter((target) => target.type === type);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("OPSS toy notices", () => {
  it("reads a recall's product table into identifiers people can compare", () => {
    const incident = parseOpssNotice(opss.recall);
    expect(incident).toMatchObject({
      title: "Product Recall: Hoot Christmas Light Up Bouncy Ball (2611-0142)",
      slug: "product-recall-hoot-christmas-light-up-bouncy-ball-2611-0142",
      region: "UK",
      status: "active",
      authority: "Office for Product Safety and Standards",
      authorityUrl: "https://www.gov.uk/product-safety-alerts-reports-recalls/product-recall-hoot-christmas-light-up-bouncy-ball-2611-0142",
      sourceId: opss.recall.content_id,
      summary: expect.stringMatching(/^The product presents a microbiological risk/),
    });
    expect(incident.consumerAdvice).toContain("Return it to the retailer or stockist for a full refund.");
    expect(incident.consumerAdvice).not.toContain("PSD notification number");
    expect(byType(incident, "product")).toEqual([expect.objectContaining({ value: "Hoot Christmas Light Up Bouncy Ball", notes: expect.stringContaining("Green and red bouncy balls") })]);
    expect(byType(incident, "brand").map((target) => target.value)).toEqual(["Hoot"]);
    expect(byType(incident, "model").map((target) => [target.notes, target.value])).toEqual([["Models", "Santa, Snowman, Gingerbread, Elf"], ["Product Code", "TOY13530/OB"]]);
    expect(byType(incident, "batch").map((target) => target.value)).toEqual(["33244"]);
    expect(byType(incident, "gtin").map((target) => target.value)).toEqual(["5063435135308"]);
    expect(new Set(incident.targets.map((target) => target.groupId))).toEqual(new Set(["product-0"]));
    expect(classifyHazard({ ...incident, superCategories: ["Toys"] })).toEqual({ kind: "spoilage", label: "Mould or bacteria" });
    expect(noticeReference(incident)).toBe("2611-0142");
    expect(publicOfficialSource(incident)).toEqual({ url: incident.authorityUrl, label: "Official source" });
  });

  it("lists each marketplace listing in a safety report as its own product", () => {
    const incident = parseOpssNotice(opss.listingReport);
    expect(incident.status).toBe("reported");
    const asins = byType(incident, "model").filter((target) => target.notes === "Amazon ASIN");
    expect(asins.length).toBeGreaterThan(3);
    expect(new Set(asins.map((target) => target.groupId)).size).toBe(asins.length);
    expect(byType(incident, "retailer").map((target) => target.value)).toEqual(["Amazon"]);
    expect(classifyHazard({ ...incident, superCategories: ["Toys"] }).label).toBe("Injury risk");
    const name = recallName(incident);
    expect(name).toMatchObject({ product: "Pimple Popping Squishes containing needles", notice: "report" });
    expect(recallReason(name, { kind: "other", label: "Injury risk" })).toBe("Safety report for an injury risk");
  });

  it("shows an explicit end-user recall even when OPSS calls the notice a safety report", () => {
    const report = opss.listingReport;
    const incident = parseOpssNotice({ ...report, details: { ...report.details, metadata: {
      ...report.details.metadata, product_measure_type: ["recall-of-product-from-end-users"],
    } } });
    expect(incident.status).toBe("active");
    expect(incident.originalSourceData).toMatchObject({ title: report.title });
    expect(recallName(incident).notice).toBeUndefined();
    expect(recallReason(recallName(incident), { kind: "other", label: "Injury risk" })).toBe("Recalled for an injury risk");
  });

  it("keeps a modification programme as a report when only the finder tag says recall", () => {
    const report = opss.listingReport;
    const incident = parseOpssNotice({ ...report, details: { ...report.details, metadata: {
      ...report.details.metadata, product_alert_type: "product-recall", product_measure_type: ["modification-programme"],
    } } });
    expect(incident.status).toBe("reported");
    expect(recallName(incident).notice).toBe("report");
  });

  it("splits tables with a column per product and numbered products", () => {
    const columns = parseOpssNotice(opss.columnReport);
    expect(byType(columns, "product").map((target) => target.value)).toEqual(["Wooden Tractors", "Wooden Balers"]);
    expect(byType(columns, "product")[1].notes).toContain("Wooden toy baler");

    const numbered = parseOpssNotice(opss.numberedReport);
    const products = byType(numbered, "product");
    expect(products[0].value).toBe("28 models of unbranded magnet toys sold via online marketplaces (Product 1)");
    // Per-product marketplaces become "Sold at" for that product; corrective action is a note, not a code.
    expect(numbered.targets).toContainEqual(expect.objectContaining({ type: "retailer", value: "Wish", groupId: products[0].groupId }));
    expect(numbered.targets).toContainEqual(expect.objectContaining({ type: "retailer", value: "OnBuy", groupId: products[1].groupId }));
    expect(products[0].notes).toContain("Action: Withdrawal from the market.");
    expect(byType(numbered, "model").some((target) => /corrective|marketplace/i.test(target.notes ?? ""))).toBe(false);
    expect(classifyHazard({ ...numbered, superCategories: ["Toys"] }).label).toBe("Magnet ingestion");
  });

  it("leaves out safety reports about products stopped before sale", () => {
    expect(includeOpssNotice({ title: "Product Recall: X (1)", product_alert_type: "product-recall", product_measure_type: ["import-rejected-at-border"] })).toBe(true);
    expect(includeOpssNotice({ title: "Product Safety Report: X (1)", product_alert_type: "product-safety-report", product_measure_type: ["import-rejected-at-border", "destruction-of-the-product"] })).toBe(false);
    expect(includeOpssNotice({ title: "Product Safety Report: X (1)", product_alert_type: "product-safety-report", product_measure_type: ["import-rejected-at-border", "removal-of-listing-by-online-marketplace"] })).toBe(true);
    expect(includeOpssNotice({ title: "Product Safety Alert: Water Beads (PSA7)", product_alert_type: "product-safety-alert" })).toBe(true);
  });

  it("only treats a dated or explained withdrawal as resolved", () => {
    expect(parseOpssNotice({ ...opss.recall, withdrawn_notice: {} }).status).toBe("active");
    expect(parseOpssNotice({ ...opss.recall, withdrawn_notice: { explanation: "Published in error", withdrawn_at: "2026-12-01T00:00:00Z" } }).status).toBe("resolved");
  });

  it("reads free-text table labels", () => {
    expect(opssField("Amazon ASINs")).toBe("model");
    expect(opssField("eBay item no.")).toBe("model");
    expect(opssField("Barcodes/ISBN")).toBe("barcode");
    expect(opssField("Affected batch code")).toBe("batch");
    expect(opssField("Amazon Listing name")).toBe("listing");
    expect(opssField("Online Marketplace")).toBe("shop");
    expect(opssField("Product Report and Image")).toBe("skip");
  });

  it("imports listed notices and resolves a tracked recall GOV.UK no longer has", async () => {
    const row = (content: typeof opss.recall, measures: string[]) => ({ content_id: content.content_id, link: content.base_path, title: content.title,
      product_alert_type: content.details.metadata.product_alert_type, product_measure_type: measures });
    const border = { ...row(opss.columnReport, ["destruction-of-the-product", "import-rejected-at-border"]) };
    const previous = parseOpssNotice({ ...opss.recall, content_id: "00000000-0000-4000-8000-000000000001", base_path: "/product-safety-alerts-reports-recalls/product-recall-gone-1234-5678" });
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = new URL(String(input));
      if (url.pathname === "/api/search.json") return jsonResponse({ results: [row(opss.recall, ["recall-of-product-from-end-users"]), border, row(opss.listingReport, ["removal-of-listing-by-online-marketplace"])], total: 3, start: 0 });
      const path = url.pathname.replace(/^\/api\/content/, "");
      const content = [opss.recall, opss.listingReport].find((item) => item.base_path === path);
      return content ? jsonResponse(content) : jsonResponse({ error: "not found" }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    const incidents = await opssToySource.fetchIncidents([], [{ sourceId: previous.sourceId, slug: previous.slug, originalSourceData: previous.originalSourceData }]);
    expect(incidents.map((incident) => [incident.sourceId, incident.status])).toEqual([
      [opss.recall.content_id, "active"],
      [opss.listingReport.content_id, "reported"],
      [previous.sourceId, "resolved"],
    ]);
    // The border-only report is filtered from the listing, so its page is never fetched.
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes(opss.columnReport.base_path))).toBe(false);
  });

  it("refuses a listing whose count changes while paging", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ results: calls++ === 0 ? Array.from({ length: 500 }, (_, index) => ({
      content_id: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`, link: `/product-safety-alerts-reports-recalls/x-${index}`, title: `Product Recall: X (${index})` })) : [], total: calls === 1 ? 501 : 502 })));
    await expect(opssToySource.fetchIncidents()).rejects.toThrow(/changed while paging/);
  });
});

describe("CPSC toy recalls", () => {
  it("picks toys out of every consumer product recall", () => {
    expect(isCpscToyRecall(cpsc.magnetRobots)).toBe(true);
    expect(isCpscToyRecall(cpsc.teether)).toBe(true);
    expect(isCpscToyRecall(cpsc.plush)).toBe(true);
    expect(isCpscToyRecall(cpsc.pajamas)).toBe(false);
    expect(isToyRecall({ title: "Acme Recalls Toy Haulers Due to Fire Hazard", productTypes: [], productNames: [], hazard: "" })).toBe(false);
    expect(isToyRecall({ title: "Baby Bath Seats Recalled", productTypes: ["Baby Bathtub Seats or Rings (Not Toys)"], productNames: [], hazard: "" })).toBe(false);
  });

  it("uses the notice URL when the API serves another recall's title", () => {
    expect(cpsc.mistitledPool.Title).toMatch(/Plush Toys/);
    expect(cpscTitle(cpsc.mistitledPool)).toMatch(/^Sunneday and Blue Bay Above Ground Pools/);
    expect(isCpscToyRecall(cpsc.mistitledPool)).toBe(false);
    expect(cpscTitle(cpsc.magnetRobots)).toBe(cpsc.magnetRobots.Title);
  });

  it("parses a recall into a shareable toy notice", () => {
    const incident = parseCpscRecall(cpsc.magnetRobots);
    expect(incident).toMatchObject({
      slug: "magnetic-robot-toys-cpsc-27096",
      region: "US",
      status: "active",
      authority: "U.S. Consumer Product Safety Commission",
      sourceId: "27096",
      authorityUrl: cpsc.magnetRobots.URL,
      publishedAt: new Date("2026-11-19T00:00:00Z"),
    });
    expect(incident.consumerAdvice).toMatch(/^Consumers should stop using the stick figures immediately/);
    expect(incident.consumerAdvice).toContain("Contact CHE-US by email");
    expect(byType(incident, "retailer").map((target) => target.value)).toEqual(["Amazon"]);
    expect(classifyHazard({ ...incident, superCategories: ["Toys"] }).label).toBe("Magnet ingestion");
    expect(recallName(incident)).toMatchObject({ company: "CHE-US", product: "Magnetic Robot Toys", reason: "Risk of serious injury or death from magnet ingestion" });
    expect(publicOfficialSource(incident)).toEqual({ url: cpsc.magnetRobots.URL, label: "Official source" });
  });

  it("reads item numbers and batch codes CPSC names in the description", () => {
    const incident = parseCpscRecall(cpsc.teether);
    expect(byType(incident, "model")).toContainEqual(expect.objectContaining({ notes: "Item number", value: "2012261001" }));
    expect(byType(incident, "batch").map((target) => target.value)).toContain("0925");
    const categories = toyBrowseCategories(incident);
    expect(categories).toEqual(["Baby & toddler toys"]);
    expect(incidentSuperCategories({ source: "Toys", title: incident.title, categories })).toEqual(["Baby", "Toys"]);
  });

  it("reads a quoted SKU with no number label", async () => {
    const { cpscDescriptionCodes } = await import("@/lib/incidents/cpsc");
    expect(cpscDescriptionCodes("SKU “sk25070936134444119” is located on the upper right corner.").models).toEqual([{ label: "SKU", value: "sk25070936134444119" }]);
  });

  it("retries the API's error-shaped HTTP 200 responses, then fails the run", async () => {
    vi.useFakeTimers({ now: new Date("2021-06-01T00:00:00Z") });
    const error = [{ RecallID: 0, Title: "Error retrieving Recalls: The underlying provider failed on Open." }];
    const fetchMock = vi.fn(async () => jsonResponse(error));
    vi.stubGlobal("fetch", fetchMock);
    const run = cpscToySource.fetchIncidents();
    const assertion = expect(run).rejects.toThrow(/CPSC API failed for 2021: Error retrieving Recalls/);
    await vi.runAllTimersAsync();
    await assertion;
    expect(fetchMock).toHaveBeenCalledTimes(3);

    fetchMock.mockReset();
    fetchMock.mockImplementationOnce(async () => jsonResponse(error)).mockImplementation(async () => jsonResponse([cpsc.magnetRobots, cpsc.pajamas]));
    const retried = cpscToySource.fetchIncidents();
    await vi.runAllTimersAsync();
    expect((await retried).map((incident) => incident.sourceId)).toEqual(["27096"]);
  });
});

describe("toy labels", () => {
  it("tags the main hazard, not product names or secondary risks", () => {
    expect(classifyToyHazard({ title: "Melissa & Doug Recalls Fire Truck Activity Board Toys Due to Risk of Serious Injury from Choking Hazard" })).toMatchObject({ label: "Choking risk" });
    expect(classifyToyHazard({ title: "Product Recall: Crystal Mud Tub", hazard: "The product presents a chemical risk due to excessive levels of boron and lead. It may also cause choking." })).toMatchObject({ label: "Excess boron" });
    expect(classifyToyHazard({ title: "x", hazard: "The product presents a serious risk of injuries and asphyxiation. If swallowed the water beads expand." })).toMatchObject({ label: "Water beads" });
    expect(classifyToyHazard({ title: "x", hazard: "The product presents an asphyxiation risk as the polymer cords have lengths of 295mm." })).toMatchObject({ label: "Strangulation risk" });
    expect(classifyToyHazard({ title: "x", hazard: "The battery compartment can open, releasing the button cell batteries." })).toMatchObject({ label: "Button battery" });
    expect(classifyToyHazard({ title: "x", hazard: "The product does not meet the requirements of the Toys (Safety) Regulations 2011." })).toMatchObject({ label: "Fails safety rules" });
    expect(classifyToyHazard({ title: "JAKKS Pacific Recalls Ride-On Racer Car Toys Due to Crash Hazard" })).toMatchObject({ label: "Injury risk" });
    expect(classifyToyHazard({ title: "Product Recall: Bath Book", hazard: "The coating can flake. The baby may place the flakes in their mouth and swallow them." })).toMatchObject({ label: "Choking risk" });
    // Food notices keep the food rules.
    expect(classifyHazard({ title: "Snack bars", hazard: "Possible choking hazard from hard plastic pieces" })).toMatchObject({ kind: "foreign" });
  });

  it("groups toys by what they are", () => {
    expect(toyCategory("Toys – Fancy Dress Accessories (Non Powered)\nLight-Up Princess Costume")).toBe("Dress-up & costumes");
    expect(toyCategory("Wooden baby rattle with magnets")).toBe("Baby & toddler toys");
    expect(toyCategory("Rainbow Mystery Squishy Bun")).toBe("Slime, squishy & sensory");
    expect(toyCategory("Magnetic Building Cubes")).toBe("Magnetic & building toys");
    expect(toyCategory("Remote Controlled Toy Boat")).toBe("Electronic & light-up toys");
    expect(toyCategory("Mystery item", "A plush unicorn")).toBe("Soft toys & dolls");
    expect(toyCategory("Mystery item")).toBe("Other toys");
  });

  it("names shops without reading ordinary words as shops", () => {
    expect(toyShops("Sold Online At: Amazon.com and Walmart.com from April 2025")).toEqual(["Amazon", "Walmart"]);
    expect(toyShops("Recalled by Rayland and Tesco. Sold via eBay, OnBuy and Wish.com")).toEqual(["eBay", "Wish", "OnBuy", "Tesco"]);
    expect(toyShops("The toy is aimed at the target age group and should not be next to a fire")).toEqual([]);
  });

  it("reads OPSS and CPSC titles", () => {
    expect(recallName({ title: "Product Recall: Hoot Christmas Light Up Bouncy Ball (2611-0142)" })).toEqual({ product: "Hoot Christmas Light Up Bouncy Ball" });
    expect(recallName({ title: "Product Safety Alert: Water Beads (PSA7)" })).toEqual({ product: "Water Beads", notice: "alert" });
    expect(recallName({ title: "Magnetic Building Sticks Sets Recalled Due to Ingestion Hazard; Violation of Federal Regulations for Toy Magnets" }))
      .toEqual({ product: "Magnetic Building Sticks Sets", reason: "Ingestion hazard" });
    expect(recallName({ title: "ZMC Group Expands Recall of Light-Up Children’s Toys Due to Risk of Serious Injury or Death from Battery Ingestion" }))
      .toMatchObject({ company: "ZMC Group", product: "Light-Up Children’s Toys" });
    expect(recallReason({ product: "Teether" }, { kind: "other", label: "Button battery" })).toBe("Recalled for a button battery risk");
  });
});

describe("toy recalls in the backend", () => {
  const item = (incident: ReturnType<typeof parseOpssNotice>, sourceKey: string) => ({ ...serialiseSourceIncident(incident), sourceKey });

  it("browses toys under their own tab, keeps them out of pack checks and tracks OPSS recalls", async () => {
    const backend = createBackend();
    await backend.mutation(internal.incidents.upsertBatch, { items: [
      item(parseOpssNotice(opss.recall), "opss-toys"),
      item(parseOpssNotice(opss.listingReport), "opss-toys"),
      item(parseCpscRecall(cpsc.magnetRobots), "cpsc-toys"),
      item(parseCpscRecall(cpsc.teether), "cpsc-toys"),
    ] });

    const uk = await backend.query(api.browse.list, { region: "UK", filters: { q: "" } });
    expect(uk.total).toBe(2);
    expect(uk.facets.tabs).toEqual(["Toys"]);
    const recall = uk.rows.find((row) => row.slug.startsWith("product-recall-hoot"));
    expect(recall).toMatchObject({ superCategories: ["Toys"], hazard: { label: "Mould or bacteria" } });
    // Model codes and barcodes are searchable, so a code from the box finds its notice.
    expect((await backend.query(api.browse.list, { region: "UK", filters: { q: "TOY13530" } })).total).toBe(1);
    expect((await backend.query(api.browse.list, { region: "UK", filters: { q: "5063435135308 33244" } })).rows).toEqual([recall]);
    expect((await backend.query(api.browse.list, { region: "UK", filters: { q: "", store: "Amazon" } })).total).toBe(1);

    const us = await backend.query(api.browse.list, { region: "US", filters: { q: "", type: "Toys" } });
    expect(us.total).toBe(2);
    expect(us.facets.tabs).toEqual(["Baby", "Toys"]);
    expect(us.facets.categories).toEqual(expect.arrayContaining([{ key: "Baby & toddler toys", count: 1 }, { key: "Magnetic & building toys", count: 1 }]));
    expect(us.top).toBeNull();

    for (const region of ["UK", "US"] as const) {
      const checked = await backend.query(api.incidents.getActivePage, { region, cursor: null, snapshot: true });
      expect(checked.page).toEqual([]);
      const status = await backend.query(api.incidents.getDatasetStatus, { region });
      expect(JSON.stringify(status)).not.toMatch(/opss|cpsc/i);
    }

    const tracked = await backend.query(internal.incidents.getActiveSourceIdsPage, { sourceKey: "opss-toys", cursor: null });
    expect(tracked.ids).toEqual([opss.recall.content_id]);
    expect(tracked.trackedNotices[0].originalSourceData).toMatchObject({ base_path: opss.recall.base_path });
  });
});
