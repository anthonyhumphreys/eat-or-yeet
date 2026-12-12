import { z } from "zod";

import { fetchOfficialJson, fetchOfficialResponse } from "@/lib/incidents/official-source-http";
import { decodeHtmlEntities, sourceHtmlToText } from "@/lib/incidents/source-text";
import { exactToyShop, toyShops } from "@/lib/incidents/toys";
import type { IncidentSource, NormalisedIncident, NormalisedTarget, TrackedSourceNotice } from "@/lib/incidents/types";
import { isValidGtin, slugify } from "@/lib/matching/normalise";

// UK toy notices from the Office for Product Safety and Standards (OPSS),
// published on GOV.UK as "Product safety alerts, reports and recalls".
// The search API lists notices; the content API returns each notice's
// metadata and HTML body, whose product table holds the identifiers.

export const OPSS_AUTHORITY = "Office for Product Safety and Standards";
const GOVUK = "https://www.gov.uk";
const FINDER_PATH = "/product-safety-alerts-reports-recalls";
const SEARCH_API = `${GOVUK}/api/search.json`;
const CONTENT_API = `${GOVUK}/api/content`;
const SEARCH_PAGE_SIZE = 500;
const MAX_SEARCH_PAGES = 20;
const DETAIL_CONCURRENCY = 5;
const MAX_GROUPS = 40;
const MAX_FIELD_LENGTH = 300;

// Measures that stop a product before anyone can buy it. A safety report with
// only these measures (an import rejected at the border, say) is not about a
// product someone could own, so it is left out.
const preMarketMeasures = new Set([
  "import-rejected-at-border",
  "destruction-of-the-product",
  "making-marketing-of-product-subject-to-prior-conditions",
]);

const searchRowSchema = z.object({
  content_id: z.string().uuid(),
  link: z.string().startsWith(`${FINDER_PATH}/`),
  title: z.string().trim().min(1),
  product_alert_type: z.string().optional(),
  product_measure_type: z.union([z.array(z.string()), z.string()]).optional(),
}).passthrough();

const searchPageSchema = z.object({
  results: z.array(searchRowSchema),
  total: z.number().int().nonnegative(),
  start: z.number().int().nonnegative().optional(),
}).passthrough();

const contentSchema = z.object({
  content_id: z.string().uuid(),
  base_path: z.string().startsWith(`${FINDER_PATH}/`),
  title: z.string().trim().min(1),
  description: z.string().nullish(),
  first_published_at: z.string(),
  public_updated_at: z.string().nullish(),
  document_type: z.literal("product_safety_alert_report_recall"),
  withdrawn_notice: z.object({ explanation: z.string().nullish(), withdrawn_at: z.string().nullish() }).passthrough().nullish(),
  details: z.object({
    body: z.string(),
    metadata: z.object({
      product_alert_type: z.string().optional(),
      product_category: z.union([z.string(), z.array(z.string())]).optional(),
      product_measure_type: z.union([z.array(z.string()), z.string()]).optional(),
      product_risk_level: z.string().optional(),
      product_recall_alert_date: z.string().optional(),
    }).passthrough(),
  }).passthrough(),
}).passthrough();

export type OpssContent = z.infer<typeof contentSchema>;
type SearchRow = z.infer<typeof searchRowSchema>;
export type OpssNoticeKind = "recall" | "report" | "alert";

function asList(value: string | string[] | undefined): string[] {
  return value === undefined ? [] : Array.isArray(value) ? value : [value];
}

/** Some reports record an end-user recall, and the finder tag can disagree with the published heading. */
export function opssNoticeKind(alertType: string | undefined, title: string, measures?: string | string[]): OpssNoticeKind {
  if (asList(measures).includes("recall-of-product-from-end-users")) return "recall";
  if (/^product recall\b/i.test(title)) return "recall";
  if (/^product safety alert\b/i.test(title)) return "alert";
  if (/^product safety report\b/i.test(title)) return "report";
  if (alertType === "product-recall") return "recall";
  if (alertType === "product-safety-alert") return "alert";
  return "report";
}

/** Recalls and alerts always; safety reports only when the product may have reached people. */
export function includeOpssNotice(row: Pick<SearchRow, "product_alert_type" | "product_measure_type" | "title">): boolean {
  if (opssNoticeKind(row.product_alert_type, row.title, row.product_measure_type) !== "report") return true;
  const measures = asList(row.product_measure_type);
  return measures.length === 0 || measures.some((measure) => !preMarketMeasures.has(measure));
}

/** The PSD reference in a notice title: "… (2611-0142)" → "2611-0142". */
export function opssReference(title: string): string | null {
  const match = /\(([^()]*\d{4}-\d{4}[^()]*)\)\s*$/.exec(title.trim()) ?? /\((PSA\d+)\)\s*$/i.exec(title.trim());
  return match ? match[1].trim() : null;
}

// --- HTML body --------------------------------------------------------------

type Section = { id: string; html: string };

function sections(body: string): Section[] {
  const found: Section[] = [];
  const pattern = /<h2\b[^>]*id="([^"]+)"[^>]*>[\s\S]*?<\/h2>/gi;
  const heads = [...body.matchAll(pattern)];
  heads.forEach((head, index) => {
    const start = (head.index ?? 0) + head[0].length;
    const end = index + 1 < heads.length ? heads[index + 1].index ?? body.length : body.length;
    found.push({ id: head[1].toLowerCase(), html: body.slice(start, end) });
  });
  return found;
}

function section(all: Section[], ...ids: string[]): string {
  return all.find((item) => ids.includes(item.id))?.html ?? "";
}

/** Paragraph text, stopping at the first sub-heading (the "Additional information" block). */
function paragraphs(html: string, stopAtSubheading = false): string[] {
  const scope = stopAtSubheading ? html.split(/<h3\b/i)[0] : html;
  return [...scope.matchAll(/<(?:p|li)\b[^>]*>([\s\S]*?)<\/(?:p|li)>/gi)].map((match) => sourceHtmlToText(match[1])).filter(Boolean);
}

function cellText(html: string): string {
  // Line breaks and paragraphs inside a cell separate values ("123<br>456").
  return sourceHtmlToText(html.replace(/<br\s*\/?>/gi, "; ").replace(/<\/p>\s*<p\b[^>]*>/gi, "; ")).replace(/(?:;\s*)+$/, "").replace(/\s*;\s*;\s*/g, "; ");
}

type Table = { header: string[]; rows: string[][] };

function tables(html: string): Table[] {
  return [...html.matchAll(/<table\b[\s\S]*?<\/table>/gi)].map((match) => {
    const rows = [...match[0].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((row) => [...row[1].matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((cell) => cellText(cell[1])));
    const hasHead = /<thead\b/i.test(match[0]) || /<th\b/i.test(match[0]);
    return hasHead ? { header: rows[0] ?? [], rows: rows.slice(1) } : { header: [], rows };
  }).filter((table) => table.header.length || table.rows.length);
}

type Field =
  | "type" | "product" | "listing" | "brand" | "producer" | "barcode" | "batch" | "country"
  | "description" | "sales" | "counterfeit" | "shop" | "action" | "skip" | "model";

/** What a product-table label holds. Labels are free text ("Model no.", "Amazon ASINs", "eBay item number"). */
export function opssField(label: string): Field {
  const value = label.toLowerCase().replace(/\s+/g, " ").trim();
  if (!value) return "skip";
  if (/^type$/.test(value)) return "type";
  if (/report and image|images?$|\bpdf\b|psd (?:case|notification)|^notified by/.test(value)) return "skip";
  if (/listing (?:name|title)|^(?:amazon |ebay |etsy )?listing$/.test(value)) return "listing";
  if (/^(?:product|products|product name|product number|name)$/.test(value)) return "product";
  if (/marketplace|retailer|seller|stockist|^sold (?:via|at|on|by)|platform|website|online shop/.test(value)) return "shop";
  if (/corrective action|measures? taken|^action$/.test(value)) return "action";
  if (/^brands?\b|brand name/.test(value)) return "brand";
  if (/^(?:manufacturer|importer|distributor|supplier|producer)s?\b/.test(value)) return "producer";
  if (/barcode|\bean\b|\bupc\b|\bgtin\b|\bisbn\b/.test(value)) return "barcode";
  if (/\bbatch|\blot\b|lot (?:code|number)|date code|production date|date on label/.test(value)) return "batch";
  if (/country of origin|^origin$/.test(value)) return "country";
  if (/description/.test(value)) return "description";
  if (/sales? period|sold between|dates? sold|affected dates/.test(value)) return "sales";
  if (/counterfeit/.test(value)) return "counterfeit";
  return "model";
}

const emptyValue = /^(?:unknown|not known|n\/?a|none|none identified|not identified|no identifiers?|not applicable|not provided|-|—|please see (?:below|above)\.?|see (?:below|above|table)\.?|various|tbc)\.?$/i;

function clip(value: string): string {
  return value.length > MAX_FIELD_LENGTH ? `${value.slice(0, MAX_FIELD_LENGTH - 1).trimEnd()}…` : value;
}

function gtins(value: string): string[] {
  const found = new Set<string>();
  for (const match of value.matchAll(/(?<![\dA-Za-z])(?:\d[\s-]?){7,13}\d(?![\dA-Za-z])/g)) {
    const digits = match[0].replace(/\D/g, "");
    if (isValidGtin(digits)) found.add(digits);
  }
  return [...found];
}

function tidyLabel(label: string): string {
  const text = label.replace(/\s+/g, " ").trim().replace(/[:.]$/, "");
  return text ? text[0].toUpperCase() + text.slice(1) : text;
}

type Group = { product?: string; type?: string; notes: string[]; targets: NormalisedTarget[] };

function addField(group: Group, label: string, raw: string): void {
  const value = raw.trim();
  if (!value || emptyValue.test(value)) return;
  const field = opssField(label);
  switch (field) {
    case "skip": return;
    case "type": group.type = value; return;
    case "product": group.product ??= clip(value); return;
    case "listing":
      if (!group.product) group.product = clip(value);
      else group.notes.push(`Listed as: ${clip(value)}`);
      return;
    case "description": group.notes.push(clip(value)); return;
    case "sales": group.notes.push(`Sold: ${clip(value)}`); return;
    case "shop": {
      const exact = exactToyShop(value);
      const shops = exact ? [exact] : toyShops(value);
      for (const shop of shops) group.targets.push({ type: "retailer", value: shop, weight: 15, confidence: 1 });
      if (!shops.length) group.notes.push(`Sold via ${clip(value)}.`);
      return;
    }
    case "action": group.notes.push(`Action: ${clip(value)}`); return;
    case "counterfeit": group.notes.push(/^(?:yes|y|true)$/i.test(value) ? "Counterfeit product." : `Counterfeit: ${clip(value)}`); return;
    case "brand": group.targets.push({ type: "brand", value: clip(value), weight: 25, confidence: 1 }); return;
    case "producer": group.targets.push({ type: "producer", value: clip(value), weight: 25, confidence: 1 }); return;
    case "country": group.targets.push({ type: "country", value: clip(value), weight: 5, confidence: 1 }); return;
    case "batch": group.targets.push({ type: "batch", value: clip(value), weight: 50, confidence: 1 }); return;
    case "barcode": {
      const codes = gtins(value);
      for (const code of codes) group.targets.push({ type: "gtin", value: code, weight: 70, confidence: 1 });
      // Keep a published code that is not a valid barcode as printed, rather than losing it.
      if (!codes.length) group.targets.push({ type: "model", value: clip(value), notes: tidyLabel(label), weight: 0, confidence: 1 });
      return;
    }
    case "model": group.targets.push({ type: "model", value: clip(value), notes: tidyLabel(label), weight: 0, confidence: 1 }); return;
  }
}

const groupHeaders = /^(?:type|product|products|product name|model|models)$/i;

/** One group per product. Handles key/value tables, a column per product, and a row per listing. */
function productGroups(body: string, summaryProduct: string | null): Group[] {
  const groups: Group[] = [];
  const main: Group = { product: summaryProduct ?? undefined, notes: [], targets: [] };
  let mainUsed = false;
  for (const table of tables(body)) {
    const [first, ...others] = table.header;
    if (first !== undefined && groupHeaders.test(first) && others.length >= 1 && table.rows.every((row) => row.length <= table.header.length)) {
      // Key/value table (one product column) or a column per product.
      const columns = others.map((heading, index): Group => {
        const group = others.length === 1 ? main : { notes: [], targets: [] } as Group;
        if (/^type$/i.test(first)) group.type = heading;
        else if (others.length > 1 || !group.product) group.product = clip(heading);
        else addField(group, first, heading);
        for (const row of table.rows) if (row[0] !== undefined) addField(group, row[0], row[index + 1] ?? "");
        return group;
      });
      if (others.length === 1) mainUsed = true;
      else groups.push(...columns);
    } else if (table.header.length >= 2) {
      // A row per listing or product: the header names each column.
      for (const row of table.rows.slice(0, MAX_GROUPS)) {
        const group: Group = { notes: [], targets: [] };
        table.header.forEach((label, index) => addField(group, label, row[index] ?? ""));
        if (group.product || group.targets.length) groups.push(group);
      }
    } else {
      // A header-less key/value table.
      for (const row of table.rows) if (row.length >= 2) addField(main, row[0], row.slice(1).join("; "));
      mainUsed = true;
    }
  }
  // The summary's product leads unless the tables named every product themselves.
  if (mainUsed || !groups.length) groups.unshift(main);
  return groups.slice(0, MAX_GROUPS);
}

function summaryLine(summaryHtml: string, label: string): string | null {
  const prefix = new RegExp(`^${label}\\s*:\\s*`, "i");
  const line = paragraphs(summaryHtml).find((text) => prefix.test(text));
  return line ? line.replace(prefix, "").trim().replace(/(?<![A-Z]\.?[A-Z])\.$/, "") || null : null;
}

function titleProduct(title: string): string {
  return title.replace(/^product (?:recall|safety report|safety alert)\s*:\s*/i, "").replace(/\s*\([^()]*\)\s*$/, "").trim() || title;
}

function date(value: string | null | undefined, field: string): Date {
  const parsed = new Date(value ?? "");
  if (Number.isNaN(parsed.getTime())) throw new Error(`OPSS notice has an invalid ${field}: ${value}`);
  return parsed;
}

const severities: Record<string, NormalisedIncident["severity"]> = { serious: "high", high: "high", medium: "medium", low: "low" };

/** The searchable product-type text for a stored notice ("Toys – Sensory Toys" and the product names). */
export function opssCategoryText(content: unknown): { primary: string; secondary: string } | null {
  const parsed = contentSchema.safeParse(content);
  if (!parsed.success) return null;
  const body = parsed.data.details.body;
  const all = sections(body);
  const groups = productGroups(body, summaryLine(section(all, "summary"), "Product"));
  return {
    primary: [titleProduct(parsed.data.title), ...groups.flatMap((group) => [group.type ?? "", group.product ?? ""])].join("\n").replace(/^toys?\s*[–—-]\s*/gim, ""),
    secondary: groups.flatMap((group) => group.notes).join("\n"),
  };
}

export function parseOpssNotice(raw: unknown): NormalisedIncident {
  const content = contentSchema.parse(raw);
  const { body, metadata } = content.details;
  const all = sections(body);
  const summaryHtml = section(all, "summary");
  const productName = summaryLine(summaryHtml, "Product") ?? titleProduct(content.title);
  const kind = opssNoticeKind(metadata.product_alert_type, content.title, metadata.product_measure_type);
  const reference = opssReference(content.title);

  const hazardParagraphs = paragraphs(section(all, "hazard"));
  const hazard = (hazardParagraphs.join(" ") || summaryLine(summaryHtml, "Hazard") || content.description || "").slice(0, 2000) || null;
  const summary = summaryLine(summaryHtml, "Hazard") ?? content.description?.trim() ?? hazardParagraphs[0] ?? content.title;
  const actionParagraphs = paragraphs(section(all, "corrective-action", "advised-action", "action"), true);
  const consumerAdvice = (actionParagraphs.join(" ") || summaryLine(summaryHtml, "Corrective action") || "Follow the advice in the official notice.").slice(0, 1500);

  const groups = productGroups(body, productName);
  const shops = toyShops([content.title, sourceHtmlToText(summaryHtml), actionParagraphs.join(" "), tables(body).flatMap((table) => [...table.header, ...table.rows.map((row) => row[0] ?? "")]).join(" ")].join("\n"));
  const targets: NormalisedTarget[] = [];
  groups.forEach((group, index) => {
    const groupId = `product-${index}`;
    // Tables sometimes number products ("Product 1") instead of naming them.
    const name = group.product && !/^product\s*\d+$/i.test(group.product) ? group.product
      : groups.length === 1 ? productName : `${productName} (${group.product ?? index + 1})`;
    targets.push({ type: "product", value: clip(name), groupId, notes: group.notes.length ? group.notes.join(" ") : null, weight: 35, confidence: 1 });
    for (const target of group.targets) targets.push({ ...target, groupId });
  });
  if (!targets.length) targets.push({ type: "product", value: clip(productName), groupId: "product-0", weight: 35, confidence: 1 });
  for (const shop of shops) targets.push({ type: "retailer", value: shop, groupId: "product-0", weight: 15, confidence: 1 });

  const publishedAt = date(content.first_published_at, "first published date");
  const updatedAt = content.public_updated_at ? date(content.public_updated_at, "updated date") : publishedAt;
  // The compact list and share text use the title prefix. Keep the original heading in originalSourceData.
  const prefix = kind === "recall" ? "Product Recall" : kind === "alert" ? "Product Safety Alert" : "Product Safety Report";

  return {
    title: `${prefix}: ${decodeHtmlEntities(content.title.replace(/^product (?:recall|safety report|safety alert)\s*:\s*/i, ""))}`,
    slug: slugify(`${prefix} ${slugify(productName).slice(0, 60)} ${reference ?? content.content_id.slice(0, 8)}`),
    region: "UK",
    // GOV.UK sends an empty withdrawn_notice on live pages; only a dated or explained one is a withdrawal.
    status: content.withdrawn_notice?.withdrawn_at || content.withdrawn_notice?.explanation ? "resolved" : kind === "recall" ? "active" : "reported",
    hazard,
    pathogen: null,
    summary: summary.slice(0, 1000),
    consumerAdvice,
    authority: OPSS_AUTHORITY,
    authorityUrl: `${GOVUK}${content.base_path}`,
    sourceId: content.content_id,
    publishedAt,
    updatedAt: updatedAt < publishedAt ? publishedAt : updatedAt,
    startsAt: publishedAt,
    endsAt: null,
    severity: severities[metadata.product_risk_level ?? ""] ?? "medium",
    confidence: 1,
    // Keep the fields the notice is built from, not GOV.UK's navigation links.
    originalSourceData: {
      content_id: content.content_id,
      base_path: content.base_path,
      title: content.title,
      description: content.description ?? null,
      first_published_at: content.first_published_at,
      public_updated_at: content.public_updated_at ?? null,
      document_type: content.document_type,
      withdrawn_notice: content.withdrawn_notice ?? null,
      details: { body, metadata },
    },
    targets,
  };
}

// --- Fetching ---------------------------------------------------------------

async function fetchSearchPage(start: number): Promise<z.infer<typeof searchPageSchema>> {
  const url = new URL(SEARCH_API);
  url.searchParams.set("filter_format", "product_safety_alert_report_recall");
  url.searchParams.set("filter_product_category", "toys");
  url.searchParams.set("order", "-public_timestamp");
  url.searchParams.set("count", String(SEARCH_PAGE_SIZE));
  url.searchParams.set("start", String(start));
  url.searchParams.set("fields", "content_id,link,title,public_timestamp,product_alert_type,product_measure_type");
  const parsed = searchPageSchema.safeParse(await fetchOfficialJson(url.toString(), { sourceName: "GOV.UK search", headers: { Accept: "application/json" }, timeoutMs: 20_000 }));
  if (!parsed.success) throw new Error(`GOV.UK search page at ${start} had an invalid response: ${parsed.error.message}`);
  return parsed.data;
}

export async function fetchOpssToyListing(): Promise<SearchRow[]> {
  const rows: SearchRow[] = [];
  const seen = new Set<string>();
  let total: number | null = null;
  for (let page = 0; page < MAX_SEARCH_PAGES; page += 1) {
    const response = await fetchSearchPage(rows.length);
    if (total !== null && response.total !== total) throw new Error("GOV.UK toy notice count changed while paging; try again");
    total = response.total;
    for (const row of response.results) {
      if (seen.has(row.content_id)) throw new Error(`GOV.UK search repeated notice ${row.content_id}`);
      seen.add(row.content_id);
      rows.push(row);
    }
    if (rows.length >= total || response.results.length === 0) break;
  }
  if (total === null || rows.length !== total) throw new Error(`GOV.UK listed ${rows.length} of ${total ?? "unknown"} toy notices`);
  return rows;
}

async function fetchContent(path: string): Promise<unknown | null> {
  const response = await fetchOfficialResponse(`${CONTENT_API}${path}`, { sourceName: "GOV.UK content", headers: { Accept: "application/json" }, timeoutMs: 20_000, allowNotFound: true });
  if (response.status === 404) return null;
  return response.json();
}

async function inGroups<T, R>(items: T[], run: (item: T) => Promise<R>, label: string): Promise<R[]> {
  const results: R[] = [];
  for (let index = 0; index < items.length; index += DETAIL_CONCURRENCY) {
    const group = items.slice(index, index + DETAIL_CONCURRENCY);
    const settled = await Promise.allSettled(group.map(run));
    const failures = settled.filter((item): item is PromiseRejectedResult => item.status === "rejected");
    if (failures.length) {
      const reason = failures[0].reason;
      throw new Error(`${label} failed for ${failures.length} of ${group.length} notices: ${reason instanceof Error ? reason.message : String(reason)}`);
    }
    results.push(...settled.map((item) => (item as PromiseFulfilledResult<R>).value));
  }
  return results;
}

/** A stored notice's GOV.UK path, kept in its source data. */
function trackedPath(notice: TrackedSourceNotice): string | null {
  const data = notice.originalSourceData;
  const path = data && typeof data === "object" ? (data as Record<string, unknown>).base_path : null;
  return typeof path === "string" && path.startsWith(`${FINDER_PATH}/`) ? path : null;
}

export const opssToySource: IncidentSource = {
  id: "opss-toys",
  name: OPSS_AUTHORITY,
  url: `${GOVUK}${FINDER_PATH}?product_category%5B%5D=toys`,
  region: "UK",
  superCategory: "Toys",
  scope: "OPSS toy recalls, safety alerts and safety reports on GOV.UK. Reports are included when a product may have reached consumers, and left out when it was stopped at the border or destroyed.",
  // Only tracked notices matter here: the listing is complete, so IDs alone add nothing.
  async fetchIncidents(...[, trackedNotices = []]: Parameters<IncidentSource["fetchIncidents"]>) {
    const listing = (await fetchOpssToyListing()).filter(includeOpssNotice);
    const listed = new Set(listing.map((row) => row.content_id));
    const notices = await inGroups(listing, async (row) => {
      const content = await fetchContent(row.link);
      if (!content) throw new Error(`GOV.UK listed ${row.link} but its content was not found`);
      return parseOpssNotice(content);
    }, "OPSS notice import");

    // A recall that drops out of the listing is rechecked. A removed or withdrawn notice is resolved, not left active.
    const missing = trackedNotices.filter((notice) => !listed.has(notice.sourceId));
    const rechecked = await inGroups(missing, async (notice) => {
      const path = trackedPath(notice);
      const content = path ? await fetchContent(path) : null;
      if (content) {
        const parsed = parseOpssNotice(content);
        if (parsed.sourceId === notice.sourceId) return parsed;
      }
      const previous = notice.originalSourceData ? parseOpssNotice(notice.originalSourceData) : null;
      return previous ? { ...previous, status: "resolved" as const } : null;
    }, "OPSS status check");
    return [...notices, ...rechecked.filter((item): item is NormalisedIncident => item !== null)];
  },
};
