import { connection } from "next/server";
import { exploreBrowse, exploreHealth } from "@/db/explore";
import { countries, sourceKeys, sources, dateLabel } from "@/lib/explore/model";
import { Missing } from "../shared";
import Link from "next/link";
export const metadata = { title: "Explore coverage and methodology" };
export default async function Coverage() {
  await connection();
  const [health, result] = await Promise.all([exploreHealth(), exploreBrowse({ page: 1, q: "" })]);
  return (
    <>
      <h1>Sources and coverage</h1>
      <p className="ex-lead">
        Each source covers a different set of notices. A gap in the archive tells us nothing about whether a product is
        affected.
      </p>
      <div className="ex-grid">
        <div>
          <h2>Source status</h2>
          {(!health || !result) && <Missing />}
          {health && (
            <p className="ex-meta">
              {health.pending ?? 0} domestic entries awaiting archive processing. {health.unconfirmed ?? 0} awaiting
              confirmation after an incomplete import. {health.blocked ?? 0} blocked by data errors. Times in UTC.
            </p>
          )}
          <div className="ex-list">
            {sourceKeys.map((key) => {
              const [country, name, scope] = sources[key];
              const run = health?.runs.find((r) => r.source === key);
              const group = result?.groups.find((g) => g.source === key);
              const status = !health
                ? "Unavailable"
                : !run
                  ? "Awaiting import"
                  : run.failed
                    ? "Incomplete or running"
                    : !run.succeeded || health.checked - run.succeeded > 48 * 3600000
                      ? "Stale"
                      : "Checked";
              return (
                <Link key={key} className="ex-row" href={"/explore/record?source=" + key} prefetch={false}>
                  <span>
                    <small>
                      {countries[country]} · {status}
                    </small>
                    <strong>{name}</strong>
                    <small>{scope}</small>
                    {run?.succeeded && (
                      <small>
                        Last successful import · {new Date(run.succeeded).toISOString().slice(0, 16).replace("T", " ")}
                      </small>
                    )}
                    <small>
                      {group
                        ? group.total + " notices · " + dateLabel(group.first) + " to " + dateLabel(group.last)
                        : "No indexed range available"}
                    </small>
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
        <aside>
          <h2>How to read the data</h2>
          <p>
            The atlas counts each publisher reference once, using its latest recorded version. A company and an agency
            can issue separate notices about one event. Counts do not measure risk.
          </p>
          <h3>Publication and observation</h3>
          <p>
            Dates refer to publication where available. Where publication is missing we use the labelled catalogue
            update date, then first observation. Version times show when we saw a record. The interval between postings
            cannot establish when anyone learned of a problem.
          </p>
          <h3>History and gaps</h3>
          <p>
            We check sources daily. A rolling list may drop items between checks. The archive preserves what we
            captured, including earlier editions, and never treats a missing item as resolved. Investigations are
            separate reconstructions from cited documents.
          </p>
          <h3>Relationships</h3>
          <p>
            Company names and site codes come from notices. A shared identifier can help you find another record. It
            does not extend the scope of an official warning.
          </p>
          <h3>Corrections</h3>
          <Link href="/explore/record?revisions=1&change=Correction" className="ex-inline">
            See the correction log
          </Link>
          <p>
            When extraction changes with the same source input, the history labels the correction. Please include a
            version link and supporting source when reporting an error.
          </p>
          <Link href="/support" className="ex-inline">
            Contact Eat or Yeet
          </Link>
        </aside>
      </div>
    </>
  );
}
