import { z } from "zod";

export const countries = {
  UK: "United Kingdom",
  US: "United States",
  CA: "Canada",
  IE: "Ireland",
  FR: "France",
  AU: "Australia",
  NZ: "New Zealand",
  HK: "Hong Kong",
  SG: "Singapore",
  NO: "Norway",
  FI: "Finland",
} as const;

// Places mentioned by a source need not have an import feed.
export const places = { ...countries, MX: "Mexico", IN: "India" };
export type Place = keyof typeof places;
export type Country = keyof typeof countries;
export const sources = {
  fsa: ["UK", "Food Standards Agency", "Imported food alerts. Scotland-only alerts are outside this feed."],
  fda: ["US", "FDA enforcement", "Food enforcement reports, including supplements."],
  "fda-announcements": ["US", "FDA announcements", "Food and dietary supplement announcements."],
  fsis: ["US", "USDA FSIS", "Meat, poultry and egg product recalls and public health alerts."],
  cfia: [
    "CA",
    "Canadian Food Inspection Agency",
    "English food notices from RSS and the open catalogue. Catalogue dates reflect last update.",
  ],
  fsanz: ["AU", "Food Standards Australia New Zealand", "Australian food recalls in the public RSS feed."],
  sfa: ["SG", "Singapore Food Agency", "Food alerts in the public RSS feed."],
  rappel: ["FR", "RappelConso", "French product register for food. Daily checks cover the 100 most recent entries."],
  fsai: ["IE", "Food Safety Authority of Ireland", "Food alert listing. Dates reflect observation when unavailable."],
  cfs: ["HK", "Centre for Food Safety", "Food and allergy alerts on the English listing."],
  mat: ["NO", "Mattilsynet", "Norwegian recall listing. Dates reflect observation when unavailable."],
  fi: ["FI", "Finnish Food Authority", "Latest Finnish recalls, including food contact materials."],
} as const satisfies Record<string, readonly [Country, string, string]>;
export type Source = keyof typeof sources;
export const sourceKeys = Object.keys(sources) as [Source, ...Source[]];
export const sourceSchema = z.enum(sourceKeys);
export const countryKeys = Object.keys(countries) as [Country, ...Country[]];
export const roles = [
  "Product",
  "Brand",
  "Producer",
  "Establishment",
  "Approval",
  "Retailer",
  "Farm",
  "Country",
  "GTIN",
  "Batch",
  "Lot",
  "Egg code",
  "Sales area",
  "Code",
  "Distribution",
  "Category",
] as const;
export const factSchema = z.object({
  role: z.enum(roles),
  value: z.string().min(1).max(500),
  group: z.string().max(180).optional(),
  period: z.string().max(80).optional(),
});
export type Fact = z.infer<typeof factSchema>;
export const noticeSchema = z.object({
  source: sourceSchema,
  reference: z.string().min(1).max(650),
  title: z.string().min(1).max(600),
  url: z.url({ protocol: /^https$/ }).max(1500),
  published: z.iso.date().nullable(),
  extraction: z.number().int().positive().default(1),
  updated: z.iso.date().optional(),
  revision: z.string().max(60).optional(),
  slug: z.string().max(512).optional(),
  detail: z.string().max(2200),
  status: z.string().max(40),
  facts: z.array(factSchema).max(250),
  limited: z.boolean().optional(),
});
export type Notice = z.infer<typeof noticeSchema>;
export const versionSchema = z.object({
  key: z.string().regex(/^[a-f0-9]{64}$/),
  observed: z.number().int().positive(),
  digest: z.string().regex(/^[a-f0-9]{64}$/),
  raw: z.string().regex(/^[a-f0-9]{64}$/),
  notice: noticeSchema,
});
export type Version = z.infer<typeof versionSchema>;
export const editTypes = [
  "Products",
  "Codes and dates",
  "Distribution",
  "Wording",
  "Status",
  "Correction",
  "Source only",
] as const;
export const browseSchema = z.object({
  q: z.string().max(120).default(""),
  country: z.enum(countryKeys).optional(),
  source: sourceSchema.optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  role: z.enum(roles).optional(),
  entity: z.string().max(500).optional(),
  changed: z.boolean().optional(),
  revisions: z.boolean().optional(),
  asOf: z.iso.date().optional(),
  change: z.enum(editTypes).optional(),
  snapshot: z.number().int().positive().optional(),
  page: z.number().int().min(1).max(50000).default(1),
});
export type Filters = z.infer<typeof browseSchema>;
export function day(ms: number) {
  return new Date(ms).toISOString().slice(0, 10);
}
export function dateLabel(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}
export function normal(value: string) {
  return value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}
export function factLabel(fact: Fact) {
  return [fact.role, fact.value, fact.period, fact.group ? "Group " + fact.group : ""].filter(Boolean).join(" · ");
}

// A group number identifies related fields within one edition only. Sort
// whole tuples, preserving repeated rows and the links between lots and codes.
const factKey = (f: Fact) => JSON.stringify([f.role, f.value, f.period]);
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
function factGroups(facts: Fact[]) {
  const groups = new Map<string, Fact[]>();
  for (const fact of facts) {
    const key = fact.group ?? "";
    const group = groups.get(key) ?? [];
    group.push(fact);
    groups.set(key, group);
  }
  const single = groups.get("") ?? [];
  groups.delete("");
  const sort = (rows: Fact[]) => rows.sort((a, b) => compare(factKey(a), factKey(b)));
  const grouped = [...groups.values()].map((rows) => ({ key: JSON.stringify(sort(rows).map(factKey)), rows }));
  return { single: sort(single), grouped: grouped.sort((a, b) => compare(a.key, b.key)) };
}
export function orderedFacts(facts: Fact[]) {
  const { single, grouped } = factGroups(facts);
  return [...single, ...grouped.flatMap(({ rows }, i) => rows.map((f) => ({ ...f, group: String(i + 1) })))];
}

function changedFacts(before: Fact[], after: Fact[]) {
  const a = factGroups(before),
    b = factGroups(after);
  const removed: Fact[] = [],
    added: Fact[] = [];
  function compareGroup(left: Fact[], right: Fact[]) {
    const remaining = [...right];
    for (const fact of left) {
      const index = remaining.findIndex((f) => factKey(f) === factKey(fact));
      if (index < 0) removed.push(fact);
      else remaining.splice(index, 1);
    }
    added.push(...remaining);
  }
  compareGroup(a.single, b.single);
  // Cancel identical tuples first, even if a new row shifted every index.
  const unmatched = a.grouped.filter(({ key }) => {
    const index = b.grouped.findIndex((g) => g.key === key);
    if (index < 0) return true;
    b.grouped.splice(index, 1);
    return false;
  });
  for (const { rows } of unmatched) {
    const keys = new Set(rows.map(factKey));
    let best = -1,
      overlap = 0;
    for (const [index, g] of b.grouped.entries()) {
      const count = g.rows.filter((f) => keys.has(factKey(f))).length;
      if (count > overlap) {
        best = index;
        overlap = count;
      }
    }
    compareGroup(rows, best < 0 ? [] : b.grouped.splice(best, 1)[0].rows);
  }
  for (const g of b.grouped) added.push(...g.rows);
  return { removed, added };
}

export function changes(before: Notice, after: Notice) {
  const fields = ["title", "published", "updated", "revision", "detail", "status", "url", "limited"] as const;
  const result = fields.flatMap((field) =>
    before[field] === after[field]
      ? []
      : [
          {
            field,
            before: String(before[field] ?? ""),
            after: String(after[field] ?? ""),
          },
        ],
  );
  const { removed, added } = changedFacts(before.facts, after.facts);
  return [
    ...result,
    ...removed.map((f) => ({ field: "Removed", before: factLabel(f), after: "" })),
    ...added.map((f) => ({ field: "Added", before: "", after: factLabel(f) })),
  ];
}

export function csv(rows: string[][]) {
  return (
    "\ufeff" +
    rows
      .map((row) =>
        row
          .map((cell) => {
            const safe = /^[\s\u0000-\u001f]*[=+@-]/.test(cell) ? "'" + cell : cell;
            return '"' + safe.replaceAll('"', '""') + '"';
          })
          .join(","),
      )
      .join("\r\n")
  );
}
