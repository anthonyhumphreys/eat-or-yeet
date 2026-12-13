import Link from "next/link";
import { exploreBrowse } from "@/db/explore";
import { searchEvidence } from "@/lib/explore/studies";
import { urlFor, type Params } from "@/lib/explore/params";
import { FilterBar, getFilters, Invalid, NoticeRows, StudyList } from "../shared";

export const metadata = { title: "Public record" };
const path = "/explore/record";
export default async function RecordPage({ searchParams }: { searchParams: Promise<Params> }) {
  const selected = getFilters(await searchParams);
  if (!selected) return <Invalid path={path} />;
  const data = await exploreBrowse(selected);
  const studies = Array.from(new Set(searchEvidence(selected.q, selected.country).map((row) => row.study)));
  return (
    <>
      <h1>Public record</h1>
      <p className="ex-lead">
        Compare versions of published notices. One case can produce several notices. Counts describe the records we
        hold.
      </p>
      <div className="ex-actions">
        <Link
          href={urlFor(path, { ...selected, revisions: false, page: 1 })}
          aria-current={!selected.revisions ? "page" : undefined}
        >
          Latest notices
        </Link>
        <Link
          href={urlFor(path, { ...selected, revisions: true, page: 1 })}
          aria-current={selected.revisions ? "page" : undefined}
        >
          All recorded edits
        </Link>
        <Link href="/explore/record?revisions=1&change=Correction">Correction log</Link>
      </div>
      <FilterBar path={path} value={selected} advanced />
      <div className="ex-grid">
        <div>
          <h2>
            {selected.entity
              ? (selected.role ?? "Field") + " · " + selected.entity
              : selected.revisions
                ? "Recorded edits"
                : "Archived notices"}
          </h2>
          {selected.revisions && (
            <p>Every recorded edit after the first capture, newest first. Date filters use the notice date.</p>
          )}
          {selected.asOf && <p>Last version observed by the end of {selected.asOf} UTC.</p>}
          {selected.change && <p>Change · {selected.change}</p>}
          <NoticeRows result={data} params={selected} path={path} />
        </div>
        <aside>
          <h2>Reconstructed histories</h2>
          <p className="ex-meta">Selected cases by text and country. Other filters apply to the archive only.</p>
          <StudyList list={studies.slice(0, 6)} />
          <Link className="ex-inline" href="/explore/coverage">
            How dates and edits are recorded
          </Link>
        </aside>
      </div>
    </>
  );
}
