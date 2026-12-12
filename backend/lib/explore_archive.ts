import { createHash } from "node:crypto";
import type { Doc } from "../model";
import type { SqlDatabase } from "../database";
import {
  day,
  factLabel,
  normal,
  orderedFacts,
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
export function version(input: Notice, observed: number, raw: unknown = input): Version {
  const notice = { ...input, facts: orderedFacts(input.facts) };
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
  const targets: Fact[] = [];
  let limited = false;
  for (const target of item.targets) {
    const role = roles[target.type];
    if (!role || !target.value.trim()) continue;
    if (target.value.length > 500 || (target.groupId?.length ?? 0) > 180) {
      limited = true;
      continue;
    }
    const period =
      target.dateFrom || target.dateTo
        ? [target.dateFrom ? day(target.dateFrom) : "…", target.dateTo ? day(target.dateTo) : "…"].join(" – ")
        : undefined;
    targets.push({ role, value: target.value, group: target.groupId, period });
  }
  // Select the same bounded subset even when a publisher reorders a large notice.
  const facts: Fact[] = [];
  let size = 2;
  for (const fact of orderedFacts(targets)) {
    size += JSON.stringify(fact).length + (facts.length ? 1 : 0);
    if (facts.length === 100 || size > 12000) {
      limited = true;
      break;
    }
    facts.push(fact);
  }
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

type Capture = Version & { seq?: number };

// CFIA RSS supplies headlines, links and publication dates only. The dated
// catalogue is the source for product, category and issue. An explicit
// catalogue update (including empty fields) must still replace old values.
export async function enrichHeadlines(sql: SqlDatabase, items: Capture[]) {
  const headline = ({ notice: n }: Capture) =>
    n.source === "cfia" && n.published && !n.updated && !n.detail && !n.facts.length;
  const keys = items.filter(headline).map((v) => v.key);
  if (!keys.length) return { observations: items };
  const { results } = await sql
    .prepare(
      `SELECT l.notice_key,l.version,v.data FROM explore_latest l JOIN explore_versions v ON v.id=l.version
     WHERE l.notice_key IN (SELECT value FROM json_each(?))`,
    )
    .bind(JSON.stringify(keys))
    .all<{ notice_key: string; version: number; data: string }>();
  const previous = new Map(results.map((row) => [row.notice_key, noticeSchema.parse(JSON.parse(row.data))]));
  const observations = items.map<Capture>((item) => {
    if (!headline(item)) {
      if (item.notice.updated) previous.set(item.key, item.notice);
      return item;
    }
    const catalogue = previous.get(item.key);
    if (!catalogue?.updated) return item;
    const { facts, detail, updated } = catalogue;
    return version({ ...item.notice, facts, detail, updated }, item.observed, item.notice);
  });
  // A catalogue backfill may complete between this read and the D1 batch.
  // Roll back a stale merge so the queue can retry with the new fields.
  const heads = new Map(results.map((row) => [row.notice_key, row.version]));
  const guard = sql
    .prepare(
      `INSERT OR REPLACE INTO transaction_assertion(id,valid)
     SELECT 1,NOT EXISTS(
       SELECT 1 FROM json_each(?) expected LEFT JOIN explore_latest l ON l.notice_key=expected.key
       WHERE l.version IS NOT expected.value
     )`,
    )
    .bind(JSON.stringify(Object.fromEntries(keys.map((key) => [key, heads.get(key) ?? null]))));
  return { observations, guard };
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
  return grouped("item.data") + "<>" + grouped("h.data");
}

// Compute the change categories against the actual preceding revision in
// the same statement. All SQL fragments are fixed, never request values.
const editFlags = `CASE WHEN h.id IS NULL OR (h.raw=item.raw AND h.digest=item.digest) THEN '[]'
  WHEN h.raw=item.raw THEN '["Correction"]'
  WHEN h.digest=item.digest THEN '["Source only"]'
  ELSE (SELECT json_group_array(label) FROM (
    SELECT 'Products' AS label WHERE ${fields(["Product", "Brand", "Producer", "Farm", "Approval", "Establishment", "Category"])}
    UNION ALL SELECT 'Codes and dates' WHERE ${fields(["GTIN", "Code", "Batch", "Lot", "Egg code"])}
      OR json_extract(item.data,'$.published','$.updated')<>json_extract(h.data,'$.published','$.updated')
    UNION ALL SELECT 'Distribution' WHERE ${fields(["Retailer", "Country", "Distribution", "Sales area"])}
    UNION ALL SELECT 'Wording' WHERE json_extract(item.data,'$.title','$.detail')<>json_extract(h.data,'$.title','$.detail')
    UNION ALL SELECT 'Status' WHERE json_extract(item.data,'$.status')<>json_extract(h.data,'$.status')
  )) END`;

export function append(sql: SqlDatabase, v: Capture, onlyMissing = false) {
  const n = v.notice;
  const text = normal([n.reference, n.title, n.detail, ...n.facts.map(factLabel)].join(" "));
  const body = JSON.stringify({ ...n, facts: n.facts.map((f) => ({ ...f, search: normal(f.value) })) });
  const seq = v.seq ?? 0;
  // An inbox observation can arrive after a newer revision was published.
  // Compare it to the state immediately before its original capture.
  // Across an unresolved gap, a matching state can be a genuine reversion
  // (A, blocked B, A). Retain that confirmation so recovery cannot make B current.
  return sql
    .prepare(
      `INSERT INTO explore_versions(notice_key,source,slug,observed,published,digest,raw,data,search_text,previous,edits,ordinal)
     SELECT ?,?,?,?,coalesce(?,h.published,?),item.digest,item.raw,item.data,?,h.id,${editFlags},?
     FROM (SELECT ? AS digest, ? AS raw, ? AS data) item
     LEFT JOIN explore_versions h ON h.id=(
       SELECT id FROM explore_versions WHERE notice_key=?
       AND (observed,ordinal)<=(?,?) ORDER BY observed DESC,ordinal DESC,id DESC LIMIT 1
     )
     WHERE (?=0 OR EXISTS (SELECT 1 FROM explore_inbox WHERE seq=? AND blocked=0))
       AND (?=0 OR NOT EXISTS (SELECT 1 FROM explore_latest WHERE notice_key=?))
       AND (h.id IS NULL OR (h.observed<=? AND (h.digest<>item.digest OR h.raw<>item.raw OR EXISTS (
         SELECT 1 FROM explore_inbox p JOIN explore_inbox gap ON gap.incident=p.incident
         WHERE p.seq=? AND gap.blocked=1 AND gap.seq>h.ordinal AND gap.seq<p.seq
       ))))`,
    )
    .bind(
      v.key,
      n.source,
      n.slug ?? null,
      v.observed,
      n.published ?? n.updated ?? null,
      day(v.observed),
      text,
      seq,
      v.digest,
      v.raw,
      body,
      v.key,
      seq ? v.observed : Number.MAX_SAFE_INTEGER,
      seq,
      seq,
      seq,
      Number(onlyMissing),
      v.key,
      v.observed,
      seq,
    );
}

// A recovered capture only changes its immediate successor. Never rewrite a
// published version or move the directory back to a historical observation.
export function finishCapture(sql: SqlDatabase, v: Version & { seq: number }) {
  return [
    sql
      .prepare(
        `INSERT OR IGNORE INTO explore_repairs(successor,previous,edits)
       SELECT item.id,h.id,${editFlags} FROM explore_versions h
       JOIN explore_versions item ON item.id=(
         SELECT id FROM explore_versions WHERE notice_key=h.notice_key
           AND (observed,ordinal,id)>(h.observed,h.ordinal,h.id)
         ORDER BY observed,ordinal,id LIMIT 1
       )
       WHERE h.ordinal>0 AND h.ordinal=? AND item.id<h.id`,
      )
      .bind(v.seq),
    // Acknowledge only if this observation, or its identical predecessor,
    // exists in the same transaction.
    sql
      .prepare(
        `DELETE FROM explore_inbox WHERE seq=? AND blocked=0 AND EXISTS (
         SELECT 1 FROM explore_versions WHERE id=(
           SELECT id FROM explore_versions WHERE notice_key=? AND (observed,ordinal)<=(?,?)
           ORDER BY observed DESC,ordinal DESC,id DESC LIMIT 1
         ) AND digest=? AND raw=?
       )`,
      )
      .bind(v.seq, v.key, v.observed, v.seq, v.digest, v.raw),
  ];
}

export type Stored = {
  id: number;
  notice_key: string;
  observed: number;
  ordinal: number;
  digest: string;
  raw: string;
  data: string;
  edits: string;
  published: string;
  previous: number | null;
};
export function decode(
  row: Stored,
): Version & { id: number; ordinal: number; previous: number | null; archiveDate: string; edits: string[] } {
  return {
    key: row.notice_key,
    id: row.id,
    ordinal: row.ordinal,
    previous: row.previous,
    notice: noticeSchema.parse(JSON.parse(row.data)),
    archiveDate: row.published,
    edits: JSON.parse(row.edits),
    observed: row.observed,
    digest: row.digest,
    raw: row.raw,
  };
}
