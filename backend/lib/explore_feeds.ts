import { XMLParser, XMLValidator } from "fast-xml-parser";
import { z } from "zod";
import { noticeSchema, type Fact, type Notice } from "../../src/lib/explore/model";
import { fetchOfficialText } from "../../src/lib/incidents/official-source-http";

export const feeds = {
  cfia: "https://recalls-rappels.canada.ca/en/feed/cfia-alerts-recalls",
  fsanz: "https://www.foodstandards.gov.au/food-recalls-rss.xml",
  sfa: "https://www.sfa.gov.sg/rss/annual-listing-food-alerts",
  rappel:
    "https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/rappelconso-v2-gtin-espaces/records?where=categorie_produit%3D%22alimentation%22&order_by=date_publication%20desc&limit=100",
  fsai: "https://www.fsai.ie/news-and-alerts/food-alerts",
  cfs: "https://www.cfs.gov.hk/english/whatsnew/whatsnew_fa/whatsnew_fa.html",
  mat: "https://www.mattilsynet.no/tilbakekallinger",
  fi: "https://www.ruokavirasto.fi/elintarvikkeet/ohjeita-kuluttajille/takaisinvedot/",
};
export type Feed = keyof typeof feeds;
export const feedIds = Object.keys(feeds) as [Feed, ...Feed[]];

const entities: Record<string, string> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " " };
function clean(s: string) {
  return s
    .replace(/<!--[\s\S]*?-->|<[^>]*>/g, " ")
    .replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (whole, name: string) => {
      if (name.startsWith("#")) return String.fromCodePoint(Number(name.slice(1).replace(/^x/i, "0x")));
      return entities[name] ?? whole;
    })
    .replace(/\s+/g, " ")
    .trim();
}
function dated(year: string, month: number, date: string) {
  return z.iso.date().parse([year, String(month).padStart(2, "0"), date.padStart(2, "0")].join("-"));
}
function calendarDay(text: string) {
  if (/^\d{4}-\d\d-\d\d/.test(text)) return z.iso.date().parse(text.slice(0, 10));
  const date = /(?:^|\s)(\d{1,2}) ([A-Za-z]{3}) (\d{4})\b/.exec(text);
  if (!date) throw new Error("Unrecognised publication date");
  return dated(date[3], "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ").indexOf(date[2]) + 1, date[1]);
}

type Item = {
  url: string;
  title: string;
  published: string | null;
  reference?: string;
  revision?: string;
  updated?: string;
  detail?: string;
  facts?: Fact[];
};
function rss(text: string): Item[] {
  if (/<!DOCTYPE|<!ENTITY/i.test(text) || XMLValidator.validate(text) !== true) throw new Error("Invalid RSS");
  const parsed = new XMLParser({ parseTagValue: false, isArray: (_, path) => path === "rss.channel.item" }).parse(text);
  return z
    .array(z.object({ title: z.string(), link: z.string(), pubDate: z.string(), guid: z.string().optional() }))
    .parse(parsed.rss?.channel?.item)
    .map((row) => ({
      url: row.link,
      reference: row.guid,
      title: clean(row.title),
      published: calendarDay(row.pubDate),
    }));
}
function france(text: string, bulk = false): Item[] {
  const { results, total_count } = z
    .object({
      total_count: z.number().int(),
      results: z.array(
        z.object({
          numero_fiche: z.string(),
          numero_version: z.number().int().optional(),
          sous_categorie_produit: z.string().nullish(),
          identification_produits: z.array(z.string()).nullish(),
          date_publication: z.string(),
          lien_vers_la_fiche_rappel: z.string(),
          categorie_produit: z.literal("alimentation"),
          libelle: z.string().nullish(),
          marque_produit: z.string().nullish(),
          modeles_ou_references: z.string().nullish(),
          motif_rappel: z.string().nullish(),
          marque_salubrite: z.string().nullish(),
          distributeurs: z.string().nullish(),
          zone_geographique_de_vente: z.string().nullish(),
        }),
      ),
    })
    .parse(JSON.parse(text));
  if (results.length !== (bulk ? total_count : Math.min(100, total_count)))
    throw new Error("Incomplete French listing");
  return results.map((row) => {
    const facts: Fact[] = [];
    const add = (role: Fact["role"], value?: string | null) => {
      if (value?.trim()) facts.push({ role, value: value.trim().slice(0, 500) });
    };
    add("Brand", row.marque_produit);
    add("Product", row.modeles_ou_references);
    add("Approval", row.marque_salubrite);
    add("Distribution", row.distributeurs);
    add("Sales area", row.zone_geographique_de_vente);
    add("Category", row.sous_categorie_produit);
    const identifiers = row.identification_produits ?? [];
    // Keep the same subset if a long listing is reordered across refreshes.
    for (const [index, identifier] of identifiers.slice().sort().slice(0, 40).entries()) {
      const [gtin, lot, kind, start, end] = identifier.split("$").map((v) => v.trim());
      const group = String(index + 1);
      const period = [kind, start, end].filter(Boolean).join(" ").slice(0, 80) || undefined;
      if (gtin && gtin.length <= 100) facts.push({ role: "GTIN", value: gtin, group, period });
      if (lot && lot.length <= 180) facts.push({ role: "Lot", value: lot, group, period });
      if (JSON.stringify(facts).length > 10000) break;
    }
    return {
      url: row.lien_vers_la_fiche_rappel,
      reference: row.numero_fiche,
      revision: row.numero_version?.toString(),
      title: row.libelle || row.modeles_ou_references || row.marque_produit || row.numero_fiche,
      published: calendarDay(row.date_publication),
      detail: row.motif_rappel ?? "",
      facts,
    };
  });
}
function listing(source: Feed, text: string): Item[] {
  if (source === "rappel") return france(text);
  if (source === "cfia" || source === "fsanz" || source === "sfa") return rss(text);
  if (!/<\/html\s*>/i.test(text)) throw new Error("Incomplete listing");
  if (source === "fsai")
    return Array.from(
      text.matchAll(/<a\b[^>]*href="(\/news-and-alerts\/food-alerts\/[^"]+)"[^>]*title="([^"]+)"/gi),
      (m) => ({ url: m[1], title: clean(m[2]), published: null }),
    );
  if (source === "mat")
    return Array.from(text.matchAll(/<a\b[^>]*href="(\/tilbakekallinger\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi), (m) => ({
      url: m[1],
      title: clean(m[2]),
      published: null,
    }));
  if (source === "fi") {
    const months =
      "tammikuuta helmikuuta maaliskuuta huhtikuuta toukokuuta kesäkuuta heinäkuuta elokuuta syyskuuta lokakuuta marraskuuta joulukuuta".split(
        " ",
      );
    return Array.from(
      text.matchAll(
        /<p class="content-list-block__date">([^<]+)<\/p>\s*<h3[^>]*>\s*<a[^>]*href="([^"]*\/takaisinvedot[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi,
      ),
      (m) => {
        const [date, month, year] = clean(m[1]).split(" ");
        return {
          url: m[2],
          title: clean(m[3]),
          published: dated(year, months.indexOf(month) + 1, date.replace(".", "")),
        };
      },
    );
  }
  return Array.from(text.matchAll(/<tr class="datarow"[^>]*>([\s\S]*?)<\/tr>/gi)).flatMap((row) => {
    const stamp = /(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(row[1]);
    if (!stamp) throw new Error("Missing CFS date");
    return Array.from(
      row[1].matchAll(/href="(\/english\/whatsnew\/whatsnew_fa\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi),
      (m) => ({ url: m[1], title: clean(m[2]), published: dated(stamp[3], Number(stamp[2]), stamp[1]) }),
    );
  });
}
export function parseFeed(source: Feed, text: string): Notice[] {
  const rows = listing(source, text);
  if (!rows.length || rows.length > 500) throw new Error("Unexpected listing size");
  return normalise(source, rows);
}
function normalise(source: Feed, rows: Item[]) {
  const expected = source === "rappel" ? "https://rappel.conso.gouv.fr" : new URL(feeds[source]).origin;
  const notices = new Map<string, Notice>();
  for (const row of rows) {
    const url = new URL(row.url, feeds[source]);
    if (url.origin !== expected || url.username || url.password || url.pathname === "/")
      throw new Error("Invalid notice link");
    const reference = row.reference || url.pathname;
    const notice = noticeSchema.parse({
      ...row,
      reference,
      title: row.title.trim().slice(0, 600),
      detail: row.detail?.slice(0, 2200) ?? "",
      source,
      url: url.href,
      status: "Listed",
      facts: row.facts ?? [],
      limited: true,
    });
    if (notices.has(reference) && JSON.stringify(notices.get(reference)) !== JSON.stringify(notice))
      throw new Error("Conflicting reference");
    notices.set(reference, notice);
  }
  return [...notices.values()];
}

export async function fetchListing(source: Feed) {
  return parseFeed(source, await fetchOfficialText(feeds[source], { sourceName: source, timeoutMs: 12000 }));
}

// Bulk catalogues are processed by an operator in Node. Never bring entire
// multi-year catalogues into a request or a scheduled Worker invocation.
export function parseCatalogue(source: "cfia" | "rappel", data: unknown, since: string) {
  z.iso.date().parse(since);
  const rows = z.array(z.record(z.string(), z.unknown())).nonempty().parse(data);
  if (source === "rappel") {
    const items = france(JSON.stringify({ results: rows, total_count: rows.length }), true);
    return normalise(
      source,
      items.filter((item) => item.published && item.published >= since),
    );
  }
  const canadian = z.object({
    NID: z.string().regex(/^\d+$/),
    Title: z.string(),
    URL: z.string(),
    Product: z.string().nullable(),
    Category: z.string(),
    Issue: z.string(),
    "Last updated": z.iso.date(),
  });
  const entries = rows
    .filter((r) => r.Organization === "CFIA")
    .map((r) => canadian.parse(r))
    .filter((r) => r["Last updated"] >= since);
  return normalise(
    source,
    entries.map((r) => ({
      title: clean(r.Title),
      url: r.URL,
      reference: r.NID,
      published: null,
      updated: r["Last updated"],
      detail: clean(r.Issue),
      facts: [
        { role: "Product" as const, value: clean(r.Product ?? "").slice(0, 500) },
        { role: "Category" as const, value: clean(r.Category).slice(0, 500) },
      ].filter((f) => f.value),
    })),
  );
}
