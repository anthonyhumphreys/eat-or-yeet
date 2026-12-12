import { z } from "zod";
import { internalAction, internalMutation, internalQuery, query } from "./operations";
import { internal } from "./api";
import {
  append,
  archiveIncident,
  canonical,
  decode,
  enrichHeadlines,
  finishCapture,
  version,
  type Stored,
} from "./lib/explore_archive";
import { feedIds, fetchListing } from "./lib/explore_feeds";
import {
  browseSchema,
  noticeSchema,
  normal,
  roles,
  sources,
  sourceKeys,
  versionSchema,
  type Version,
} from "../src/lib/explore/model";
import type { Doc } from "./model";

const feed = z.enum(feedIds);
const key = z.string().regex(/^[a-f0-9]{64}$/);
const pageSize = 20;
const columns = `v.id,v.notice_key,v.observed,v.ordinal,v.digest,v.raw,v.data,v.published,
  coalesce(fix.previous,v.previous) AS previous,coalesce(fix.edits,v.edits) AS edits`;
const repairs = ` LEFT JOIN explore_repairs fix ON fix.successor=v.id AND fix.previous=(
  SELECT max(previous) FROM explore_repairs WHERE successor=v.id AND previous<=?
)`;

export const browse = query({
  args: browseSchema.shape,
  handler: async ({ db }, args) => {
    const filters = ["1=1"],
      values: (number | string)[] = [];
    const add = (sql: string, value: string | number) => {
      filters.push(sql);
      values.push(value);
    };
    // Historical queries select a single head per notice before filtering.
    // A snapshot pins exports and pagination to the same append-only sequence.
    let heads = "explore_latest";
    if (args.revisions) {
      heads = "(SELECT notice_key,id AS version,source,published FROM explore_versions WHERE observed<=? AND id<=?)";
      values.push(
        args.asOf ? Date.parse(args.asOf + "T23:59:59.999Z") : Number.MAX_SAFE_INTEGER,
        args.snapshot ?? Number.MAX_SAFE_INTEGER,
      );
    } else if (args.asOf || args.snapshot) {
      const until = args.asOf ? Date.parse(args.asOf + "T23:59:59.999Z") : Number.MAX_SAFE_INTEGER;
      heads = `(SELECT * FROM (SELECT notice_key,id AS version,source,published,
          row_number() OVER (PARTITION BY notice_key ORDER BY observed DESC,ordinal DESC,id DESC) AS rank
          FROM explore_versions WHERE observed<=? AND id<=?) WHERE rank=1)`;
      values.push(until, args.snapshot ?? Number.MAX_SAFE_INTEGER);
    }
    values.push(args.snapshot ?? Number.MAX_SAFE_INTEGER);
    if (args.change) add("EXISTS(SELECT 1 FROM json_each(coalesce(fix.edits,v.edits)) WHERE value=?)", args.change);
    if (args.country)
      add(
        "l.source IN (SELECT value FROM json_each(?))",
        JSON.stringify(sourceKeys.filter((s) => sources[s][0] === args.country)),
      );
    if (args.source) add("l.source=?", args.source);
    if (args.from) add("l.published>=?", args.from);
    if (args.to) add("l.published<=?", args.to);
    if (args.changed || args.revisions) filters.push("coalesce(fix.previous,v.previous) IS NOT NULL");
    if (args.q.trim()) add("instr(v.search_text,?)>0", normal(args.q));
    if (args.role || args.entity) {
      const cond = [];
      if (args.role) {
        cond.push("json_extract(f.value,'$.role')=?");
        values.push(args.role);
      }
      if (args.entity) {
        cond.push("json_extract(f.value,'$.value')=?");
        values.push(args.entity);
      }
      filters.push("EXISTS(SELECT 1 FROM json_each(v.data,'$.facts') f WHERE " + cond.join(" AND ") + ")");
    }
    const from =
      " FROM " + heads + " l JOIN explore_versions v ON v.id=l.version" + repairs + " WHERE " + filters.join(" AND ");
    const order = args.revisions ? "v.observed DESC,v.ordinal DESC,v.id DESC" : "l.published DESC,l.notice_key";
    const [rows, counts, periods, snapshot] = await db.sql.batch([
      db.sql
        .prepare("SELECT " + columns + from + " ORDER BY " + order + " LIMIT ? OFFSET ?")
        .bind(...values, pageSize, (args.page - 1) * pageSize),
      db.sql
        .prepare(
          "SELECT l.source,count(*) AS total,min(l.published) AS first,max(l.published) AS last,sum(coalesce(fix.previous,v.previous) IS NOT NULL) AS changed" +
            from +
            " GROUP BY l.source",
        )
        .bind(...values),
      db.sql
        .prepare(
          "SELECT l.source,substr(l.published,1,7) AS month,count(*) AS total" +
            from +
            " GROUP BY l.source,substr(l.published,1,7) ORDER BY month DESC",
        )
        .bind(...values),
      db.sql.prepare("SELECT max(id) AS last FROM explore_versions"),
    ]);
    const months = periods.results as { source: keyof typeof sources; month: string; total: number }[];
    const groups = counts.results as {
      source: keyof typeof sources;
      total: number;
      first: string;
      last: string;
      changed: number;
    }[];
    return {
      snapshot: args.snapshot ?? (snapshot.results[0] as { last: number | null }).last ?? undefined,
      rows: (rows.results as Stored[]).map(decode),
      groups,
      months,
      total: groups.reduce((n, g) => n + g.total, 0),
      pageSize,
    };
  },
});

export const directory = query({
  args: {
    q: z.string().max(120),
    country: browseSchema.shape.country,
    role: z.enum(roles).optional(),
    page: browseSchema.shape.page,
  },
  handler: async ({ db }, { q, country, role, page }) => {
    const clauses = ["1=1"],
      values: (number | string)[] = [];
    if (country) {
      clauses.push("source IN (SELECT value FROM json_each(?))");
      values.push(JSON.stringify(sourceKeys.filter((s) => sources[s][0] === country)));
    }
    if (role) {
      clauses.push("role=?");
      values.push(role);
    }
    if (q.trim()) {
      clauses.push("instr(search,?)>0");
      values.push(normal(q));
    }
    const rows = await db.sql
      .prepare(
        "SELECT role,value,count(*) AS total,min(published) AS first,max(published) AS last FROM explore_fields WHERE " +
          clauses.join(" AND ") +
          " GROUP BY role,value ORDER BY total DESC,role,value LIMIT 21 OFFSET ?",
      )
      .bind(...values, (page - 1) * 20)
      .all<{ role: (typeof roles)[number]; value: string; total: number; first: string; last: string }>();
    return { entries: rows.results.slice(0, 20), more: rows.results.length > 20 };
  },
});

export const history = query({
  args: {
    key: key.optional(),
    slug: z.string().min(1).max(512).optional(),
    before: z.number().int().positive().optional(),
    beforeId: z.number().int().positive().optional(),
    id: z.number().int().positive().optional(),
  },
  handler: async ({ db }, { key, slug, before, beforeId, id }) => {
    const selected =
      key ??
      (slug
        ? await db.sql
            .prepare(
              "SELECT notice_key FROM explore_versions WHERE slug=? ORDER BY observed DESC,ordinal DESC,id DESC LIMIT 1",
            )
            .bind(slug)
            .first<string>("notice_key")
        : null);
    if (!selected) return [];
    const rows = await db.sql
      .prepare(
        "SELECT " +
          columns +
          " FROM explore_versions v" +
          repairs +
          " WHERE v.notice_key=? AND v.observed<?" +
          (beforeId
            ? " AND (v.observed,v.ordinal,v.id)<(SELECT observed,ordinal,id FROM explore_versions WHERE notice_key=? AND id=?)"
            : "") +
          (id ? " AND v.id=?" : "") +
          " ORDER BY v.observed DESC,v.ordinal DESC,v.id DESC LIMIT 16",
      )
      .bind(
        Number.MAX_SAFE_INTEGER,
        selected,
        before ?? Number.MAX_SAFE_INTEGER,
        ...(beforeId ? [selected, beforeId] : []),
        ...(id ? [id] : []),
      )
      .all<Stored>();
    return rows.results.map(decode);
  },
});

type Run = { source: string; attempted: number; succeeded: number | null; items: number | null; failed: number };
export const health = query({
  args: {},
  handler: async ({ db }) => {
    const runs = await db.sql.prepare("SELECT source,attempted,succeeded,items,failed FROM explore_runs").all<Run>();
    for (const source of ["fsa", "fda", "fda-announcements", "fsis"]) {
      const recent = await db
        .query("ingestionRuns")
        .withIndex("by_source_startedAt", (q) => q.eq("source", source))
        .order("desc")
        .first();
      const good = await db
        .query("ingestionRuns")
        .withIndex("by_source_status_completedAt", (q) => q.eq("source", source).eq("status", "success"))
        .order("desc")
        .first();
      if (recent)
        runs.results.push({
          source,
          attempted: recent.startedAt,
          succeeded: good?.completedAt ?? null,
          items: good?.incidentsFound ?? null,
          failed: recent.status === "success" ? 0 : 1,
        });
    }
    const pending = await db.sql
      .prepare("SELECT count(*) AS total FROM explore_inbox WHERE blocked=0")
      .first<number>("total");
    const blocked = await db.sql
      .prepare("SELECT count(*) AS total FROM explore_inbox WHERE blocked=1")
      .first<number>("total");
    const unconfirmed = await db.sql.prepare("SELECT count(*) AS total FROM explore_retry").first<number>("total");
    return { runs: runs.results, pending, unconfirmed, blocked, checked: Date.now() };
  },
});

// Never publish a partially imported run. Read the compact evidence before
// crossing the service binding. The original response stays private.
type Pending = {
  seq: number;
  payload: string | null;
  status: string | null;
  baseline: number;
  run: string | null;
  queued: number;
};
type Work = { seq: number; item: Version | null; blocked?: boolean };
export const pending = internalQuery({
  args: {},
  handler: async ({ db }): Promise<Work[]> => {
    const rows = await db.sql
      .prepare(
        `SELECT p.seq,p.run,p.baseline,p.queued,coalesce(p.snapshot,i.payload) AS payload,
      json_extract(r.payload,'$.status') AS status FROM explore_inbox p
      LEFT JOIN records i ON i.id=p.incident AND i.table_name='incidents'
      LEFT JOIN records r ON r.id=p.run AND r.table_name='ingestionRuns'
      WHERE p.blocked=0 AND json_extract(r.payload,'$.status') IS NOT 'running'
        AND NOT EXISTS(SELECT 1 FROM explore_inbox older WHERE older.incident=p.incident AND older.blocked=0 AND older.seq<p.seq)
      ORDER BY p.seq LIMIT 20`,
      )
      .all<Pending>();
    return rows.results.map((row) => {
      if (row.status === "failed" || row.status === "partial") return { seq: row.seq, item: null };
      if (!row.payload || (row.run && row.status !== "success" && !(row.baseline && !row.status)))
        return { seq: row.seq, item: null, blocked: true };
      const item = JSON.parse(row.payload) as Doc<"incidents">;
      try {
        const capture = archiveIncident(item, row.baseline ? row.queued : item.retrievedAt);
        if (!capture) return { seq: row.seq, item: null, blocked: true };
        return { seq: row.seq, item: versionSchema.parse(capture) };
      } catch (error) {
        if (!(error instanceof z.ZodError || error instanceof RangeError)) throw error;
        // Isolate invalid metadata and retain the inbox item for an operator.
        return { seq: row.seq, item: null, blocked: true };
      }
    });
  },
});

// This archive has its own transaction boundary. D1 atomically advances the
// head, acknowledges captured work and records successful listing snapshots.
export const commit = internalMutation({
  args: {
    items: z.array(versionSchema.extend({ seq: z.number().int().positive().optional() })).max(500),
    blocked: z.array(z.number().int()).max(20).optional(),
    ack: z.array(z.number().int()).max(20),
    source: feed.optional(),
    attempted: z.number(),
    failed: z.boolean(),
  },
  handler: async ({ db }, { items, ack, blocked, source, attempted, failed }) => {
    const { observations, guard } = await enrichHeadlines(db.sql, failed ? [] : items);
    const writes = observations.flatMap((v) => [
      append(db.sql, v),
      ...(v.seq ? finishCapture(db.sql, { ...v, seq: v.seq }) : []),
    ]);
    if (guard) writes.unshift(guard);
    if (blocked?.length)
      writes.push(
        db.sql
          .prepare("UPDATE explore_inbox SET blocked=1 WHERE seq IN (SELECT value FROM json_each(?))")
          .bind(JSON.stringify(blocked)),
      );
    // Only confirmed failures may be discarded without an observation.
    if (!failed && ack.length)
      writes.push(
        db.sql
          .prepare(
            `DELETE FROM explore_inbox WHERE seq IN (SELECT value FROM json_each(?))
            AND EXISTS (SELECT 1 FROM records r WHERE r.id=explore_inbox.run
              AND r.table_name='ingestionRuns' AND json_extract(r.payload,'$.status') IN ('failed','partial'))`,
          )
          .bind(JSON.stringify(ack)),
      );
    if (source)
      writes.push(
        db.sql
          .prepare(
            `INSERT INTO explore_runs(source,attempted,succeeded,items,failed) VALUES(?,?,?,?,?)
      ON CONFLICT(source) DO UPDATE SET attempted=excluded.attempted,succeeded=coalesce(excluded.succeeded,explore_runs.succeeded),
        items=coalesce(excluded.items,explore_runs.items),failed=excluded.failed WHERE excluded.attempted>=explore_runs.attempted`,
          )
          .bind(source, attempted, failed ? null : attempted, failed ? null : items.length, failed ? 1 : 0),
      );
    if (writes.length) await db.sql.batch(writes);
  },
});

export const refresh = internalAction({
  args: { source: feed.optional() },
  handler: async (ctx, { source }): Promise<number> => {
    const attempted = Date.now();
    if (!source) await ctx.runMutation(internal.incidents.reconcileFailedImports, {});
    const work: Work[] = source ? [] : await ctx.runQuery(internal.explore.pending, {});
    try {
      const items = source
        ? (await fetchListing(source)).map((n) => version(n, attempted))
        : work.flatMap((w) => (w.item ? [{ ...w.item, seq: w.seq }] : []));
      // Only public fields are retained in the archive bucket. Private importer
      // data, account details and pack checks never enter the export.
      if (work.length) {
        for (const item of items) await ctx.storage.put("explore/" + item.digest + ".json", canonical(item.notice));
      }
      await ctx.runMutation(internal.explore.commit, {
        source,
        items,
        ack: work.filter((w) => !w.blocked && !w.item).map((w) => w.seq),
        blocked: work.filter((w) => w.blocked).map((w) => w.seq),
        attempted,
        failed: false,
      });
      if (work.length) await ctx.scheduler.runAfter(0, internal.explore.refresh, {});
      return items.length;
    } catch (error) {
      if (source)
        await ctx.runMutation(internal.explore.commit, { source, items: [], ack: [], attempted, failed: true });
      throw error;
    }
  },
});

export const refreshAll = internalAction({
  args: {},
  handler: async (ctx): Promise<void> => {
    await ctx.scheduler.runAfter(0, internal.explore.refresh, {});
    for (const [i, source] of feedIds.entries())
      await ctx.scheduler.runAfter((i + 1) * 60000, internal.explore.refresh, { source });
  },
});

// Historical inserts may fill gaps, never replace a newer rolling feed.
export const backfill = internalMutation({
  args: {
    items: z
      .array(noticeSchema.extend({ source: z.enum(["cfia", "rappel"]) }))
      .min(1)
      .max(50),
    observed: z.number().int().positive(),
  },
  handler: async ({ db }, { items, observed }) => {
    const statements = items.map((n) => {
      const url = new URL(n.url);
      if (
        url.origin !== (n.source === "cfia" ? "https://recalls-rappels.canada.ca" : "https://rappel.conso.gouv.fr") ||
        url.username ||
        url.password
      )
        throw new Error("Unknown catalogue host");
      return append(db.sql, version(n, observed), true);
    });
    await db.sql.batch(statements);
  },
});
