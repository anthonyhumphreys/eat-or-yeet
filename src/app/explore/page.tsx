import Link from "next/link";
import { exploreBrowse } from "@/db/explore";
import { byId, searchEvidence, studies } from "@/lib/explore/studies";
import { urlFor, type Params } from "@/lib/explore/params";
import { ArchiveMap, CasePlayer } from "./atlas";
import { getFilters, FilterBar, Invalid, NoticeRows, StudyList } from "./shared";

export default async function ExplorePage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const selected = getFilters(params);
  if (!selected) return <Invalid path="/explore" />;
  const result = await exploreBrowse(selected);
  const studiesFound = Array.from(new Set(searchEvidence(selected.q, selected.country).map((r) => r.study)));
  const story = studiesFound[0] ?? byId("cucumbers")!;
  const archive = Boolean(result?.months.length);
  const featured = selected.q || selected.country ? studiesFound[0] : story;
  return (
    <>
      <h1>Recall atlas</h1>
      <p className="ex-lead">Follow food notices across borders. See who published them and what changed.</p>
      <FilterBar value={selected} path="/explore" advanced />
      <div className="ex-actions">
        <a href={urlFor("/explore/list", selected)}>List only</a>
        <Link href="#cases">Browse investigations</Link>
      </div>
      <div className="ex-grid">
        <div>
          {result?.months.length ? (
            <ArchiveMap
              key={JSON.stringify(selected)}
              filters={{ ...selected, snapshot: result.snapshot }}
              months={result.months}
              initial={typeof params.month === "string" ? params.month : undefined}
            />
          ) : featured ? (
            <CasePlayer key={story.id} study={story} initial={story.id === "cucumbers" ? 6 : 0} />
          ) : (
            <p className="ex-note">
              No mapped results. <Link href="/explore">Clear the filters</Link>
            </p>
          )}
          <p className="ex-meta">
            The map shows publishing countries, not the full distribution of a product. Geography by{" "}
            <a href="https://www.naturalearthdata.com/downloads/110m-cultural-vectors/">Natural Earth</a>.
          </p>
          <section id="notices">
            <h2>Notice archive</h2>
            <NoticeRows compact result={result} params={selected} path="/explore" />
          </section>
        </div>
        <aside id="cases">
          <h2>Investigations</h2>
          <p className="ex-meta">
            Historical cases · {studiesFound.length} of {studies.length}
          </p>
          <StudyList list={studiesFound.slice(0, archive ? 5 : 6)} />
          {studiesFound.length > (archive ? 5 : 6) && (
            <details>
              <summary>More investigations</summary>
              <StudyList list={studiesFound.slice(archive ? 5 : 6)} />
            </details>
          )}
          <Link className="ex-inline" href="/explore/coverage">
            Sources and coverage
          </Link>
        </aside>
      </div>
    </>
  );
}
