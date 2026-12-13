import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowUpRight, Download, Gamepad2 } from "lucide-react";
import { byId } from "@/lib/explore/studies";
import { countries, places, dateLabel } from "@/lib/explore/model";
import { numberParam, type Params } from "@/lib/explore/params";
import { Connections } from "../../connections";
import { CasePlayer } from "../../atlas";
import { EntityLinks } from "../../shared";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Params> };
export async function generateMetadata({ params }: Props) {
  return { title: byId((await params).slug)?.title ?? "Investigation" };
}

export default async function Investigation({ params, searchParams }: Props) {
  const study = byId((await params).slug);
  if (!study) notFound();
  const query = await searchParams;
  const step = numberParam(query.step) ?? 1;
  const focus = typeof query.focus === "string" ? query.focus : undefined;
  return (
    <>
      <h1>{study.title}</h1>
      <p className="ex-lead">{study.intro}</p>
      <p className="ex-meta">
        Historical investigation · {study.category} · {study.events[0].date.slice(0, 4)}
      </p>
      <div className="ex-grid">
        <div>
          <CasePlayer
            key={study.id + step + String(query.layer)}
            study={study}
            initialLayer={typeof query.layer === "string" ? query.layer : undefined}
            full
            initial={step - 1}
          />
          <div className="ex-actions">
            <a href={"/play?case=" + study.id}>
              <Gamepad2 /> Play a fictional scenario
            </a>
            <a href="#connections">See connections</a>
            <a href={"/explore/export?case=" + study.id} download>
              <Download /> Download evidence
            </a>
            {study.index && (
              <a href={study.index}>
                FDA investigation <ArrowUpRight />
              </a>
            )}
          </div>
          <Connections study={study} initial={focus} key={focus} />
          <section id="events">
            <h2>Public record</h2>
            <p className="ex-meta">
              Selected events reconstructed from publishers’ notices. Dates may refer to a company announcement, agency
              update or review.
            </p>
            <ol className="ex-timeline">
              {study.events.map((event, i) => (
                <li key={i} id={"event-" + (i + 1)}>
                  <Link href={"?step=" + (i + 1) + "#event-" + (i + 1)}>
                    {dateLabel(event.date)} · {countries[event.country]}
                  </Link>
                  <h3>{event.title}</h3>
                  <p>{event.detail}</p>
                  {event.origin && <p>Named origin · {places[event.origin]}</p>}
                  {event.distribution && <p>Named distribution · {places[event.distribution]}</p>}
                  <EntityLinks links={event.links} />
                  <a className="ex-inline" href={event.url} target="_blank" rel="noreferrer">
                    Original document <ArrowUpRight />
                  </a>
                </li>
              ))}
            </ol>
          </section>
        </div>
        <aside>
          <h2>Products in this case</h2>
          <div className="ex-list">
            {study.events.map((e, i) => (
              <a key={i} className="ex-row" href={"#event-" + (i + 1)}>
                <span>
                  <strong>{e.product}</strong>
                  <small>
                    {countries[e.country]} · {dateLabel(e.date)}
                  </small>
                </span>
              </a>
            ))}
          </div>
          <section>
            <h3>Where the evidence stops</h3>
            <p>{study.caveat}</p>
          </section>
        </aside>
      </div>
    </>
  );
}
