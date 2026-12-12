import { z } from "zod";

import { fetchOfficialJson } from "@/lib/incidents/official-source-http";
import { recallName } from "@/lib/incidents/product-name";
import { isToyRecall, toyShops } from "@/lib/incidents/toys";
import { words } from "@/lib/incidents/words";
import type { IncidentSource, NormalisedIncident, NormalisedTarget } from "@/lib/incidents/types";
import { isValidGtin, slugify } from "@/lib/matching/normalise";

// US toy recalls from the Consumer Product Safety Commission's recall API.
// CPSC covers every consumer product, so toy recalls are picked out by
// isToyRecall. The API's product-type, model and UPC fields are usually
// empty; models and UPCs are also read from the description where CPSC
// names them explicitly.

export const CPSC_AUTHORITY = "U.S. Consumer Product Safety Commission";
const CPSC_API = "https://www.saferproducts.gov/RestWebServices/Recall";
/** Recalls announced from this year onwards. A fixed start keeps older imports from going stale silently. */
export const CPSC_FIRST_YEAR = 2021;
const PAGE_ATTEMPTS = 3;
const MAX_FIELD_LENGTH = 300;

const named = z.object({ Name: z.string().nullish() }).passthrough();

const recallSchema = z.object({
  RecallID: z.number().int(),
  RecallNumber: z.string().nullish(),
  RecallDate: z.string().nullish(),
  Description: z.string().nullish(),
  URL: z.string().nullish(),
  Title: z.string().nullish(),
  ConsumerContact: z.string().nullish(),
  LastPublishDate: z.string().nullish(),
  Products: z.array(z.object({
    Name: z.string().nullish(),
    Description: z.string().nullish(),
    Model: z.string().nullish(),
    Type: z.string().nullish(),
    NumberOfUnits: z.string().nullish(),
  }).passthrough()).nullish(),
  Hazards: z.array(named).nullish(),
  Remedies: z.array(named).nullish(),
  Retailers: z.array(named).nullish(),
  Manufacturers: z.array(named).nullish(),
  Importers: z.array(named).nullish(),
  Distributors: z.array(named).nullish(),
  ManufacturerCountries: z.array(z.object({ Country: z.string().nullish() }).passthrough()).nullish(),
  ProductUPCs: z.array(z.union([z.string(), z.object({ UPC: z.string().nullish() }).passthrough()])).nullish(),
}).passthrough();

export type CpscRecall = z.infer<typeof recallSchema>;

const text = (value: string | null | undefined) => value?.replace(/\s+/g, " ").trim() ?? "";
const names = (items: Array<{ Name?: string | null }> | null | undefined) => (items ?? []).map((item) => text(item.Name)).filter(Boolean);

function clip(value: string): string {
  return value.length > MAX_FIELD_LENGTH ? `${value.slice(0, MAX_FIELD_LENGTH - 1).trimEnd()}…` : value;
}

/** The API reports some failures as a single "recall" with ID 0 and an error title, with HTTP 200. */
function apiError(records: CpscRecall[]): string | null {
  const [first] = records;
  if (records.length === 1 && first.RecallID === 0 && /^error\b/i.test(first.Title ?? "")) return first.Title ?? "CPSC API error";
  return null;
}

/**
 * The recall's title. The API has served a neighbouring recall's title (a pool
 * recall titled as a plush toy recall), so when the title and the notice URL
 * share few words, the URL's wording is used instead.
 */
export function cpscTitle(recall: Pick<CpscRecall, "Title" | "URL">): string {
  const title = text(recall.Title);
  const segment = /\/Recalls\/\d{4}\/([^/?#]+)/i.exec(recall.URL ?? "")?.[1];
  if (!segment) return title;
  const fromUrl = decodeURIComponent(segment).replace(/-+/g, " ").trim();
  // Compare what was recalled, before "Due to …": neighbouring recalls can share a hazard.
  const subject = (value: string) => [...new Set(words(value.split(/\b(?:due to|because)\b/i)[0]).filter((word) => word.length > 3))];
  const urlWords = new Set(subject(fromUrl));
  const titleWords = subject(title);
  if (!titleWords.length) return fromUrl;
  const shared = titleWords.filter((word) => urlWords.has(word)).length;
  return shared / titleWords.length >= 0.5 ? title : fromUrl;
}

export function isCpscToyRecall(recall: CpscRecall): boolean {
  const products = recall.Products ?? [];
  return isToyRecall({
    title: cpscTitle(recall),
    productTypes: products.map((product) => text(product.Type)).filter(Boolean),
    productNames: products.map((product) => text(product.Name)).filter(Boolean),
    hazard: names(recall.Hazards).join(" "),
    description: text(recall.Description),
  });
}

/** Codes CPSC calls out in the description: "model number 123-45", "item numbers A1 and B2", "UPC 0 12345 67890 5". */
export function cpscDescriptionCodes(description: string): { models: Array<{ label: string; value: string }>; batches: string[]; gtins: string[] } {
  const models = new Map<string, { label: string; value: string }>();
  const batches = new Set<string>();
  const pattern = /\b(model|item|style|sku|product|catalog|part|batch|lot|date)\s*(?:numbers?|nos?\.?|#|codes?)\s*(?:is|are|include|includes)?\s*:?\s*((?:["“”']?(?=[A-Z0-9./-]*\d)[A-Z0-9][A-Z0-9./-]{1,29}["“”']?(?:\s*(?:,|and|or|&)\s*)?){1,12})/gi;
  for (const match of description.matchAll(pattern)) {
    const label = match[1].toLowerCase() === "sku" ? "SKU" : `${match[1][0].toUpperCase()}${match[1].slice(1).toLowerCase()} number`;
    for (const raw of match[2].split(/\s*(?:,|\band\b|\bor\b|&)\s*/i)) {
      const value = raw.replace(/["“”']/g, "").replace(/[.,]$/, "").trim();
      // Codes have a digit; this skips words caught after "model number" ("is printed on").
      if (value.length < 2 || !/\d/.test(value) || /^\d{1,2}$/.test(value)) continue;
      if (/^(?:batch|lot|date)$/i.test(match[1])) batches.add(value);
      else models.set(`${label}:${value}`, { label, value });
    }
  }
  // "SKU “sk2507…” is located on the label": a bare SKU with no "number" after it.
  for (const match of description.matchAll(/\bSKU\s*:?\s*["“”']([A-Za-z0-9-]*\d[A-Za-z0-9-]*)["“”']/g)) models.set(`SKU:${match[1]}`, { label: "SKU", value: match[1] });
  const gtins = new Set<string>();
  for (const match of description.matchAll(/\b(?:UPC|GTIN|EAN|barcode)s?\b[^.;]{0,120}/gi)) {
    for (const code of match[0].matchAll(/(?<![\dA-Za-z])(?:\d[\s-]?){7,13}\d(?![\dA-Za-z])/g)) {
      const digits = code[0].replace(/\D/g, "");
      if (isValidGtin(digits)) gtins.add(digits);
    }
  }
  return { models: [...models.values()], batches: [...batches], gtins: [...gtins] };
}

function upcs(recall: CpscRecall): string[] {
  return (recall.ProductUPCs ?? [])
    .map((item) => typeof item === "string" ? item : item.UPC ?? "")
    .map((value) => value.replace(/\D/g, ""))
    .filter(isValidGtin);
}

function date(value: string | null | undefined, field: string, recall: string): Date {
  // CPSC dates have no zone ("2026-11-19T00:00:00"); they are US calendar dates.
  const parsed = new Date(value && !/[zZ]|[+-]\d\d:?\d\d$/.test(value) ? `${value}Z` : value ?? "");
  if (Number.isNaN(parsed.getTime())) throw new Error(`CPSC recall ${recall} has an invalid ${field}: ${value}`);
  return parsed;
}

// "Sold Online At:\nAmazon.com from April 2025 …" → shops; the field also lists makers, so only known shops count.
function soldAt(recall: CpscRecall): string[] {
  return toyShops([text(recall.Title), ...names(recall.Retailers)].join("\n"));
}

export function parseCpscRecall(raw: unknown): NormalisedIncident {
  const recall = recallSchema.parse(raw);
  const number = text(recall.RecallNumber);
  const title = cpscTitle(recall);
  if (!number || !title) throw new Error(`CPSC recall ${recall.RecallID} is missing its number or title`);
  const description = text(recall.Description);
  const publishedAt = date(recall.RecallDate, "recall date", number);
  const lastPublished = recall.LastPublishDate ? date(recall.LastPublishDate, "last publish date", number) : publishedAt;
  const hazard = names(recall.Hazards).join(" ");
  const remedy = names(recall.Remedies).join(" ");
  const contact = text(recall.ConsumerContact);

  const products = (recall.Products ?? []).filter((product) => text(product.Name));
  const codes = cpscDescriptionCodes(description);
  const makers = [...names(recall.Manufacturers), ...names(recall.Importers), ...names(recall.Distributors)];
  const countries = (recall.ManufacturerCountries ?? []).map((item) => text(item.Country)).filter(Boolean);
  const listed = upcs(recall);
  const targets: NormalisedTarget[] = [];
  const groupCount = Math.max(products.length, 1);
  for (let index = 0; index < groupCount; index += 1) {
    const product = products[index];
    const groupId = `product-${index}`;
    const units = text(product?.NumberOfUnits);
    const notes = [text(product?.Description), units ? `Units: ${units}.` : ""].filter(Boolean).join(" ");
    targets.push({ type: "product", value: clip(text(product?.Name) || title), groupId, notes: notes || null, weight: 35, confidence: 1 });
    const model = text(product?.Model);
    if (model) targets.push({ type: "model", value: clip(model), notes: "Model", groupId, weight: 0, confidence: 1 });
  }
  // Codes from the description and the recall-wide fields belong to the recall, not one product.
  for (const { label, value } of codes.models) targets.push({ type: "model", value, notes: label, groupId: "product-0", weight: 0, confidence: 1 });
  for (const batch of codes.batches) targets.push({ type: "batch", value: batch, groupId: "product-0", weight: 50, confidence: 1 });
  for (const gtin of [...new Set([...listed, ...codes.gtins])]) targets.push({ type: "gtin", value: gtin, groupId: "product-0", weight: 70, confidence: 1 });
  for (const maker of makers.slice(0, 5)) targets.push({ type: "producer", value: clip(maker), groupId: "product-0", weight: 25, confidence: 1 });
  for (const country of countries.slice(0, 5)) targets.push({ type: "country", value: country, groupId: "product-0", weight: 5, confidence: 1 });
  for (const shop of soldAt(recall)) targets.push({ type: "retailer", value: shop, groupId: "product-0", weight: 15, confidence: 1 });

  const authorityUrl = recall.URL && /^https:\/\/(?:www\.)?cpsc\.gov\//i.test(recall.URL.trim()) ? recall.URL.trim() : `https://www.cpsc.gov/Recalls?search_combined_fields=${encodeURIComponent(number)}`;
  const productName = recallName({ title }).product;

  return {
    title,
    slug: slugify(`${slugify(productName).slice(0, 60)} cpsc ${number}`),
    region: "US",
    status: "active",
    hazard: hazard.slice(0, 2000) || null,
    pathogen: null,
    summary: (description || title).slice(0, 1500),
    consumerAdvice: ([remedy, contact ? `Contact ${contact.replace(/^contact\s+/i, "")}` : ""].filter(Boolean).join(" ") || "Follow the instructions in the official recall notice.").slice(0, 1500),
    authority: CPSC_AUTHORITY,
    authorityUrl,
    sourceId: number,
    publishedAt,
    updatedAt: lastPublished < publishedAt ? publishedAt : lastPublished,
    startsAt: publishedAt,
    endsAt: null,
    severity: /\bdeath\b|serious injury/i.test(`${title} ${hazard}`) ? "high" : "medium",
    confidence: 1,
    originalSourceData: recall,
    targets,
  };
}

async function fetchYear(year: number): Promise<CpscRecall[]> {
  const url = new URL(CPSC_API);
  url.searchParams.set("format", "json");
  url.searchParams.set("RecallDateStart", `${year}-01-01`);
  url.searchParams.set("RecallDateEnd", `${year}-12-31`);
  let lastError = "";
  for (let attempt = 1; attempt <= PAGE_ATTEMPTS; attempt += 1) {
    const parsed = z.array(recallSchema).safeParse(await fetchOfficialJson(url.toString(), { sourceName: "CPSC", headers: { Accept: "application/json" }, timeoutMs: 60_000 }));
    if (!parsed.success) throw new Error(`CPSC recalls for ${year} had an invalid response: ${parsed.error.message}`);
    const error = apiError(parsed.data);
    if (!error) return parsed.data;
    lastError = error;
    if (attempt < PAGE_ATTEMPTS) await new Promise((resolve) => setTimeout(resolve, attempt * 2_000));
  }
  throw new Error(`CPSC API failed for ${year}: ${lastError}`);
}

export const cpscToySource: IncidentSource = {
  id: "cpsc-toys",
  name: CPSC_AUTHORITY,
  url: CPSC_API,
  region: "US",
  superCategory: "Toys",
  scope: `CPSC recalls announced since ${CPSC_FIRST_YEAR} that concern toys or children's playthings, picked out from each recall's title, products and hazard.`,
  async fetchIncidents() {
    const incidents: NormalisedIncident[] = [];
    const seen = new Set<string>();
    for (let year = CPSC_FIRST_YEAR; year <= new Date().getUTCFullYear(); year += 1) {
      for (const recall of await fetchYear(year)) {
        if (!isCpscToyRecall(recall)) continue;
        const incident = parseCpscRecall(recall);
        if (seen.has(incident.sourceId)) continue;
        seen.add(incident.sourceId);
        incidents.push(incident);
      }
    }
    return incidents;
  },
};
