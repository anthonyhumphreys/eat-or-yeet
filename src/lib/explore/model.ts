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
  const a = new Set(before.facts.map(factLabel)),
    b = new Set(after.facts.map(factLabel));
  return [
    ...result,
    ...[...a].filter((x) => !b.has(x)).map((value) => ({ field: "Removed", before: value, after: "" })),
    ...[...b].filter((x) => !a.has(x)).map((value) => ({ field: "Added", before: "", after: value })),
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
