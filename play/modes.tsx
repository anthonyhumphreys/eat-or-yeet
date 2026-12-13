import { useState } from "react";
import { ArrowLeft, ArrowRight, ExternalLink, Shuffle } from "lucide-react";
import { archive, historic, site } from "./scenarios";
import { incidents, kinds, products, type Config, type Kind, type Plan } from "./model";
type Start = { start: (plan: Plan) => void };

export function Archive({ start, selected }: { selected: string | null } & Start) {
  const [id, setId] = useState(selected);
  const [step, setStep] = useState(0);
  const study = archive.find((s) => s.id === id);
  if (!study)
    return (
      <>
        <span className="eyebrow">12 documented investigations</span>
        <h2>Archives</h2>
        <p>Follow the evidence first. Then try a fictional response to a similar problem.</p>
        <div className="choices">
          {archive.map((s) => (
            <button
              key={s.id}
              onClick={() => {
                setId(s.id);
                setStep(0);
              }}
            >
              <span>
                <small>
                  {s.events[0].date.slice(0, 4)} · {s.category}
                </small>
                {s.title}
              </span>
              <ArrowRight />
            </button>
          ))}
        </div>
      </>
    );
  const event = study.events[step];
  return (
    <>
      <button className="text" onClick={() => setId(null)}>
        <ArrowLeft /> All cases
      </button>
      <h2>{study.title}</h2>
      <p>{study.intro}</p>
      <article className="evidence">
        <span className="eyebrow">
          Historical record · {step + 1} / {study.events.length}
        </span>
        <h3>{event.title}</h3>
        <strong>
          {event.date} · {event.country}
        </strong>
        <p>{event.detail}</p>
        <ul>
          {event.links.map(([name, role]) => (
            <li key={name + role}>
              {role} · {name}
            </li>
          ))}
        </ul>
        <a href={event.url} target="_blank" rel="noreferrer">
          Read the source <ExternalLink />
        </a>
        <div className="pair">
          <button onClick={() => setStep(step - 1)} disabled={step === 0}>
            Earlier
          </button>
          <button onClick={() => setStep(step + 1)} disabled={step + 1 >= study.events.length}>
            Later
          </button>
        </div>
      </article>
      <p>
        {study.caveat} <a href={site("/explore/cases/" + study.id)}>Full timeline</a>
      </p>
      <p className="notice">
        The game uses invented brands, places, quantities and outcomes. Your choices do not recreate the historical
        response.
      </p>
      <button className="primary" onClick={() => start(historic(study.id))}>
        Play the fictional scenario <ArrowRight />
      </button>
    </>
  );
}
export function Sandbox({ config, start }: { config: Config } & Start) {
  const [c, set] = useState(config);
  const update = (fields: Partial<Config>) => set((x) => ({ ...x, ...fields }));
  return (
    <>
      <span className="eyebrow">Change one thing. Run it again.</span>
      <h2>Sandbox</h2>
      <label>
        Incident
        <select value={c.kind} onChange={(e) => update({ kind: e.target.value as Kind })}>
          {kinds.map((k) => (
            <option key={k} value={k}>
              {incidents[k].title}
            </option>
          ))}
        </select>
      </label>
      <label>
        Product
        <select value={c.product} onChange={(e) => update({ product: e.target.value })}>
          {products.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      <label>
        Labels sharing the run · {c.brands}
        <input type="range" min={1} max={3} value={c.brands} onChange={(e) => update({ brands: +e.target.value })} />
      </label>
      <label>
        Initial lots · {c.batches} × 500 packs
        <input type="range" min={1} max={6} value={c.batches} onChange={(e) => update({ batches: +e.target.value })} />
      </label>
      <label>
        Shop turnover
        <select value={c.pace} onChange={(e) => update({ pace: +e.target.value })}>
          <option value={1}>Quiet morning</option>
          <option value={2}>Regular trading</option>
          <option value={3}>Weekend rush</option>
        </select>
      </label>
      <label className="check">
        <input type="checkbox" checked={c.records} onChange={(e) => update({ records: e.target.checked })} /> Digitised
        dispatch and receipt records
      </label>
      <p>Paper trails slow investigations and make it harder to match purchases.</p>
      <div className="pair">
        <label>
          World seed
          <input
            type="number"
            value={c.seed || ""}
            min={1}
            max={99999999}
            onChange={(e) => update({ seed: +e.target.value })}
          />
        </label>
        <button onClick={() => update({ seed: 1 + Math.floor(Math.random() * 99999998) })}>
          <Shuffle /> Random
        </button>
      </div>
      <button
        className="primary"
        disabled={!Number.isInteger(c.seed) || c.seed > 99999999 || c.seed < 1}
        onClick={() => start({ mode: "sandbox", config: c, moves: [] })}
      >
        Build this world <ArrowRight />
      </button>
    </>
  );
}
