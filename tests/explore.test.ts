import { afterEach, describe, expect, it, vi } from "vitest";
import { api, internal } from "@backend/api";
import { version } from "@backend/lib/explore_archive";
import { parseCatalogue, parseFeed, feeds } from "@backend/lib/explore_feeds";
import { changes, csv } from "@/lib/explore/model";
import { filters, urlFor } from "@/lib/explore/params";
import { entityId, names, searchEvidence, studies } from "@/lib/explore/studies";
import { createBackend } from "./backend-harness";

const now = Date.parse("2026-10-12T20:00Z");
const base = { q: "", page: 1 };
const slug = "biscuit-recall";
async function observe(
  t: ReturnType<typeof createBackend>,
  i: number,
  batch: string,
  status: "partial" | "failed" | "success" = "success",
  raw = batch,
) {
  const runId = await t.mutation(internal.incidents.beginRun, {
    source: "fsa",
    sourceName: "Food Standards Agency",
    region: "UK",
    scope: "Official warnings",
  });
  const record = {
    title: "Biscuit recall",
    slug,
    authority: "Food Standards Agency",
    authorityUrl: "https://alerts.food.gov.uk/news-alerts/alert/FSA-AA-1-2026",
    sourceId: "FSA-AA-1-2026",
    sourceKey: "fsa",
    sourceRunId: runId,
    region: "UK" as const,
    status: "active" as const,
    summary: "Check the pack",
    consumerAdvice: "Return",
    startsAt: now,
    publishedAt: now,
    updatedAt: now,
    retrievedAt: now + 1000 * i,
    severity: "high" as const,
    confidence: 1,
    isDemo: false,
    originalSourceData: { raw, private: "secret" },
    targets: [
      {
        type: "batch" as const,
        value: batch,
        groupId: "group-1",
        valueNormalized: batch,
        matchType: "exact" as const,
        confidence: 1,
        weight: 70,
      },
    ],
  };
  const { created, updated } = await t.mutation(internal.incidents.upsertBatch, { items: [record] });
  expect((await t.query(internal.explore.pending, {})).some((row) => row.item?.observed === record.retrievedAt)).toBe(
    false,
  );
  await t.mutation(internal.incidents.finishRun, { runId, status, incidentsFound: 1, created, updated, errors: [] });
}
const rss = (item = "Test &amp; recall", url = "https://recalls-rappels.canada.ca/en/alert-recall/test") =>
  "<rss><channel><item><title>" +
  item +
  "</title><guid>123</guid><link>" +
  url +
  "</link><pubDate>Thu, 5 Mar 2026 13:21:52 +0100</pubDate></item></channel></rss>";

afterEach(() => vi.unstubAllGlobals());
describe("Explore archive", () => {
  it("publishes successful observations in order and preserves a reversion and extraction correction", async () => {
    const put = vi.fn(async () => undefined);
    const t = createBackend({ put, get: async () => null, delete: async () => undefined });
    await observe(t, 1, "A");
    await observe(t, 2, "A");
    await observe(t, 3, "B");
    await observe(t, 4, "A");
    await observe(t, 5, "C", "success", "A");
    await t.action(internal.explore.refresh, {});
    await t.finishAllScheduledFunctions();
    await t.action(internal.explore.refresh, {});
    const versions = await t.query(api.explore.history, { slug });
    expect(versions.map((v) => v.notice.facts[0].value)).toEqual(["C", "A", "B", "A"]);
    expect(versions[0].raw).toBe(versions[1].raw);
    expect(versions[0].digest).not.toBe(versions[1].digest);
    expect(versions[1].digest).toBe(versions[3].digest);
    expect((await t.query(api.explore.browse, { ...base, revisions: true })).total).toBe(3);
    expect((await t.query(api.explore.browse, { ...base, revisions: true, change: "Codes and dates" })).total).toBe(2);
    expect(versions[0].edits).toEqual(["Correction"]);
    expect(versions[1].edits).toEqual(["Codes and dates"]);
    const historic = await t.query(api.explore.browse, {
      ...base,
      snapshot: versions[1].id,
      change: "Codes and dates",
    });
    expect(historic.rows).toEqual([versions[1]]);
    expect((await t.query(api.explore.browse, { ...base, asOf: "2026-10-11" })).total).toBe(0);
    expect((await t.query(api.explore.directory, base)).entries).toEqual([
      { role: "Batch", value: "C", total: 1, first: "2026-10-12", last: "2026-10-12" },
    ]);
    expect(versions[1].previous).toBe(versions[2].id);
    expect(changes(versions[2].notice, versions[1].notice).map((d) => d.field)).toEqual(["Removed", "Added"]);
    expect(JSON.stringify([versions, put.mock.calls])).not.toContain("secret");
    expect(put).toHaveBeenCalledTimes(4);
    expect(await t.query(api.explore.history, { key: versions[0].key, id: versions[2].id })).toEqual([versions[2]]);
    expect(await t.query(api.explore.history, { slug, before: versions[2].observed })).toEqual([versions[3]]);
    const results = await t.query(api.explore.browse, {
      ...base,
      q: "BISCUIT",
      changed: true,
      country: "UK",
      role: "Batch",
      entity: "C",
    });
    expect(results.rows).toEqual([versions[0]]);
    expect(results.months).toEqual([{ month: "2026-10", total: 1, source: "fsa" }]);
    for (const more of [
      { q: "%" },
      { country: "IE" as const },
      { role: "Producer" as const },
      { from: "2026-10-13" },
      { entity: "B" },
    ])
      expect((await t.query(api.explore.browse, { ...base, ...more })).total).toBe(0);
    expect((await t.query(api.explore.health, {})).pending).toBe(0);
  });
  it("holds back unsuccessful runs and retries an interrupted storage write", async () => {
    const t = createBackend({
      put: vi.fn(async () => undefined).mockRejectedValueOnce(new Error("offline")),
      get: async () => null,
      delete: async () => undefined,
    });
    await observe(t, 1, "D", "failed");
    await observe(t, 2, "E", "partial");
    await t.action(internal.explore.refresh, {});
    await t.finishAllScheduledFunctions();
    expect((await t.query(api.explore.browse, base)).total).toBe(0);
    await observe(t, 3, "F");
    await expect(t.action(internal.explore.refresh, {})).rejects.toThrow("offline");
    expect((await t.query(api.explore.health, {})).pending).toBe(1);
    await t.action(internal.explore.refresh, {});
    expect(await t.query(api.explore.history, { slug })).toHaveLength(1);
  });
  it("retries an unchanged item from a partial run under the next successful run", async () => {
    const t = createBackend();
    await observe(t, 1, "A", "partial");
    await t.action(internal.explore.refresh, {});
    expect((await t.query(api.explore.health, {})).unconfirmed).toBe(1);
    await observe(t, 2, "A");
    await t.action(internal.explore.refresh, {});
    expect((await t.query(api.explore.health, {})).unconfirmed).toBe(0);
    expect((await t.query(api.explore.history, { slug })).map((v) => v.observed)).toEqual([now + 2000]);
  });
  it("rejects stale backfills and keeps searchable historical snapshots from later updates", async () => {
    const t = createBackend();
    const listing = parseFeed("cfia", rss())[0];
    const items = [{ ...listing, source: "cfia" as const }];
    await t.mutation(internal.explore.backfill, { items, observed: now });
    const revised = {
      ...listing,
      title: "Revised",
      detail: "Another product",
      facts: [{ role: "Product" as const, value: "Food" }],
    };
    await t.mutation(internal.explore.commit, {
      items: [version(revised, now + 86400000)],
      attempted: now + 86400000,
      failed: false,
      ack: [],
    });
    await t.mutation(internal.explore.backfill, { items, observed: now + 2 * 86400000 });
    expect((await t.query(api.explore.browse, { ...base, asOf: "2026-10-12" })).rows[0].notice.title).toBe(
      listing.title,
    );
    const current = (await t.query(api.explore.browse, base)).rows[0];
    expect(current.notice.title).toBe("Revised");
    expect(current.edits).toEqual(["Products", "Wording"]);
    expect(await t.query(api.explore.history, { key: current.key })).toHaveLength(2);
    await expect(
      t.mutation(internal.explore.backfill, {
        items: [{ ...items[0], url: "https://example.test/test" }],
        observed: now,
      }),
    ).rejects.toThrow();
  });
  it("keeps the last good feed on partial or invalid responses", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(new Response(rss())).mockResolvedValueOnce(new Response("<rss>"));
    vi.stubGlobal("fetch", fetch);
    const t = createBackend();
    const args = { source: "cfia" as const };
    await t.action(internal.explore.refresh, args);
    expect(fetch.mock.calls[0][0]).toBe(feeds.cfia);
    await expect(t.action(internal.explore.refresh, args)).rejects.toThrow();
    expect((await t.query(api.explore.health, {})).runs[0]).toMatchObject({
      failed: 1,
      items: 1,
      succeeded: expect.any(Number),
    });
    const rows = (await t.query(api.explore.browse, { ...base, ...args })).rows;
    expect(rows[0].notice).toMatchObject({ reference: "123", published: "2026-03-05", title: "Test & recall" });
  });
});

describe("Explore sources and evidence", () => {
  it("rejects malformed feeds, off-site links and XML declarations that define entities", () => {
    for (const payload of [
      rss("item", "https://example.org/alert"),
      "<rss/>",
      rss().slice(0, -8),
      "<!DOCTYPE test>" + rss(),
      rss().replace("Mar", "Bad"),
    ])
      expect(() => parseFeed("cfia", payload)).toThrow();
    expect(() => parseFeed("rappel", '{"results":[],"total_count":2}')).toThrow();
    expect(() => parseFeed("fsai", '<a href="/news-and-alerts/food-alerts/test" title="Alert">')).toThrow();
  });
  it("requires source-specific patterns and keeps unknown dates unknown", () => {
    const html = (sample: string) => "<html>" + sample + "</html>";
    expect(
      parseFeed("fsai", html('<a href="/news-and-alerts/food-alerts/test" title="Irish alert">x</a>'))[0].published,
    ).toBeNull();
    expect(parseFeed("mat", html('<a href="/tilbakekallinger/test">Tilbakekalling</a>'))[0].title).toBe(
      "Tilbakekalling",
    );
    expect(
      parseFeed(
        "fi",
        html(
          '<p class="content-list-block__date">2. lokakuuta 2025</p><h3><a href="/takaisinvedot/test">Ruoka</a></h3>',
        ),
      )[0].published,
    ).toBe("2025-10-02");
    expect(
      parseFeed(
        "cfs",
        html('<tr class="datarow"><td>2.3.2026</td><td><a href="/english/whatsnew/whatsnew_fa/1">Test</a></td></tr>'),
      )[0].published,
    ).toBe("2026-03-02");
    for (const source of ["fsanz", "sfa"] as const)
      expect(parseFeed(source, rss("Test", new URL("/recalls/test", feeds[source]).href))[0].published).toBe(
        "2026-03-05",
      );
  });
  it("keeps grouped codes, dates and catalogue dates in their original scopes", () => {
    const row = {
      numero_fiche: "2026-01-01",
      date_publication: "2026-01-10",
      categorie_produit: "alimentation",
      lien_vers_la_fiche_rappel: "https://rappel.conso.gouv.fr/fiche/1",
      identification_produits: ["123$X$DLC$2026-01-29$", "456$Y$DLC$2026-01-24$"],
    };
    const [record] = parseCatalogue("rappel", [row], "2026-01-01");
    expect(record.facts.map((f) => [f.value, f.group])).toEqual([
      ["123", "1"],
      ["X", "1"],
      ["456", "2"],
      ["Y", "2"],
    ]);
    const [item] = parseCatalogue(
      "cfia",
      [
        {
          Organization: "CFIA",
          NID: "87",
          Title: "Alert",
          URL: "https://recalls-rappels.canada.ca/en/alert-recall/test",
          Product: null,
          Category: "Snacks",
          Issue: "Issue",
          "Last updated": "2026-03-11",
        },
        { Organization: "Other" },
      ],
      "2025-01-01",
    );
    expect(item).toMatchObject({ published: null, updated: "2026-03-11" });
  });
  it("has reproducible search URLs and escapes export cells", () => {
    const args = filters({ q: "  A & B ", country: "US", page: "3", changed: "1" });
    expect(filters(Object.fromEntries(new URL(urlFor("/explore", args), "https://test.invalid").searchParams))).toEqual(
      args,
    );
    expect(() => filters({ from: "2025-04-03", to: "2025-04-01" })).toThrow();
    expect(() => filters({ country: "GB" })).toThrow();
    expect(csv([['"a"', "\t=formula", "@name"]])).toBe('\ufeff"""a""","\'\t=formula","\'@name"');
  });
  it("keeps documented relationships distinct and chronologically navigable", () => {
    expect(studies).toHaveLength(12);
    expect(new Set(names.map(entityId)).size).toBe(names.length);
    expect(new Set(studies.map((s) => s.id)).size).toBe(studies.length);
    for (const { events } of studies) {
      expect(events.map((e) => e.date)).toEqual(events.map((e) => e.date).sort());
      for (const e of events) expect(new URL(e.url).protocol).toBe("https:");
    }
    expect(searchEvidence("cucumber", "CA").some((r) => r.event.date === "2024-12-04")).toBe(true);
  });
});
