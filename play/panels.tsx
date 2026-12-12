import { useState } from "react";
import { ArrowRight, Clock3, Check, PackageSearch, X, TriangleAlert } from "lucide-react";
import {
  amendment,
  batch,
  clock,
  code,
  completed,
  decisions,
  districts,
  duration,
  finish,
  incidents,
  labels,
  locations,
  order,
  reason,
  report,
  type Action,
  type Plan,
  END,
  ALERT,
} from "./model";
import { packPosition, scopeText, score, type Frame, type Run } from "./engine";
import { archive } from "./scenarios";

export function Inspector({
  run,
  plan,
  t,
  focus,
  close,
  route,
  follow,
}: {
  run: Run;
  plan: Plan;
  t: number;
  focus: number;
  close: () => void;
  route: number;
  follow: (i: number) => void;
}) {
  const [index, setIndex] = useState(0);
  const c = plan.config;
  const samples = run.examples.filter((p) =>
    focus === 7
      ? p.shop % 3 === route
      : focus >= 3 && focus <= 5
        ? p.shop % 3 === focus - 3
        : focus === 6
          ? p.sold <= t && p.held > t
          : true,
  );
  const pack = samples[index % samples.length];
  const hints = [
    "Tap through the supplier records. One grower may appear on several lot sheets.",
    "The roof lifts in 3D. Compare the plant mark and lot across packs on the line.",
    "Use the dispatch ledger to follow a van to its district.",
    ...districts.map(
      (d, i) => d + " represents " + (i === 0 ? 34 : 33) + " shops. Inspect a sample from its deliveries.",
    ),
    "Each roof represents a neighbourhood. A receipt identifies a sale, not who saw a notice.",
    "Follow a delivery route from the depot. Different loads travel this road through the day.",
  ];
  return (
    <>
      <div className="row">
        <span className="eyebrow">Inspect · {clock(t)}</span>
        <button onClick={close} aria-label="Close inspection">
          <X />
        </button>
      </div>
      <h2>{locations[focus]}</h2>
      <p>{hints[focus]}</p>
      {(focus === 7 || focus === 2) && (
        <label>
          Follow a van
          <select
            value={focus === 2 ? "" : route}
            onChange={(e) => {
              follow(+e.target.value);
              setIndex(0);
            }}
          >
            {focus === 2 && (
              <option value="" disabled>
                Choose a route
              </option>
            )}
            {districts.map((name, i) => (
              <option key={name} value={i}>
                {name} route
              </option>
            ))}
          </select>
        </label>
      )}
      {pack ? (
        <>
          <div className={"packet brand" + pack.label}>
            <span>{labels[pack.label]}</span>
            <strong>{c.product}</strong>
            <small>
              {batch(c, pack.lot)} · Plant {pack.site} · Grower G{pack.grower}
            </small>
            <div className="barcode" />
          </div>
          <span className="eyebrow">Ledger sample · Pack #{pack.serial + 1}</span>
          <p>
            {districts[pack.shop % 3]} · Shop {pack.shop + 1}
            <br />
            Scheduled departure {clock(pack.left)} · Delivery {clock(pack.arrived)}
          </p>
          <div className="notice">Now · {packPosition(pack, t)}</div>
          <div className="pair">
            <button onClick={() => setIndex((index + samples.length - 1) % samples.length)}>Previous</button>
            <button onClick={() => setIndex((index + 1) % samples.length)}>Next pack</button>
          </div>
        </>
      ) : (
        <p className="notice">No sample purchases yet. Check back after the shops open.</p>
      )}
      <button className="primary" onClick={close}>
        Return to response <ArrowRight />
      </button>
    </>
  );
}
function MatchLot({ plan, t, hold, cancel }: { plan: Plan; t: number; hold: () => void; cancel: () => void }) {
  const [miss, setMiss] = useState("");
  const c = plan.config,
    match = c.seed % 3;
  const cards = [0, 1, 2].map((i) => {
    const index = (i + 3 - match) % 3;
    const lot = index === 0 ? c.batches - 1 : c.batches + index;
    return labels[index === 0 ? c.brands - 1 : 0] + " · " + batch(c, lot);
  });
  return (
    <div className="drill">
      <h3>Which pack belongs in the hold?</h3>
      <p>
        Find a lot in the original trace. A correct match starts the {duration(c, "hold")}-minute hold for all original
        lots.
      </p>
      <b>{scopeText(c, 0)}</b>
      {cards.map((card, i) => (
        <button key={card} disabled={!!reason(plan, t, "hold")} onClick={() => (i === match ? hold() : setMiss(card))}>
          {card}
        </button>
      ))}
      {miss && <p role="status">{miss} is outside the listed lots. Check the code even when the brand matches.</p>}
      <button className="text" onClick={cancel}>
        Back to decisions
      </button>
    </div>
  );
}

export function Mission({
  plan,
  t,
  act,
  skip,
  change,
  review,
  pause,
}: {
  pause: () => void;
  plan: Plan;
  t: number;
  act: (a: Action) => void;
  skip: (t: number) => void;
  change: () => void;
  review: boolean;
}) {
  const [matching, match] = useState(false);
  const c = plan.config,
    complete = completed(plan, t);
  const active = plan.moves.find((m) => m.at <= t && t < finish(c, m));
  const amendmentTime = amendment(c);
  const study = archive.find((s) => s.id === plan.study);
  const edited = t >= amendmentTime;
  const future = plan.moves.some((m) => m.at > t);
  const open = order.filter((a) => !complete.includes(a) && (a !== "amend" || edited));

  if (t < ALERT)
    return (
      <>
        <span className="eyebrow">Chapter 01 · Before the call</span>
        <h2>An ordinary morning</h2>
        <p>
          Ten thousand packs are moving through the island. Tap a building to look inside, or follow a delivery van.
        </p>
        <div className="brief">
          <b>You’re running recall response.</b>
          <p>
            Trace the affected lots. Intercept packs before they sell and help households identify earlier purchases.
            Avoid holding unrelated stock.
          </p>
        </div>
        {study && <p>Fictional exercise inspired by “{study.title}”.</p>}
        <button className="primary" onClick={() => skip(ALERT)}>
          Take the call at 09:14 <ArrowRight />
        </button>
        <p className="hint">The clock pauses at the first report. Take as long as you like to decide.</p>
      </>
    );
  return (
    <>
      <span className="eyebrow">
        <TriangleAlert />
        {edited ? "Updated notice" : "Incident report"} · {clock(edited ? amendmentTime : ALERT)}
      </span>
      <h2>{incidents[c.kind].title}</h2>
      <div className="ticket">
        <b>Sunfield · {c.product}</b>
        <span>Reported lot {code(c)}</span>
      </div>
      {!complete.length && <p>{incidents[c.kind].brief}</p>}
      {edited && (
        <div className="notice">
          <b>
            Lot {batch(c, c.batches)} added at {clock(amendmentTime)}.
          </b>{" "}
          Extend the original hold and notice to include it.
        </div>
      )}
      {complete.includes("dispatch") && (
        <div className="brief">
          <b>Traced · {scopeText(c, t)}</b>
          <p>
            {labels.slice(0, c.brands).join(" / ")} · {c.records ? "Digital" : "Paper"} records
          </p>
        </div>
      )}
      {complete.length > 0 && complete.at(-1) !== "dispatch" && (
        <p className="finding">
          <Check />
          {report(plan, complete[complete.length - 1])}
        </p>
      )}
      {active ? (
        <button className="primary" onClick={() => skip(finish(c, active))}>
          {decisions[active.action][0]} · Jump to {clock(finish(c, active))}
        </button>
      ) : review || future ? (
        <>
          <p>This is a recorded timeline. Take over here to try a different decision.</p>
          <button className="primary" onClick={change}>
            Change the timeline <ArrowRight />
          </button>
        </>
      ) : (
        <>
          {open.length > 0 && <h3>Choose your response</h3>}
          {matching ? (
            <MatchLot
              plan={plan}
              t={t}
              hold={() => {
                match(false);
                act("hold");
              }}
              cancel={() => match(false)}
            />
          ) : (
            <div className="decisions">
              {open.map((a) => {
                const why = reason(plan, t, a);
                return (
                  <button
                    key={a}
                    disabled={!!why}
                    onClick={() => {
                      if (a === "hold") {
                        pause();
                        match(true);
                      } else act(a);
                    }}
                  >
                    <span>
                      {decisions[a][0]}
                      <small>
                        {why ||
                          (a === "brand" && c.brands === 1
                            ? "Fast. Includes every unrelated lot too."
                            : decisions[a][1])}
                      </small>
                    </span>
                    <b>
                      <Clock3 />
                      {duration(c, a)}m
                    </b>
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
      {complete.length > 0 && (
        <details>
          <summary>Decision log · {complete.length}</summary>
          {plan.moves
            .filter((m) => finish(c, m) <= t)
            .map((m) => (
              <p key={m.action}>
                <b>
                  {clock(finish(c, m))} · {decisions[m.action][0]}
                </b>
                <br />
                {report(plan, m.action)}
              </p>
            ))}
        </details>
      )}
      {Number.isFinite(amendmentTime) && !edited && (
        <button className="text" onClick={() => skip(amendmentTime)}>
          Wait for the next bulletin
        </button>
      )}
      <button className="text" onClick={() => skip(END)}>
        See the outcome at 16:00 <ArrowRight />
      </button>
    </>
  );
}

export function Results({
  plan,
  run,
  old,
  again,
  rewind,
  share,
  ghost,
}: {
  plan: Plan;
  run: Run;
  old?: Frame;
  ghost?: Run;
  again: () => void;
  rewind: (t: number) => void;
  share: () => void;
}) {
  const f = run.frames[END],
    located = f.held + f.found,
    missing = run.affected - located;
  const index = ghost
    ? run.examples.findIndex(
        (p, i) => p.serial < run.affected && packPosition(p, END) !== packPosition(ghost.examples[i], END),
      )
    : -1;
  const pack = run.examples[index];
  const delta = old ? located - old.held - old.found : 0;
  return (
    <>
      <span className="eyebrow">End of shift · 16:00</span>
      <h2>{Math.round((located / run.affected) * 100)}% located</h2>
      <p>
        Of {run.affected.toLocaleString("en-GB")} affected packs, {f.held} were held and {f.found} matched at home.{" "}
        {missing} remain unaccounted for.
      </p>
      <div className="brief">
        <b>Response score · {score(f, run.affected)} / 100</b>
        <p>Percentage located, less up to 30 points for holding unrelated stock. {f.extra} unrelated packs held.</p>
      </div>
      {old && (
        <div className="ghostnote">
          {delta === 0 ? "Same number located" : Math.abs(delta) + (delta > 0 ? " more" : " fewer") + " located"}{" "}
          compared with your previous timeline. {old.extra} unrelated packs held on that run.
        </div>
      )}
      {pack && ghost && (
        <div className="brief">
          <b>One pack, two outcomes</b>
          <p>
            Pack #{pack.serial + 1} · {labels[pack.label]} · {batch(plan.config, pack.lot)} · {districts[pack.shop % 3]}
          </p>
          <p>
            Before · {packPosition(ghost.examples[index], END)}
            <br />
            Now · {packPosition(pack, END)}
          </p>
        </div>
      )}
      <p>
        {f.extra
          ? "Holding a whole brand caught unrelated lots. Can a more precise trace do better?"
          : !f.found && f.homes
            ? "A shop hold cannot reach earlier purchases. Try issuing a notice sooner."
            : plan.config.kind === "extension" && !plan.moves.some((m) => m.action === "amend")
              ? "The second notice widened the trace. Try responding to the extra lot."
              : "Try tracing deliveries at the first report. Compare which neighbourhoods still need a response."}
      </p>
      <button className="primary" onClick={() => rewind(ALERT)}>
        Change the first decision <ArrowRight />
      </button>
      <div className="pair">
        <button onClick={() => rewind(END - 120)}>Rewind 2 hours</button>
        <button onClick={again}>Watch replay</button>
      </div>
      <button className="text" onClick={share}>
        <PackageSearch /> Share this timeline
      </button>
    </>
  );
}
