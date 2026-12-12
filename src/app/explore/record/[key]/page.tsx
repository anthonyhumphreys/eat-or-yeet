import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight, Download } from "lucide-react";
import { exploreHistory } from "@/db/explore";
import { changes, countries, dateLabel, factLabel, sources } from "@/lib/explore/model";
import { numberParam, urlFor, type Params } from "@/lib/explore/params";
import { Missing } from "../../shared";

type Position = { observed: number; ordinal: number; id: number };
function earlier(a: Position, b: Position) {
  return (a.observed - b.observed || a.ordinal - b.ordinal || a.id - b.id) < 0;
}

const stamp = (ms: number) => new Date(ms).toISOString().replace("T", " ").slice(0, 19) + " UTC";
export const metadata = { title: "Notice history" };
export default async function RecordDetail({
  params,
  searchParams,
}: {
  params: Promise<{ key: string }>;
  searchParams: Promise<Params>;
}) {
  const { key } = await params;
  if (!/^[a-f0-9]{64}$/.test(key)) notFound();
  const query = await searchParams;
  const before = numberParam(query.before),
    beforeId = numberParam(query.beforeId),
    id = numberParam(query.version),
    base = numberParam(query.compare);
  if ((query.version && !id) || (query.compare && !base) || (query.before && !before) || (query.beforeId && !beforeId))
    notFound();
  const rows = await exploreHistory({ key, before, beforeId });
  if (!rows) return <Missing />;
  if (!rows.length) notFound();
  const find = async (target: number) =>
    rows.find((row) => row.id === target) ?? (await exploreHistory({ key, id: target }))?.[0];
  const selected = id ? await find(id) : rows[0];
  if (!selected) notFound();
  const prior = base ?? selected.previous;
  const old = prior ? await find(prior) : null;
  if (prior && (!old || !earlier(old, selected))) notFound();
  const n = selected.notice,
    [country, label] = sources[n.source];
  const link = "/explore/record/" + key;
  const diffs = old ? changes(old.notice, n) : [];
  return (
    <>
      <h1>{n.title}</h1>
      <p className="ex-lead">
        {label} · {countries[country]} ·{" "}
        {n.published
          ? "Published " + dateLabel(n.published)
          : n.updated
            ? "Source updated " + dateLabel(n.updated)
            : "Publication date unavailable"}
      </p>
      <p className="ex-meta">
        Historical record · <code>{n.reference}</code>
        {n.revision ? " · Publisher revision " + n.revision : ""} · Observed {stamp(selected.observed)}
      </p>
      <div className="ex-actions">
        <a href={n.url} rel="noreferrer" target="_blank">
          Official source <ArrowUpRight />
        </a>
        {n.slug && <Link href={"/incidents/" + encodeURIComponent(n.slug)}>Open recall page</Link>}
        <Link href={link + "?version=" + selected.id}>Link to this version</Link>
        <a href={"/explore/export?key=" + key + "&version=" + selected.id} download>
          <Download /> Evidence JSON
        </a>
      </div>
      <div className="ex-grid">
        <div>
          <h2>{old ? "What changed?" : "History starts here"}</h2>
          {old ? (
            <>
              <p className="ex-meta">
                From {stamp(old.observed)} to {stamp(selected.observed)}
              </p>
              {old.raw === selected.raw && old.digest !== selected.digest && (
                <p className="ex-note">Same source data. The extraction changed. This is an Eat or Yeet correction.</p>
              )}
              {!diffs.length && <p>These versions have the same displayed fields.</p>}
              {diffs.map((d, i) => (
                <div className="ex-diff" key={i}>
                  <strong>{d.field}</strong>
                  {d.before && (
                    <p>
                      <span>Earlier</span> {d.before}
                    </p>
                  )}
                  {d.after && (
                    <p>
                      <span>Selected</span> {d.after}
                    </p>
                  )}
                </div>
              ))}
            </>
          ) : (
            <p>We have no earlier capture to compare. The publisher may have changed this notice before we saw it.</p>
          )}
          <section>
            <h2>Captured details</h2>
            {n.source === "cfia" && n.published && n.updated && (
              <p className="ex-meta">
                Product, category and issue come from the Canadian catalogue updated {dateLabel(n.updated)}. The
                headline comes from RSS.
              </p>
            )}
            <p>{n.detail || "This listing contains only the headline and a link to the publisher."}</p>
            {n.limited && (
              <p className="ex-note">
                Only part of this notice is indexed. See the source for full scope and instructions.
              </p>
            )}
            <div className="ex-list">
              {n.facts.map((fact, i) => (
                <Link
                  key={i}
                  prefetch={false}
                  className="ex-row"
                  href={urlFor("/explore/record", { entity: fact.value, role: fact.role })}
                >
                  {factLabel(fact)} <ArrowUpRight />
                </Link>
              ))}
            </div>
          </section>
          <details>
            <summary>Evidence identifiers</summary>
            <p>Extraction format {n.extraction}</p>
            <p>SHA-256 of {n.slug ? "captured input" : "indexed listing fields"}</p>
            <code>{selected.raw}</code>
            <p>SHA-256 of normalised fields</p>
            <code>{selected.digest}</code>
          </details>
        </div>
        <aside>
          <h2>Recorded versions</h2>
          <p className="ex-meta">Select another version or compare it to the one shown.</p>
          <div className="ex-list">
            {rows.slice(0, 15).map((row) => (
              <div className="ex-diff" key={row.id}>
                <Link href={link + "?version=" + row.id} aria-current={row.id === selected.id ? "page" : undefined}>
                  {stamp(row.observed)} · #{row.id}
                </Link>
                {earlier(row, selected) && (
                  <Link className="ex-inline" href={link + "?version=" + selected.id + "&compare=" + row.id}>
                    Compare with selected
                  </Link>
                )}
              </div>
            ))}
          </div>
          {rows.length > 15 && (
            <Link className="ex-inline" href={link + "?version=" + selected.id + "&beforeId=" + rows[14].id}>
              Older versions
            </Link>
          )}
          {(before || beforeId || id) && (
            <Link className="ex-inline" href={link}>
              Latest observation
            </Link>
          )}
        </aside>
      </div>
    </>
  );
}
