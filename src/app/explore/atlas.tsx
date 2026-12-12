"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import {
  countries,
  places,
  type Place,
  dateLabel,
  sources,
  type Country,
  type Filters,
  type Source,
} from "@/lib/explore/model";
import { urlFor } from "@/lib/explore/params";
import type { Event, Study } from "@/lib/explore/studies";
import land from "./land.json";

// Natural Earth, 1:110m country boundaries. Publisher locations, never inferred distribution.
const markers: Record<Place, [string, number, number]> = {
  UK: ["GBR", 533, 99],
  IE: ["IRL", 514, 102],
  FR: ["FRA", 546, 121],
  NO: ["NOR", 570, 71],
  FI: ["FIN", 617, 67],
  US: ["USA", 242, 144],
  CA: ["CAN", 227, 90],
  AU: ["AUS", 939, 337],
  NZ: ["NZL", 1056, 383],
  HK: ["HKG", 882, 191],
  SG: ["SGP", 851, 254],
  MX: ["MEX", 233, 189],
  IN: ["IND", 777, 192],
};
const views = {
  World: "0 0 1080 480",
  Europe: "400 24 340 151",
  Americas: "0 25 490 218",
  "Asia Pacific": "680 115 410 310",
};
type Area = keyof typeof views;
const positions = Object.entries(markers) as [Place, [string, number, number]][];
function World<T extends Place>({
  counts,
  active,
  href,
  layer,
}: {
  counts: Partial<Record<T, number>>;
  active?: T;
  href: (c: T) => string;
  layer?: { label: string; control: React.ReactNode };
}) {
  const [area, setArea] = useState<Area>("World");
  const present = positions.filter((pair): pair is [T, [string, number, number]] => Object.hasOwn(counts, pair[0]));
  return (
    <>
      <div className="ex-map">
        {layer?.control}
        <svg
          viewBox={views[area]}
          role="img"
          aria-label={(layer?.label ?? "Publishing countries") + ". A list follows the map."}
        >
          <defs>
            <pattern width="90" height="90" id="graticule" patternUnits="userSpaceOnUse">
              <path d="M90 0H0V90" stroke="var(--border)" strokeDasharray="3 4" fill="none" />
            </pattern>
          </defs>
          <rect width="1080" height="480" fill="url(#graticule)" />
          <g stroke="var(--card)" strokeLinejoin="round" fillRule="evenodd">
            {Object.entries(land).map(([iso, path]) => {
              const country = present.find(([, m]) => m[0] === iso)?.[0];
              return (
                <path
                  key={iso}
                  vectorEffect="non-scaling-stroke"
                  d={path}
                  fill={
                    !country ? "var(--ex-land)" : !active || active === country ? "var(--primary)" : "var(--accent)"
                  }
                />
              );
            })}
          </g>
          {present.map(([c, [, x, y]]) => (
            <a key={c} href={href(c)} tabIndex={-1} aria-label={places[c]}>
              <title>{places[c] + " · " + counts[c]}</title>
              <circle
                cx={x}
                cy={y}
                r={area === "World" ? 8 : 4}
                stroke="var(--card)"
                strokeWidth={2}
                fill="var(--foreground)"
              />
            </a>
          ))}
        </svg>
        <select aria-label="Zoom map" value={area} onChange={(e) => setArea(e.target.value as Area)}>
          {Object.keys(views).map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </div>
      <div className="ex-pins">
        {!present.length && (
          <span className="ex-meta">No location documented for this layer by the selected date.</span>
        )}
        {present.map(([c]) => (
          <Link key={c} href={href(c)} prefetch={false} data-current={c === active}>
            {places[c]} <b>{counts[c]}</b>
          </Link>
        ))}
      </div>
    </>
  );
}

function Player({
  index,
  max,
  label,
  onChange,
}: {
  index: number;
  max: number;
  label: string;
  onChange: (n: number) => void;
}) {
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      if (index >= max) setPlaying(false);
      else onChange(index + 1);
    }, 4800);
    return () => clearTimeout(timer);
  }, [playing, index, max, onChange]);
  const move = (n: number) => {
    setPlaying(false);
    onChange(n);
  };
  if (max < 1) return <p className="ex-single">{label}</p>;
  return (
    <div className="ex-player">
      <button
        type="button"
        className="play"
        aria-label={playing ? "Pause replay" : "Play timeline"}
        onClick={() => {
          if (!playing && index === max) onChange(0);
          setPlaying(!playing);
        }}
      >
        {playing ? <Pause /> : <Play />}
      </button>
      <button type="button" disabled={!index} aria-label="Previous" onClick={() => move(index - 1)}>
        <ChevronLeft />
      </button>
      <input
        type="range"
        aria-label="Timeline"
        min={0}
        max={max}
        value={index}
        aria-valuetext={label}
        onChange={(e) => move(+e.target.value)}
      />
      <button type="button" disabled={index >= max} aria-label="Next" onClick={() => move(index + 1)}>
        <ChevronRight />
      </button>
      <strong>{label}</strong>
    </div>
  );
}

function replaceParam(name: string, value: string) {
  const url = new URL(window.location.href);
  url.searchParams.set(name, value);
  window.history.replaceState(null, "", url);
}

const layers = { country: "Publisher", origin: "Named origin", distribution: "Distribution" };
type Layer = keyof typeof layers;
export function CasePlayer({
  study,
  initial = 0,
  full = false,
  initialLayer,
}: {
  study: Study;
  initial?: number;
  full?: boolean;
  initialLayer?: string;
}) {
  const supported = (Object.keys(layers) as Layer[]).filter((k) => study.events.some((e) => e[k]));
  const [mode, setMode] = useState<Layer>(supported.find((k) => k === initialLayer) ?? "country");
  const place = (e: Event) => e[mode];
  const [step, setStep] = useState(Math.max(0, Math.min(initial, study.events.length - 1)));
  const event = study.events[step];
  const counts: Partial<Record<Place, number>> = {};
  for (const e of study.events.slice(0, step + 1)) {
    const code = place(e);
    if (code) counts[code] = (counts[code] ?? 0) + 1;
  }
  const path = "/explore/cases/" + study.id;
  const select = (n: number) => {
    setStep(n);
    if (full) replaceParam("step", String(n + 1));
  };
  return (
    <div className="ex-figure">
      <World
        counts={counts}
        active={place(event)}
        layer={
          full && supported.length > 1
            ? {
                label: layers[mode],
                control: (
                  <select
                    className="ex-layer"
                    value={mode}
                    aria-label="Map layer"
                    onChange={(e) => {
                      setMode(e.target.value as Layer);
                      replaceParam("layer", e.target.value);
                    }}
                  >
                    {supported.map((key) => (
                      <option value={key} key={key}>
                        {layers[key]}
                      </option>
                    ))}
                  </select>
                ),
              }
            : undefined
        }
        href={(country) => {
          const index = 1 + study.events.findIndex((e) => place(e) === country);
          return path + "?step=" + index + "&layer=" + mode + "#event-" + index;
        }}
      />
      {mode !== "country" && (
        <p className="ex-layer-note ex-meta">
          Counts show mentions in the cited events so far. Locations may cover only part of a country.
        </p>
      )}
      <Player index={step} max={study.events.length - 1} label={dateLabel(event.date)} onChange={select} />
      <div className="ex-event" aria-live="polite">
        <span className="ex-meta">
          Historical case · {countries[event.country]} · {step + 1} of {study.events.length}
        </span>
        <h2>{event.title}</h2>
        <p>{event.detail}</p>
        <div className="ex-actions">
          <a href={event.url} target="_blank" rel="noreferrer">
            Source <ArrowUpRight />
          </a>
          <Link href={full ? "/explore/products?q=" + encodeURIComponent(event.product) : path + "?step=" + (step + 1)}>
            {full ? "Trace products" : "Follow the case"} <ArrowRight />
          </Link>
          <Link href={path + "?step=" + (step + 1) + "#events"}>
            See the record <ArrowRight />
          </Link>
        </div>
      </div>
    </div>
  );
}

export function ArchiveMap({
  months,
  filters,
  initial,
}: {
  months: { source: Source; month: string; total: number }[];
  filters: Filters;
  initial?: string;
}) {
  const periods = [...new Set(months.map((m) => m.month))].sort();
  const [month, setMonth] = useState(initial && periods.includes(initial) ? initial : "");
  const counts: Partial<Record<Country, number>> = {};
  let total = 0;
  for (const row of months) {
    if (month && month !== row.month) continue;
    const c = sources[row.source][0];
    counts[c] = (counts[c] ?? 0) + row.total;
    total += row.total;
  }
  const start = month + "-01",
    end = month + "-" + new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).getUTCDate();
  const link = (country?: Country) =>
    urlFor("/explore/record", {
      ...filters,
      page: 1,
      country: country ?? filters.country,
      from: month && (!filters.from || start > filters.from) ? start : filters.from,
      to: month && (!filters.to || end < filters.to) ? end : filters.to,
    });
  const value = month ? periods.indexOf(month) : periods.length;
  return (
    <div className="ex-figure">
      <World counts={counts} href={link} />
      <Player
        index={value}
        max={periods.length}
        label={month || "All months"}
        onChange={(i) => {
          setMonth(periods[i] ?? "");
          replaceParam("month", periods[i] ?? "");
        }}
      />
      <div className="ex-event" aria-live="polite">
        <h2>
          {total.toLocaleString("en-GB")} {total === 1 ? "notice" : "notices"} · {Object.keys(counts).length}{" "}
          {Object.keys(counts).length === 1 ? "country" : "countries"}
        </h2>
        <p>
          Countries show who issued a notice. Missing publication dates use the catalogue update or first observation.
        </p>
        <div className="ex-actions">
          <Link href={link()}>
            Read these notices <ArrowRight />
          </Link>
          <Link href="/explore/coverage">Check coverage</Link>
        </div>
      </div>
    </div>
  );
}
