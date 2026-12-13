import { browseSchema, type Filters } from "./model";

export type Params = Record<string, string | string[] | undefined>;
export function filters(params: Params): Filters {
  const value = (key: string) => (typeof params[key] === "string" ? params[key] || undefined : undefined);
  const parsed = browseSchema.safeParse({
    q: value("q")?.trim().slice(0, 120),
    country: value("country"),
    source: value("source"),
    from: value("from"),
    to: value("to"),
    role: value("role"),
    entity: value("entity"),
    revisions: value("revisions") === "1" ? true : undefined,
    asOf: value("asOf"),
    change: value("change"),
    snapshot: value("snapshot") ? Number(value("snapshot")) : undefined,
    changed: value("changed") === "1" ? true : undefined,
    page: Number(value("page") ?? 1),
  });
  if (!parsed.success || (parsed.data.from && parsed.data.to && parsed.data.from > parsed.data.to))
    throw new Error("Invalid Explore filters");
  return parsed.data;
}
// Keep the timeline's full range separate from the month shown in the
// archive. Clamp a partial first or last month to the original date filters.
export function monthFilters(filters: Filters, month: string): Filters | null {
  if (!month) return filters;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return null;
  const start = month + "-01";
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  const last = end.toISOString().slice(0, 10);
  const from = filters.from && filters.from > start ? filters.from : start;
  const to = filters.to && filters.to < last ? filters.to : last;
  return from <= to ? { ...filters, page: 1, from, to } : null;
}

export function urlFor(path: string, values: Partial<Filters>) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(values)) {
    if (v === undefined || v === false || v === "" || (k === "page" && v === 1)) continue;
    params.set(k, v === true ? "1" : String(v));
  }
  return path + (params.size ? "?" + params.toString() : "");
}
export const numberParam = (value: Params[string]) =>
  typeof value === "string" && /^[1-9]\d{0,14}$/.test(value) ? Number(value) : undefined;
