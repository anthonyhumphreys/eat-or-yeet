import { useState } from "react";
import {
  ArrowRight,
  Clock3,
  Check,
  PackageSearch,
  X,
  Star,
  ScanSearch,
  Truck,
  PackageCheck,
  Megaphone,
  Warehouse,
  Tags,
  BellPlus,
} from "lucide-react";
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
function MatchLot({ plan, hold, cancel }: { plan: Plan; hold: () => void; cancel: () => void }) {
  const [miss, setMiss] = useState("");
  const c = plan.config,
    match = c.seed % 3;
  const cards = [0, 1, 2].map((i) => {
    const index = (i + 3 - match) % 3;
    const lot = index === 0 ? c.batches - 1 : c.batches + index;
    return { brand: index === 0 ? c.brands - 1 : 0, lot: batch(c, lot) };
  });
  return (
    <div className="drill">
      <span className="eyebrow">Lot check · {duration(c, "hold")} min</span>
      <h3>Which pack should you hold?</h3>
      {miss ? (
        <p role="status">{miss} is outside the listed lots. Try another pack.</p>
      ) : (
        <p>Match a code below, even if the brand is different.</p>
      )}
      <b>{scopeText(c, 0)}</b>
      <div className="shelf">
        {cards.map(({ brand, lot }, i) => (
          <button
            className={"sample label" + brand}
            key={lot}
            disabled={miss === lot}
            onClick={() => (i === match ? hold() : setMiss(lot))}
          >
            <span>{labels[brand]}</span>
            <strong>{lot}</strong>
            <span aria-hidden className="barcode" />
          </button>
        ))}
      </div>
      <button className="text" onClick={cancel}>
        Back to decisions
      </button>
    </div>
  );
}

const icons = {
  line: ScanSearch,
  dispatch: Truck,
  hold: PackageCheck,
  notice: Megaphone,
  depot: Warehouse,
  brand: Tags,
  amend: BellPlus,
};

function Goals({ plan, run, t }: { plan: Plan; run: Run; t: number }) {
  const actions = completed(plan, t);
  const traced = actions.includes("dispatch");
  const responded =
    actions.includes("hold") &&
    actions.includes("notice") &&
    (plan.config.kind !== "extension" || actions.includes("amend"));
  const f = run.frames[t];
  const clean = t === END && responded && !f.extra && score(f, run.affected) >= 90;
  const earned = [traced, responded, clean];
  return (
    <div className="goals" role="group" aria-label={earned.filter(Boolean).length + " of 3 stars"}>
      {["Trace", "Respond", "90+ & precise"].map((label, i) => (
        <span key={label} className={earned[i] ? "earned" : ""}>
          <Star fill={earned[i] ? "currentColor" : "none"} />
          {label}
        </span>
      ))}
    </div>
  );
}

export function Mission({
  plan,
  run,
  t,
  act,
  skip,
  change,
  review,
  pause,
}: {
  pause: () => void;
  plan: Plan;
  run: Run;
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
  const traced = complete.includes("dispatch"),
    held = complete.includes("hold"),
    issued = complete.includes("notice");
  const pending = edited && !complete.includes("amend");
  const awaiting = held && issued && Number.isFinite(amendmentTime) && !edited;
  const responded = held && issued && !pending && !awaiting;
  const f = run.frames[t];
  const last = complete.at(-1);

  if (t < ALERT)
    return (
      <>
        <span className="eyebrow">
          {study ? "Archive · Fictional exercise" : (plan.mode === "sandbox" ? "Sandbox" : "Daily") + " · " + c.product}
        </span>
        <h2>An ordinary morning</h2>
        <p>10,000 packs. One recall. Find the affected packs without pulling the wrong ones.</p>
        <button className="primary call" onClick={() => skip(ALERT)}>
          Take the call at 09:14 <ArrowRight />
        </button>
        <p className="hint">Or tap a pin to explore. The clock pauses for decisions.</p>
        <Goals plan={plan} run={run} t={t} />
        {study && <p>Inspired by “{study.title}”.</p>}
      </>
    );
  if (matching && !reason(plan, t, "hold") && !review && !future)
    return (
      <MatchLot
        plan={plan}
        hold={() => {
          match(false);
          act("hold");
        }}
        cancel={() => match(false)}
      />
    );

  // Offer the two decisions relevant to this stage first. Preserve other
  // legal moves for players experimenting with alternative strategies.
  const priority: Action[] = traced
    ? ["hold", "notice", "amend"]
    : complete.includes("line")
      ? ["dispatch", "depot"]
      : ["line", "brand"];
  const available = priority.filter((a) => !reason(plan, t, a));
  const alternatives = (["depot", "brand"] as const).filter(
    (a) => !priority.includes(a) && !reason(plan, t, a) && !(a === "depot" && held),
  );
  const choice = (a: Action) => {
    const Icon = icons[a];
    return (
      <button
        key={a}
        onClick={() => {
          if (a === "hold") {
            pause();
            match(true);
          } else act(a);
        }}
      >
        <Icon />
        <span>
          {decisions[a][0]}
          <small>{decisions[a][1]}</small>
        </span>
        <b>
          <Clock3 />
          {duration(c, a)}m
        </b>
      </button>
    );
  };
  const message =
    last === "brand"
      ? f.held + " caught, but " + f.extra.toLocaleString("en-GB") + " unrelated packs held."
      : last === "dispatch"
        ? labels.slice(0, c.brands).join(" / ") + " · " + scopeText(c, 0)
        : last === "hold" || last === "depot"
          ? (last === "hold" ? "Lot matched. " : "") +
            f.held.toLocaleString("en-GB") +
            " intercepted. " +
            (f.homes - f.found) +
            " still unmatched at home."
          : last
            ? report(plan, last)
            : "";
  const heading = active
    ? decisions[active.action][0]
    : responded
      ? "Response complete"
      : awaiting
        ? "A second call is due"
        : pending && held && issued
          ? "One more lot"
          : !complete.length
            ? incidents[c.kind].title
            : !traced
              ? "Follow the trail"
              : held
                ? "Reach the buyers"
                : issued
                  ? "Stop further sales"
                  : "Which comes first?";
  return (
    <>
      <span className="eyebrow">
        {edited ? "Updated notice" : "Incident report"} · {clock(edited ? amendmentTime : ALERT)}
      </span>
      <h2>{heading}</h2>
      {!complete.length && !active && (
        <div className="ticket">
          <b>
            Sunfield · {c.product} · {code(c)}
          </b>
        </div>
      )}
      {pending && (
        <div className="notice">
          New lot <b>{batch(c, c.batches)}</b>.{" "}
          {held && issued ? "Include it in the hold and notice." : "Finish the original response first."}
        </div>
      )}
      {message && (
        <p className="finding" role="status" key={last}>
          <Check />
          {message}
        </p>
      )}
      {traced && (!Number.isFinite(amendmentTime) || edited) && (
        <div className="progress">
          <div className="row">
            <b>{(f.held + f.found).toLocaleString("en-GB")} located</b>
            <span>of {run.affected.toLocaleString("en-GB")}</span>
          </div>
          <progress value={f.held + f.found} max={run.affected} />
        </div>
      )}
      {active ? (
        <button className="primary" onClick={() => skip(finish(c, active))}>
          Skip {finish(c, active) - t}m <ArrowRight />
        </button>
      ) : review || future ? (
        <button className="primary" onClick={change}>
          Change the timeline <ArrowRight />
        </button>
      ) : (
        <>
          <div className="decisions">{available.map(choice)}</div>
          {alternatives.length > 0 && !responded && !awaiting && (
            <details>
              <summary>Other options</summary>
              <div className="decisions">{alternatives.map(choice)}</div>
            </details>
          )}
        </>
      )}
      {Number.isFinite(amendmentTime) && !edited && (
        <button className={awaiting ? "primary call" : "text"} onClick={() => skip(amendmentTime)}>
          Wait for the next bulletin <ArrowRight />
        </button>
      )}
      <button
        className={
          responded || (!active && !available.length && !awaiting && !future && !review) ? "primary call" : "text"
        }
        onClick={() => skip(END)}
      >
        See the outcome at 16:00 <ArrowRight />
      </button>
      <Goals {...{ plan, run, t }} />
      <details>
        <summary>{complete.length ? "Decision log · " + complete.length : "Read the report"}</summary>
        <p>{incidents[c.kind].brief}</p>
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
    </>
  );
}

export function Results({
  next,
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
  next: () => void;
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
  const points = score(f, run.affected);
  const difference = old ? points - score(old, run.affected) : 0;
  return (
    <>
      <span className="eyebrow">End of shift · 16:00</span>
      <h2>{Math.round((located / run.affected) * 1000) / 10}% located</h2>
      <Goals plan={plan} run={run} t={END} />
      <div className="row result">
        <b>Response score · {points} / 100</b>
        {old && (
          <strong>
            {difference > 0 ? "+" : ""}
            {difference} pts
          </strong>
        )}
      </div>
      <div className="pair rematch">
        <button onClick={() => rewind(ALERT)}>Change the first decision</button>
        <button className="primary call" onClick={next}>
          Next incident <ArrowRight />
        </button>
      </div>
      <p>
        Of {run.affected.toLocaleString("en-GB")} affected packs, {f.held} were held and {f.found} matched at home.{" "}
        {missing} remain unaccounted for.
      </p>
      <p className="hint">{f.extra} unrelated packs held. Each 1,000 unrelated holds costs 3 points.</p>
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
              : !plan.moves.some((m) => m.action === "hold")
                ? "Try a targeted hold before more packs reach homes."
                : !plan.moves.some((m) => m.action === "notice")
                  ? "Issue a notice so earlier buyers can check their packs."
                  : points >= 90
                    ? "Nicely traced. Try another incident, or rewind to see how much timing mattered."
                    : "Can you beat your score by changing when you stop deliveries?"}
      </p>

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
