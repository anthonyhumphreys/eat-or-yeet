import { Gamepad2 } from "lucide-react";
import Link from "next/link";
import { exploreBrowse } from "@/db/explore";
import { byId, searchEvidence, studies } from "@/lib/explore/studies";
import { monthFilters, urlFor, type Params } from "@/lib/explore/params";
import { ArchiveMap, CasePlayer } from "./atlas";
import { getFilters, FilterBar, Invalid, NoticeRows, StudyList } from "./shared";

export default async function ExplorePage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const selected = getFilters(params);
  if (!selected) return <Invalid path="/explore" />;
  const month = params.month ?? "";
  const bounds = typeof month === "string" ? monthFilters(selected, month) : null;
  if (!bounds || typeof month !== "string") return <Invalid path="/explore" />;
  const timeline = await exploreBrowse(selected);
  const effective = { ...bounds, snapshot: timeline?.snapshot ?? selected.snapshot };
  const result = month && timeline ? await exploreBrowse(effective) : timeline;
  const studiesFound = Array.from(new Set(searchEvidence(selected.q, selected.country).map((r) => r.study)));
  const archive = Boolean(timeline?.months.length);
  const featured = urlFor("/explore", effective) === "/explore" ? byId("cucumbers") : undefined;
  return (
    <>
      <h1>Explore recalls</h1>
      <p className="ex-lead">Follow food notices across borders. See who published them and what changed.</p>
      <FilterBar value={effective} path="/explore" advanced />
      <div className="ex-actions">
        <a href={urlFor("/explore/list", effective)}>List only</a>
        <Link href="#cases">Browse investigations</Link>
        <a href="/play">
          <Gamepad2 /> Play The Butterfly Effect
        </a>
      </div>
      <div className="ex-grid">
        <div>
          {timeline?.months.length && result?.total ? (
            <ArchiveMap key={JSON.stringify(selected)} filters={effective} months={timeline.months} month={month} />
          ) : featured ? (
            <CasePlayer key={featured.id} study={featured} initial={6} />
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
            <NoticeRows compact result={result} params={effective} path="/explore" />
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
