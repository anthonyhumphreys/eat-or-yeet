import { notFound } from "next/navigation";
import Link from "next/link";
import { exploreBrowse } from "@/db/explore";
import { entityId, evidence, names } from "@/lib/explore/studies";
import { countries, dateLabel } from "@/lib/explore/model";
import { EntityLinks, NoticeRows } from "../../shared";

export default async function Organisation({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const name = names.find((n) => entityId(n) === decodeURIComponent(id));
  if (!name) notFound();
  const list = evidence
    .filter(({ event }) => event.links.some(([n]) => n === name))
    .sort((a, b) => b.event.date.localeCompare(a.event.date));
  const paramsForArchive = { page: 1, q: name };
  const results = await exploreBrowse(paramsForArchive);
  return (
    <>
      <h1>{name}</h1>
      <p className="ex-lead">
        Documented relationships at the date of each notice. A shared name alone cannot establish ownership or
        responsibility.
      </p>
      <div className="ex-grid">
        <div>
          <h2>Connections in the record</h2>
          <ol className="ex-timeline">
            {list.map(({ study, event, step }) => (
              <li key={study.id + step}>
                <small>
                  {dateLabel(event.date)} · {countries[event.country]} · {event.links.find(([n]) => n === name)?.[1]}
                </small>
                <h3>{event.product}</h3>
                <p>{event.detail}</p>
                <EntityLinks links={event.links.filter(([n]) => n !== name)} />
                <div className="ex-actions">
                  <Link href={"/explore/cases/" + study.id + "?step=" + (step + 1)}>Follow this case</Link>
                  <a href={event.url} rel="noreferrer" target="_blank">
                    Original document
                  </a>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <aside>
          <h2>Text matches in notices</h2>
          <NoticeRows compact result={results} params={paramsForArchive} path="/explore/record" />
        </aside>
      </div>
    </>
  );
}
