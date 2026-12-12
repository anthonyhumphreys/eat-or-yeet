import Link from "next/link";
import { ArrowDownToLine, ArrowRight, ChevronRight, Search } from "lucide-react";
import {
  countries,
  countryKeys,
  sources,
  sourceKeys,
  dateLabel,
  editTypes,
  roles,
  type Filters,
} from "@/lib/explore/model";
import { entityId, type Study } from "@/lib/explore/studies";
import { urlFor, filters, type Params } from "@/lib/explore/params";
import type { BrowseResult } from "@/db/explore";

export function getFilters(params: Params) {
  try {
    return filters(params);
  } catch {
    return null;
  }
}
export function Invalid({ path }: { path: string }) {
  return (
    <section>
      <h1>Check your filters</h1>
      <p>Choose a valid date range, source and page.</p>
      <Link href={path}>Clear filters</Link>
    </section>
  );
}
export function FilterBar({ value, path, advanced = false }: { value: Filters; path: string; advanced?: boolean }) {
  const applied = Boolean(
    value.q ||
      value.country ||
      value.from ||
      value.to ||
      value.source ||
      value.changed ||
      value.role ||
      value.asOf ||
      value.change ||
      value.entity ||
      value.revisions,
  );
  return (
    <form action={path} method="get" className="ex-search" key={urlFor(path, value)}>
      {value.revisions && <input type="hidden" name="revisions" value="1" />}
      <div className="ex-line">
        <label>
          <span className="sr-only">Find a product, company or code</span>
          <Search aria-hidden />
          <input type="search" name="q" maxLength={120} placeholder="Product, company or code" defaultValue={value.q} />
        </label>
        <select name="country" aria-label="Publishing country" defaultValue={value.country ?? ""}>
          <option value="">All countries</option>
          {countryKeys.map((k) => (
            <option key={k} value={k}>
              {countries[k]}
            </option>
          ))}
        </select>
        <button className="ex-primary" type="submit">
          Search
        </button>
        {applied && <Link href={path}>Clear</Link>}
      </div>
      {advanced && (
        <details
          open={Boolean(
            value.from ||
              value.to ||
              value.source ||
              value.role ||
              value.change ||
              value.asOf ||
              value.changed ||
              value.entity,
          )}
        >
          <summary>Filter by date, source, relationship or change</summary>
          <div className="ex-extra">
            <label>
              From
              <input type="date" name="from" defaultValue={value.from} />
            </label>
            <label>
              Through
              <input type="date" name="to" defaultValue={value.to} />
            </label>
            <label>
              As observed by (UTC)
              <input type="date" name="asOf" defaultValue={value.asOf} />
            </label>
            <label>
              {value.revisions ? "Change" : "Latest change"}
              <select name="change" defaultValue={value.change}>
                <option value="">Any change or first capture</option>
                {editTypes.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </label>
            <label>
              Source
              <select name="source" defaultValue={value.source}>
                <option value="">All sources</option>
                {sourceKeys.map((k) => (
                  <option key={k} value={k}>
                    {sources[k][1]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Relationship
              <select name="role" defaultValue={value.role}>
                <option value="">Any field</option>
                {roles.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </label>
            <label>
              Exact value
              <input name="entity" defaultValue={value.entity} maxLength={500} />
            </label>
            <label className="ex-checkbox">
              <input type="checkbox" name="changed" value="1" defaultChecked={value.changed} /> Multiple versions
            </label>
            <button className="ex-primary" type="submit">
              Apply filters
            </button>
          </div>
        </details>
      )}
    </form>
  );
}

export function StudyList({ list }: { list: Study[] }) {
  return (
    <div className="ex-list">
      {list.map((item) => (
        <Link className="ex-row" key={item.id} href={"/explore/cases/" + item.id} prefetch={false}>
          <span>
            <strong>{item.title}</strong>
            <small>
              {[...new Set(item.events.map((e) => countries[e.country]))].join(" · ")} ·{" "}
              {item.events[0].date.slice(0, 4)}
            </small>
          </span>
          <ChevronRight aria-hidden />
        </Link>
      ))}
      {!list.length && <p>No investigations match those filters.</p>}
    </div>
  );
}
export function Missing() {
  return (
    <p className="ex-note" role="status">
      The notice archive is unavailable. <Link href="/explore">Historical investigations</Link> remain readable.{" "}
      <Link href="/explore/coverage">Check coverage</Link>
    </p>
  );
}
export function NoticeRows({
  result,
  params,
  path,
  compact = false,
}: {
  result: BrowseResult;
  params: Filters;
  path: string;
  compact?: boolean;
}) {
  if (!result) return <Missing />;
  const { total, pageSize } = result;
  const pinned = { ...params, snapshot: result.snapshot };
  const items = compact ? result.rows.slice(0, 5) : result.rows;
  const multiple = result.groups.reduce((sum, row) => sum + row.changed, 0);
  return (
    <div>
      <p className="ex-meta">
        {total.toLocaleString("en-GB")}{" "}
        {params.revisions
          ? "recorded edits"
          : (total === 1 ? "notice · " : "notices · ") + multiple.toLocaleString("en-GB") + " with multiple versions"}
      </p>
      <div className="ex-list">
        {items.map(({ key, notice: n, archiveDate, previous, id, edits, observed }) => (
          <Link key={id} href={"/explore/record/" + key + "?version=" + id} className="ex-row" prefetch={false}>
            <span>
              <small>
                {countries[sources[n.source][0]]} ·{" "}
                {n.published ? dateLabel(n.published) : (n.updated ? "Updated " : "Observed ") + dateLabel(archiveDate)}{" "}
                {previous ? " · " + (edits.join(", ") || "Revised") : ""}
              </small>
              <strong>{n.title}</strong>
              <small>
                {sources[n.source][1]}
                {params.revisions
                  ? " · Observed " + new Date(observed).toISOString().slice(0, 16).replace("T", " ") + " UTC"
                  : ""}
              </small>
            </span>
            <ChevronRight aria-hidden />
          </Link>
        ))}
        {items.length === 0 && (
          <p className="ex-note">
            There are no recorded entries here. Coverage varies by source.{" "}
            <Link href="/explore/coverage">See source status</Link>
          </p>
        )}
      </div>
      <div className="ex-actions">
        {compact ? (
          <Link href={urlFor("/explore/record", pinned)}>
            Browse the archive <ArrowRight />
          </Link>
        ) : (
          <>
            {params.page > 1 && <Link href={urlFor(path, { ...pinned, page: params.page - 1 })}>Previous page</Link>}
            {total > pageSize && (
              <span>
                Page {params.page} of {Math.ceil(total / pageSize)}
              </span>
            )}
            {params.page * pageSize < total && (
              <Link href={urlFor(path, { ...pinned, page: params.page + 1 })}>
                Next page <ArrowRight />
              </Link>
            )}
            {items.length > 0 && (
              <a href={urlFor("/explore/export", pinned)} download>
                <ArrowDownToLine /> Export this page
              </a>
            )}
            {items.length > 0 && (
              <a
                href={urlFor("/explore/export", { ...pinned, page: 1 }) + (result.snapshot ? "&" : "?") + "totals=1"}
                download
              >
                Export monthly counts
              </a>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export function EntityLinks({ links }: { links: [string, string][] }) {
  return (
    <ul className="ex-entities">
      {links.map(([name, role]) => (
        <li key={role + name}>
          <span>{role}</span>
          <Link prefetch={false} href={"/explore/organisations/" + entityId(name)}>
            {name} <ArrowRight />
          </Link>
        </li>
      ))}
    </ul>
  );
}
