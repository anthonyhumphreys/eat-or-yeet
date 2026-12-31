import { describe, expect, it } from "vitest";

import { parseFdaAnnouncementDetail, parseFdaAnnouncementRows } from "@/lib/incidents/fda-announcements";
import { matchIncident } from "@/lib/matching/matcher";
import { emptyObservation } from "@/lib/domain/schemas";
import { normaliseCode, normaliseText } from "@/lib/matching/normalise";
import { browseCategories } from "@/lib/incidents/categories";
import gripeWaterRow from "./fixtures/fda-gripe-water.json";

const listingRow = [
  '<time datetime="2026-08-22T04:00:00Z">08/22/2026</time>',
  '<a href="/safety/recalls-market-withdrawals-safety-alerts/everything-sprouts-recall">Everything Sprouts, Calco</a>',
  "Alfalfa Sprouts",
  "Food &amp; Beverages, Foodborne Illness",
  "Potential contamination with Salmonella and E. coli",
  "Everything Sprouts, LLC",
  "",
  "",
];

describe("FDA recall announcements", () => {
  it("imports the dietary-supplement gripe-water notice with its affected lot and advice", () => {
    const rows = parseFdaAnnouncementRows({ data: [gripeWaterRow] });
    expect(rows).toHaveLength(1);
    const incident = parseFdaAnnouncementDetail(rows[0], `
      <h2 id="recall-announcement">Company Announcement</h2>
      <p>Pacific Health Sciences is recalling Baby Sleep Gripe Water.</p>
      <p>Lot Number: 25122bw</p>
      <p>Best Before: 12/2028</p>
      <p>Consumers should stop using the affected lot and discard it or return it.</p>
      <h2>Company Contact Information</h2>
    `);

    expect(incident).toMatchObject({ region: "US", status: "active", hazard: gripeWaterRow[4] });
    expect(incident.targets).toContainEqual(expect.objectContaining({ type: "lot", value: "25122BW" }));
    expect(incident.consumerAdvice).toContain("stop using");
    expect(browseCategories(incident)).toEqual(["Supplements"]);
  });

  it("keeps unrelated FDA product types out of the food and supplement import", () => {
    const rows = ["Drugs", "Medical Devices", "Cosmetics", "Animal &amp; Veterinary"].map((productType) => {
      const row = [...listingRow];
      row[3] = productType;
      return row;
    });
    expect(parseFdaAnnouncementRows({ data: rows })).toEqual([]);
  });

  it("parses the official listing row", () => {
    const rows = parseFdaAnnouncementRows({ data: [listingRow] });

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      brand: "Everything Sprouts, Calco",
      company: "Everything Sprouts, LLC",
      product: "Alfalfa Sprouts",
      terminated: false,
    });
  });

  it("extracts exact GTIN and lot targets from the official announcement", () => {
    const [listing] = parseFdaAnnouncementRows({ data: [listingRow] });
    const incident = parseFdaAnnouncementDetail(listing, `
      <h2 id="recall-announcement">Company Announcement</h2>
      <p>The recalled packages bear the following bar codes: 860014523113, 860014523120 and 850079470149.</p>
      <p>Affected packages have lot numbers: LOT #222, 223, 225, 226, 230.</p>
      <p>Consumers should immediately dispose of affected sprouts and clean any surfaces they touched.</p>
      <h2>Company Contact Information</h2>
    `);

    expect(incident.status).toBe("active");
    expect(incident.pathogen).toBe("Salmonella");
    expect(incident.consumerAdvice).toContain("immediately dispose");
    expect(incident.targets.filter((target) => target.type === "gtin").map((target) => target.value)).toEqual([
      "860014523113",
      "860014523120",
      "850079470149",
    ]);
    expect(incident.targets.filter((target) => target.type === "lot").map((target) => target.value)).toEqual([
      "222",
      "223",
      "225",
      "226",
      "230",
    ]);
  });

  it("accepts a valid 14-digit GTIN from an FDA UPC label", () => {
    const [listing] = parseFdaAnnouncementRows({ data: [[
      '<time datetime="2026-08-29T04:00:00Z">08/29/2026</time>',
      '<a href="/safety/recalls-market-withdrawals-safety-alerts/panorama-produce-recalls-mangoes">Martina</a>',
      "Mangoes",
      "Food &amp; Beverages, Foodborne Illness",
      "Potential contamination with Salmonella",
      "Panorama Produce",
      "",
      "",
    ]] });
    const incident = parseFdaAnnouncementDetail(listing, `
      <h2 id="recall-announcement">Company Announcement</h2>
      <p>The mangoes have PLU 4584 and UPC # 07503061948050.</p>
      <p>Consumers should dispose of them or return them to the place of purchase.</p>
      <h2>Company Contact Information</h2>
    `);

    expect(incident.targets).toContainEqual(expect.objectContaining({ type: "gtin", value: "07503061948050" }));
  });
});

describe("FDA lot evidence boundaries", () => {
  it("uses the labelled Ranch Dip lot, never the package weight or incomplete UPC", () => {
    const [listing] = parseFdaAnnouncementRows({ data: [[
      '<time datetime="2026-12-28T05:00:00Z">12/28/2026</time>',
      '<a href="/safety/recalls-market-withdrawals-safety-alerts/superior-foods-company-issues-allergy-alert-undeclared-egg-hy-vee-brand-ranch-dip">Hy-Vee</a>',
      "Ranch Dip in plastic 11 oz containers.", "Food &amp; Beverages", "Undeclared egg", "Superior Foods Company", "", "",
    ]] });
    // FDA's affected-product table and identifying statement, abridged.
    const html = `
      <h2 id="recall-announcement">Company Announcement</h2>
      <p>Recalling a specific production lot of Hy-Vee brand 11 oz. Ranch Dip.</p>
      <table><tbody>
        <tr><td><strong>Product</strong></td><td>Hy-Vee Ranch Dip, 11 oz.</td></tr>
        <tr><td><strong>Lot code</strong></td><td>32426</td></tr>
        <tr><td><strong>Sell-by date</strong></td><td>January 19, 2027</td></tr>
        <tr><td><strong>Correct Ranch Dip UPC</strong></td><td>75450 84069 8</td></tr>
        <tr><td><strong>Incorrect Fruit Dip UPC</strong></td><td>75450 84073 5</td></tr>
      </tbody></table>
      <p>Consumers should check the lot code and sell-by date regardless of which UPC appears on the container.</p>
      <h2>Company Contact Information</h2>
    `;
    const incident = parseFdaAnnouncementDetail(listing, html);
    const unrelated = parseFdaAnnouncementDetail(listing, html.replace("Hy-Vee Ranch Dip, 11 oz.", "Unrelated product"));
    expect(unrelated.targets.filter(({ type }) => type === "lot")).toEqual([]);
    const table = html.match(/<table>[\s\S]*?<\/table>/)?.[0] ?? "";
    expect(table).not.toBe("");
    const duplicateTable = parseFdaAnnouncementDetail(listing, html.replace(table, table + table));
    expect(duplicateTable.targets.filter(({ type }) => type === "lot")).toEqual([]);
    const lots = incident.targets.filter(({ type }) => type === "lot");
    expect(lots.map(({ value }) => value)).toEqual(["32426"]);
    expect(lots[0].notes).toContain("Sell by date: January 19, 2027");
    expect(lots[0].dateFrom).toBeUndefined(); // sell-by isn't an observation date field
    expect(incident.targets.filter(({ type }) => type === "gtin")).toEqual([]);
    expect(incident.targets.filter(({ type }) => type === "product").every(({ value }) => value === listing.product)).toBe(true);
    const matchable = {
      ...incident, id: "ranch",
      targets: incident.targets.map((target, index) => ({
        ...target, id: String(index), incidentId: "ranch",
        valueNormalized: target.type === "lot" ? normaliseCode(target.value) : normaliseText(target.value),
        matchType: target.matchType ?? "exact" as const,
        notes: target.notes ?? null, dateFrom: target.dateFrom ?? null, dateTo: target.dateTo ?? null,
        weight: target.weight ?? 25, confidence: target.confidence ?? 1,
      })),
    };
    const observation = { ...emptyObservation(), brand: listing.brand, productName: listing.product };
    const wrongLot = matchIncident({ ...observation, lotCode: "11" }, matchable);
    expect(wrongLot?.level).not.toBe("confirmed");
    expect(wrongLot?.reasons.some(({ type }) => type === "lot")).not.toBe(true);
    const correctLot = matchIncident({ ...observation, lotCode: "32426" }, matchable);
    expect(correctLot?.level).not.toBe("confirmed"); // mandatory sell-by remains unresolved
    expect(correctLot?.reasons.some(({ type }) => type === "lot")).toBe(true);
  });

  it("preserves separate labelled lots but not dates, UPCs or package numbers following them", () => {
    const [listing] = parseFdaAnnouncementRows({ data: [listingRow] });
    const incident = parseFdaAnnouncementDetail(listing, `
      <h2 id="recall-announcement">Company Announcement</h2>
      <p>Production lot CCS26229, lot number 26229 printed on the packaging, with a Sell By date of FEB 17 2028 and UPC 617390742863.</p>
      <p>Lot number: 11.</p>
      <p>Lot 222, 11 oz container.</p>
      <p>Lot code 10662 5112 11, Best Before: October 22, 2027.</p>
      <p>The lot number is ABC789, 12/31/2027.</p>
      <p>Lot number of 444, 617390742863.</p>
      <h2>Company Contact Information</h2>
    `);
    expect(incident.targets.filter(({ type }) => type === "lot").map(({ value }) => value)).toEqual(["CCS26229", "26229", "11", "222", "10662 5112 11", "ABC789", "444"]);
    expect(incident.targets.filter(({ type }) => type === "gtin").map(({ value }) => value)).toEqual(["617390742863"]);
  });

  it("does not associate ambiguous or multi-product lot tables with the listing", () => {
    const [listing] = parseFdaAnnouncementRows({ data: [listingRow] });
    const table = `<table>
      <tr><td>Product</td><td>Alfalfa Sprouts</td></tr>
      <tr><td>Lot code</td><td>123</td></tr>
      <tr><td>Sell-by date</td><td>January 19, 2027</td></tr>
    </table>`;
    const html = (body: string) => `<h2 id="recall-announcement">Company Announcement</h2><p>Recall.</p>${body}<h2>Company Contact Information</h2>`;
    expect(parseFdaAnnouncementDetail(listing, html(table + table)).targets.filter(({ type }) => type === "lot")).toEqual([]);
    expect(parseFdaAnnouncementDetail({ ...listing, product: "Sprouts and salad" }, html(table)).targets.filter(({ type }) => type === "lot")).toEqual([]);
  });
});
