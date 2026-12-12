"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { countries, dateLabel } from "@/lib/explore/model";
import type { Study } from "@/lib/explore/studies";

// Only render edges explicitly attached to a cited event. The same product
// label can occur in several events, each with different roles and dates.
export function Connections({ study, initial }: { study: Study; initial?: string }) {
  const names = [...new Set(study.events.flatMap((e) => e.links.map(([name]) => name)))];
  const count = (name: string) => study.events.filter((e) => e.links.some(([n]) => n === name)).length;
  const ranked = names.sort((a, b) => count(b) - count(a));
  const [name, setName] = useState(initial && names.includes(initial) ? initial : ranked[0]);
  const choose = (value: string) => {
    setName(value);
    const url = new URL(window.location.href);
    url.searchParams.set("focus", value);
    url.hash = "connections";
    window.history.replaceState(null, "", url);
  };
  const edges = study.events.flatMap((event, step) =>
    event.links.flatMap(([n, role]) => (n === name ? [{ event, step, role }] : [])),
  );
  if (!edges.length) return null;
  return (
    <section id="connections">
      <h2>Trace a connection</h2>
      <p className="ex-meta">Choose a name or code to reveal its documented role in each notice.</p>
      <div className="ex-network" aria-live="polite">
        <div className="ex-node">
          <label htmlFor="focus">Name or identifier</label>
          <select id="focus" value={name} onChange={(e) => choose(e.target.value)}>
            {ranked.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </div>
        <ul>
          {edges.map(({ event, role, step }) => (
            <li key={step}>
              <span>
                {role} · {countries[event.country]}
              </span>
              <Link href={"?step=" + (step + 1) + "&focus=" + encodeURIComponent(name) + "#event-" + (step + 1)}>
                {event.product}
              </Link>
              <a href={event.url} target="_blank" rel="noreferrer">
                {dateLabel(event.date)} <ArrowUpRight aria-hidden size={14} />
              </a>
              {event.links.length > 1 && (
                <div>
                  Also named{" "}
                  {event.links
                    .filter(([other]) => other !== name)
                    .map(([other]) => (
                      <button key={other} type="button" onClick={() => choose(other)}>
                        {other}
                      </button>
                    ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
