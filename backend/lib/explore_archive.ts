import { createHash } from "node:crypto";
import type { Doc } from "../model";
import type { SqlDatabase } from "../database";
import {
  day,
  factLabel,
  normal,
  noticeSchema,
  type Fact,
  type Notice,
  type Version,
} from "../../src/lib/explore/model";
import { publicOfficialSource } from "../../src/lib/incidents/public-source";

type Incident = Doc<"incidents">;
const roles: Partial<Record<Incident["targets"][number]["type"], Fact["role"]>> = {
  establishment: "Establishment",
  approval: "Approval",
  product: "Product",
  producer: "Producer",
  retailer: "Retailer",
  brand: "Brand",
  batch: "Batch",
  lot: "Lot",
  farm: "Farm",
  eggProducerCode: "Egg code",
  gtin: "GTIN",
  country: "Country",
  category: "Category",
};
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
function stable(input: unknown): unknown {
  if (Array.isArray(input)) return input.map(stable);
  if (!input || typeof input !== "object") return input;
  const obj = input as Record<string, unknown>;
  return Object.fromEntries(
    Object.keys(obj)
      .sort()
      .map((k) => [k, stable(obj[k])]),
  );
}
export const canonical = (input: unknown) => JSON.stringify(stable(input));
export function version(notice: Notice, observed: number, raw: unknown = notice): Version {
  return {
    key: hash(JSON.stringify([notice.source, notice.reference])),
    notice,
    observed,
    raw: hash(canonical(raw)),
    digest: hash(canonical(notice)),
  };
}
export function archiveIncident(item: Incident, observed: number) {
  if (
    item.status === "draft" ||
    item.isDemo ||
    !["fsa", "fsis", "fda", "fda-announcements"].includes(item.sourceKey ?? "")
  )
    return null;
  const facts: Fact[] = [];
  let limited = false;
  for (const target of item.targets) {
    const role = roles[target.type];
    if (!role || !target.value.trim()) continue;
    if (facts.length === 100 || target.value.length > 500 || (target.groupId?.length ?? 0) > 180) {
      limited = true;
      continue;
    }
    const period =
      target.dateFrom || target.dateTo
        ? [target.dateFrom ? day(target.dateFrom) : "…", target.dateTo ? day(target.dateTo) : "…"].join(" – ")
        : undefined;
    facts.push({ role, value: target.value, group: target.groupId, period });
    if (JSON.stringify(facts).length > 12000) {
      facts.pop();
      limited = true;
      break;
    }
  }
  facts.sort((a, b) => factLabel(a).localeCompare(factLabel(b)));
  const detail = [item.summary, item.consumerAdvice].filter(Boolean).join("\n");
  const notice = noticeSchema.parse({
    source: item.sourceKey,
    reference: item.sourceId,
    title: item.title.slice(0, 600),
    slug: item.slug,
    published: day(item.publishedAt),
    status: item.status,
    detail: detail.slice(0, 2200),
    url: publicOfficialSource(item).url,
    facts,
    limited: limited || item.title.length > 600 || detail.length > 2200,
  });
  return version(notice, observed, item.originalSourceData);
}

// Append only if the preceding state actually changed. Identical content can
// recur later, so a global UNIQUE constraint on the digest would lose A→B→A.
function fields(names: string[]) {
  const roles = names.map((name) => "'" + name + "'").join(",");
  const grouped = (data: string) =>
    "(SELECT json_group_array(value) FROM json_each(" +
    data +
    ",'$.facts') WHERE json_extract(value,'$.role') IN (" +
    roles +
    "))";
  return grouped("item.body") + "<>" + grouped("h.data");
}

// Compute the change categories against the actual preceding revision in
// the same statement. All SQL fragments are fixed, never request values.
const editFlags = `CASE WHEN h.id IS NULL THEN '[]'
  WHEN h.raw=item.raw THEN '["Correction"]'
  WHEN h.digest=item.digest THEN '["Source only"]'
  ELSE (SELECT json_group_array(label) FROM (
    SELECT 'Products' AS label WHERE ${fields(["Product", "Brand", "Producer", "Farm", "Approval", "Establishment", "Category"])}
    UNION ALL SELECT 'Codes and dates' WHERE ${fields(["GTIN", "Code", "Batch", "Lot", "Egg code"])}
      OR json_extract(item.body,'$.published','$.updated')<>json_extract(h.data,'$.published','$.updated')
    UNION ALL SELECT 'Distribution' WHERE ${fields(["Retailer", "Country", "Distribution", "Sales area"])}
    UNION ALL SELECT 'Wording' WHERE json_extract(item.body,'$.title','$.detail')<>json_extract(h.data,'$.title','$.detail')
    UNION ALL SELECT 'Status' WHERE json_extract(item.body,'$.status')<>json_extract(h.data,'$.status')
  )) END`;

export function append(sql: SqlDatabase, v: Version, onlyMissing = false) {
  const n = v.notice;
  const text = normal([n.reference, n.title, n.detail, ...n.facts.map(factLabel)].join(" "));
  const body = JSON.stringify({ ...n, facts: n.facts.map((f) => ({ ...f, search: normal(f.value) })) });
  return sql
    .prepare(
      `INSERT INTO explore_versions(notice_key,source,slug,observed,published,digest,raw,data,search_text,previous,edits)
    SELECT ?,?,?,?,coalesce(?,h.published,?),item.digest,item.raw,item.body,?,h.id,${editFlags}
    FROM (SELECT ? AS digest, ? AS raw, ? AS body) item LEFT JOIN explore_latest l ON l.notice_key=?
    LEFT JOIN explore_versions h ON h.id=l.version
    WHERE h.id IS NULL OR (?=0 AND h.observed < ? AND (h.digest<>item.digest OR h.raw<>item.raw))`,
    )
    .bind(
      v.key,
      n.source,
      n.slug ?? null,
      v.observed,
      n.published ?? n.updated ?? null,
      day(v.observed),
      text,
      v.digest,
      v.raw,
      body,
      v.key,
      Number(onlyMissing),
      v.observed,
    );
}

export type Stored = {
  id: number;
  notice_key: string;
  observed: number;
  digest: string;
  raw: string;
  data: string;
  edits: string;
  published: string;
  previous: number | null;
};
export function decode(
  row: Stored,
): Version & { id: number; previous: number | null; archiveDate: string; edits: string[] } {
  return {
    key: row.notice_key,
    id: row.id,
    previous: row.previous,
    notice: noticeSchema.parse(JSON.parse(row.data)),
    archiveDate: row.published,
    edits: JSON.parse(row.edits),
    observed: row.observed,
    digest: row.digest,
    raw: row.raw,
  };
}
