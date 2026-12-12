import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { exploreBrowse, exploreDirectory } from "@/db/explore";
import { countries, dateLabel, normal, roles } from "@/lib/explore/model";
import { entityId, names, searchEvidence } from "@/lib/explore/studies";
import { urlFor, type Params } from "@/lib/explore/params";
import { getFilters, FilterBar, Invalid, NoticeRows, EntityLinks } from "../shared";

export const metadata = { title: "Food connections" };
const path = "/explore/products";
export default async function Products({ searchParams }: { searchParams: Promise<Params> }) {
  const selected = getFilters(await searchParams);
  if (!selected) return <Invalid path={path} />;
  const [results, directory] = await Promise.all([exploreBrowse({ ...selected, page: 1 }), exploreDirectory(selected)]);
  const records = searchEvidence(selected.q, selected.country);
  const entities = names.filter(
    (name) =>
      normal(name).includes(normal(selected.q)) &&
      records.some(({ event }) => event.links.some(([label]) => label === name)),
  );
  return (
    <>
      <h1>Food connections</h1>
      <p className="ex-lead">
        Find a product, trace an ingredient or look up a plant code. Each link has a named role and a source.
      </p>
      <FilterBar path={path} value={selected} />
      <div className="ex-actions">
        <Link href="#directory">Searchable notice fields</Link>
        <Link href="#investigations">Historical products</Link>
        <Link href="#organisations">Companies and identifiers</Link>
      </div>
      {directory &&
      (!selected.q || directory.entries.length || selected.role || selected.page > 1 || !records.length) ? (
        <section id="directory">
          <h2>In the notice archive</h2>
          <p className="ex-meta">
            Follow an exact field to its dated notices. Matching text can refer to different products or companies.
          </p>
          <form action={path} className="ex-search">
            <div className="ex-line">
              <input type="hidden" name="q" value={selected.q} />
              <input type="hidden" name="country" value={selected.country ?? ""} />
              <select aria-label="Field" name="role" defaultValue={selected.role}>
                <option value="">All fields</option>
                {roles.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
              <button className="ex-primary">Filter fields</button>
            </div>
          </form>
          {directory && (
            <>
              <div className="ex-list ex-fields">
                {directory.entries.map((entry) => (
                  <Link
                    className="ex-row"
                    key={entry.role + entry.value}
                    prefetch={false}
                    href={urlFor("/explore/record", {
                      country: selected.country,
                      role: entry.role,
                      entity: entry.value,
                    })}
                  >
                    <span>
                      <small>
                        {entry.role} · {entry.total} {entry.total === 1 ? "notice" : "notices"}
                      </small>
                      <strong>{entry.value}</strong>
                      <small>
                        {dateLabel(entry.first)}
                        {entry.first !== entry.last ? " – " + dateLabel(entry.last) : ""}
                      </small>
                    </span>
                    <ArrowRight />
                  </Link>
                ))}
              </div>
              {!directory.entries.length && <p>No matching fields. Some sources publish only a headline.</p>}
              <div className="ex-actions">
                {selected.page > 1 && (
                  <Link href={urlFor(path, { ...selected, page: selected.page - 1 }) + "#directory"}>
                    Previous fields
                  </Link>
                )}
                {directory.more && (
                  <Link href={urlFor(path, { ...selected, page: selected.page + 1 }) + "#directory"}>More fields</Link>
                )}
                <Link href={urlFor("/explore/record", { ...selected, page: 1 })}>Search notice text</Link>
              </div>
            </>
          )}
        </section>
      ) : (
        <p className="ex-meta" id="directory">
          {directory
            ? "No matching archive fields. Showing documented cases below."
            : "Archive fields unavailable. Historical investigations remain readable."}
        </p>
      )}
      <div className="ex-grid" id="investigations">
        <div>
          <h2>Products in investigations</h2>
          <p className="ex-meta">
            {records.length} historical entries · A shared site does not extend a recall to another product.
          </p>
          {records.length === 0 && (
            <p className="ex-note">No matching investigations. Check the archive for other notices.</p>
          )}
          <div className="ex-list">
            {records.map(({ study, event, step }, i) => (
              <details className="ex-evidence" key={study.id + step} open={i === 0}>
                <summary>
                  {event.product}
                  <small>
                    {countries[event.country]} · {dateLabel(event.date)}
                  </small>
                </summary>
                <p>{event.detail}</p>
                <EntityLinks links={event.links} />
                <div className="ex-actions">
                  <Link href={"/explore/cases/" + study.id + "?step=" + (step + 1)}>
                    Follow this case <ArrowRight />
                  </Link>
                  <a href={event.url} rel="noreferrer" target="_blank">
                    Source
                  </a>
                </div>
              </details>
            ))}
          </div>
        </div>
        <aside id="organisations">
          <h2>Companies and identifiers</h2>
          <div className="ex-list">
            {entities.map((name) => (
              <Link className="ex-row" key={name} prefetch={false} href={"/explore/organisations/" + entityId(name)}>
                {name}
                <ArrowRight />
              </Link>
            ))}
          </div>
          <section>
            <h2>Notice archive</h2>
            <NoticeRows compact path={path} params={{ ...selected, page: 1 }} result={results} />
          </section>
        </aside>
      </div>
    </>
  );
}
