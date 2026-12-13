import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowLeft,
  BookOpen,
  CalendarDays,
  CircleHelp,
  Copy,
  History,
  Pause,
  Play,
  Rewind,
  Share2,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { Town } from "./Map";
import { Archive, Sandbox } from "./modes";
import { Inspector, Mission, Results } from "./panels";
import {
  ALERT,
  END,
  amendment,
  clock,
  daily,
  decide,
  finish,
  fork,
  nextIncident,
  type Plan,
  type Action,
} from "./model";
import { simulate, type Reply, type Run } from "./engine";
import { launch, shareUrl, site } from "./scenarios";
import { load, save } from "./save";
import "./game.css";

const initial = launch(new URL(location.href));
const motion = matchMedia("(prefers-reduced-motion: reduce)");
type Dialog = "Daily" | "Archives" | "Sandbox" | "How to play" | "Share replay";
function Modal({ title, close, children }: { title: Dialog; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={close}>
      <button className="close" aria-label="Close dialog" onClick={close}>
        <X />
      </button>
      {children}
    </dialog>
  );
}
function Share({ plan }: { plan: Plan }) {
  const [state, set] = useState("Copy link");
  const url = shareUrl(plan);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      set("Copied");
    } catch {
      set("Select the link and copy it manually");
    }
  }
  return (
    <>
      <span className="eyebrow">Your world · {plan.config.seed}</span>
      <h2>Share replay</h2>
      <p>
        Send your {plan.moves.length} decisions to a friend. They can watch the shift from 08:00 and take over at any
        point.
      </p>
      <label>
        Replay link
        <input readOnly onFocus={(e) => e.currentTarget.select()} value={url} />
      </label>
      <button className="primary" onClick={copy}>
        <Copy />
        {state}
      </button>
      <p className="hint">
        The link contains the scenario and your decisions. The score is calculated on the receiving device.
      </p>
    </>
  );
}

function useRun(plan: Plan) {
  const [result, set] = useState<{ plan: Plan; run: Run }>();
  const worker = useRef<Worker | null>(null);
  const request = useRef(0);
  useEffect(() => {
    try {
      worker.current = new Worker(new URL("./sim.worker.js", import.meta.url), { type: "module" });
    } catch {
      worker.current = null;
    }
    return () => worker.current?.terminate();
  }, []);
  useEffect(() => {
    const id = ++request.current;
    let timer: number | undefined;
    function fallback() {
      worker.current?.terminate();
      worker.current = null;
      timer = window.setTimeout(() => set({ plan, run: simulate(plan) }), 0);
    }
    if (!worker.current) fallback();
    else {
      worker.current.onmessage = (e: MessageEvent<Reply>) => {
        if (e.data.id === id) set({ plan, run: e.data.run });
      };
      worker.current.onerror = (e) => {
        e.preventDefault();
        fallback();
      };
      worker.current.postMessage({ id, plan });
    }
    return () => window.clearTimeout(timer);
  }, [plan]);
  return result?.plan === plan ? result.run : undefined;
}

function App() {
  const [plan, setPlan] = useState(initial.plan);
  const [ghost, setGhost] = useState<Run>();
  const run = useRun(plan);
  const [time, displayTime] = useState(0);
  const instant = useRef(0);
  function setTime(minute: number) {
    instant.current = minute;
    displayTime(minute);
  }
  const [focus, inspect] = useState(-1);
  const [route, setRoute] = useState(0);
  const [review, replay] = useState(initial.replaying);
  const [reduced, setReduced] = useState(motion.matches);
  const [playing, play] = useState(!motion.matches && !initial.archive && !document.hidden);
  const [speed, setSpeed] = useState(1);
  const [modal, open] = useState<Dialog | null>(initial.archive ? "Archives" : null);
  const [selected, choose] = useState(initial.archive);
  const [saved, resume] = useState<Awaited<ReturnType<typeof load>>>(null);
  const [saving, enableSave] = useState(false);
  const [storageError, fail] = useState(false);
  const [invalid, warn] = useState(initial.invalid);
  const [rewinding, reverse] = useState<number | null>(null);
  const t = Math.floor(time);
  const f = run?.frames[t],
    old = ghost?.frames[t];
  const active = plan.moves.find((m) => m.at <= t && t < finish(plan.config, m));
  const stopAt = review
    ? END
    : Math.min(
        END,
        ...[ALERT, amendment(plan.config), ...plan.moves.map((m) => finish(plan.config, m))].filter((v) => v > t),
      );
  const pause = () => play(false);
  const skip = (n: number) => {
    pause();
    reverse(null);
    setTime(n);
  };
  const show = (d: Dialog) => {
    pause();
    open(d);
  };
  const clearLink = () => {
    history.replaceState(null, "", location.pathname);
    warn(false);
    choose(null);
  };
  useEffect(() => {
    const hide = () => {
      if (document.hidden) play(false);
    };
    const changed = () => {
      setReduced(motion.matches);
      play(false);
    };
    const linked = () => {
      const next = launch(new URL(location.href));
      warn(next.invalid);
      if (!next.replaying) return;
      setPlan(next.plan);
      setTime(0);
      inspect(-1);
      setRoute(0);
      open(null);
      choose(null);
      enableSave(false);
      replay(true);
      setGhost(undefined);
      reverse(null);
      play(!motion.matches && !document.hidden);
    };
    window.addEventListener("hashchange", linked);
    document.addEventListener("visibilitychange", hide);
    motion.addEventListener("change", changed);
    load()
      .then(resume)
      .catch(() => fail(true));
    return () => {
      window.removeEventListener("hashchange", linked);
      document.removeEventListener("visibilitychange", hide);
      motion.removeEventListener("change", changed);
    };
  }, []);
  useLayoutEffect(() => {
    if (!saving || review || playing || rewinding !== null || storageError) return;
    save(plan, t)
      .then(() => resume({ plan, time: t }))
      .catch(() => fail(true));
  }, [plan, t, saving, playing, review, rewinding, storageError]);
  useEffect(() => {
    if (!run || (!playing && rewinding === null) || modal) return;
    let last = performance.now(),
      frame = 0;
    const rate = review ? 20 : active ? Math.max(12, (finish(plan.config, active) - active.at) / 1.1) : 6;
    function tick(now: number) {
      const delta = Math.min(120, now - last) / 1000;
      last = now;
      if (rewinding !== null) {
        setTime(Math.max(rewinding, instant.current - delta * 500));
        if (instant.current === rewinding) {
          reverse(null);
          return;
        }
      } else {
        setTime(Math.min(stopAt, instant.current + delta * speed * rate));
        if (instant.current === stopAt) {
          play(false);
          return;
        }
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [run, playing, speed, stopAt, review, active, modal, rewinding, plan.config]);

  function start(p: Plan, minute = 0) {
    clearLink();
    window.scrollTo(0, 0);
    open(null);
    setPlan(p);
    setGhost(undefined);
    replay(false);
    inspect(-1);
    setRoute(0);
    skip(minute);
    play(!reduced && minute === 0);
    enableSave(minute !== 0);
  }
  function act(action: Action) {
    const next = decide(plan, t, action);
    setPlan(next);
    enableSave(true);
    setTime(reduced ? finish(next.config, next.moves.at(-1)!) : t);
    play(!reduced);
  }
  function change(n: number) {
    if (!run) return;
    clearLink();
    pause();
    replay(false);
    inspect(-1);
    setGhost(run);
    setPlan(fork(plan, n));
    enableSave(true);
    if (reduced || n >= time) setTime(n);
    else reverse(n);
  }
  const again = () => {
    inspect(-1);
    skip(0);
    replay(true);
    play(true);
  };
  const dailyPlan = modal === "Daily" ? daily() : plan;
  const mode = plan.mode === "daily" ? "Daily incident" : plan.mode === "archive" ? "Archive exercise" : "Sandbox";
  const busy = !run || rewinding !== null;
  return (
    <>
      <header>
        <a className="origin" href={site("/explore")}>
          <ArrowLeft /> Eat or Yeet <span>/ Explore</span>
        </a>
        <nav aria-label="Game modes">
          <button aria-pressed={plan.mode === "daily"} onClick={() => show("Daily")}>
            <CalendarDays />
            Daily
          </button>
          <button aria-pressed={plan.mode === "archive"} onClick={() => show("Archives")}>
            <BookOpen />
            Archives
          </button>
          <button aria-pressed={plan.mode === "sandbox"} onClick={() => show("Sandbox")}>
            <SlidersHorizontal />
            Sandbox
          </button>
        </nav>
        <div className="tools">
          <button aria-label="How to play" title="How to play" onClick={() => show("How to play")}>
            <CircleHelp />
          </button>
          <button aria-label="Share replay" onClick={() => show("Share replay")}>
            <Share2 />
            <span>Share</span>
          </button>
        </div>
      </header>
      <main>
        <div className="heading">
          <svg viewBox="0 0 56 50" className="butterfly" aria-hidden>
            <path fill="#ef5b32" d="M26 28Q-3 29 2 3Q21 4 26 28M30 28Q59 29 54 3Q35 4 30 28" />
            <path fill="#ffb327" d="M26 29Q22 52 8 42Q6 30 26 29M30 29Q34 52 48 42Q50 30 30 29" />
            <path
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              d="M28 36V20L23 12M28 20L33 12"
            />
          </svg>
          <h1>The Butterfly Effect</h1>
          <span className="edition">
            {mode} · {plan.config.seed}
          </span>
        </div>
        {invalid && (
          <p role="alert" className="notice">
            This replay link is invalid. A fresh scenario has loaded.
          </p>
        )}
        {saved && !saving && !review && (
          <button className="resume" onClick={() => start(saved.plan, saved.time)}>
            <History />
            Resume {saved.plan.config.product} · {clock(saved.time)}
          </button>
        )}
        <div className={"layout" + (t < ALERT ? " morning" : "")}>
          <div className="board">
            <div className="window">
              <Town
                time={time}
                focus={focus}
                route={route}
                changed={f?.zones.map((n, i) => !!old && n !== old.zones[i]) ?? []}
                reduced={reduced}
                paused={!playing || !!modal}
                select={(i) => {
                  inspect(i);
                  if (i >= 0) pause();
                }}
                alert={t >= ALERT && !plan.moves.some((m) => m.action === "line" && finish(plan.config, m) <= t)}
                zones={f?.zones}
              />
              {focus < 0 && (
                <div className="clock">
                  <strong>{clock(t)}</strong>
                  <span>
                    {rewinding !== null
                      ? "Rewinding"
                      : review
                        ? "Replay"
                        : t === END
                          ? "Shift over"
                          : playing
                            ? "Live"
                            : "Paused"}
                  </span>
                </div>
              )}
            </div>
            <div className="controls">
              <button
                className="toggle"
                aria-label={t === END ? "Watch from start" : playing ? "Pause" : "Play"}
                onClick={() => {
                  if (t === END) again();
                  else {
                    reverse(null);
                    play(!playing);
                  }
                }}
              >
                {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
              </button>
              <button
                className="speed"
                aria-label="Playback speed"
                onClick={() => setSpeed(speed === 4 ? 1 : speed * 2)}
              >
                {speed}×
              </button>
              <div className="scrub">
                <div className="track">
                  {[ALERT, ...plan.moves.map((m) => finish(plan.config, m)), amendment(plan.config)]
                    .filter(Number.isFinite)
                    .map((n, i) => (
                      <i key={i} style={{ left: (n / END) * 100 + "%" }} />
                    ))}
                  <input
                    type="range"
                    aria-label="Time of day"
                    aria-valuetext={clock(t)}
                    min={0}
                    max={END}
                    value={t}
                    onChange={(e) => skip(+e.target.value)}
                  />
                </div>
                <div className="row">
                  <span>08:00</span>
                  <span>16:00</span>
                </div>
              </div>
              <button
                className="rewind"
                aria-label={review ? "Take over here" : "Rewind to last decision"}
                title={review ? "Take over here" : "Rewind to last decision"}
                disabled={busy || (!review && t < ALERT)}
                onClick={() => change(review ? t : (plan.moves.findLast((m) => m.at < t)?.at ?? ALERT))}
              >
                <Rewind />
                <span>{review ? "Take over" : "Rewind"}</span>
              </button>
            </div>
            <div className="metrics">
              {(["held", "homes", "found", "extra"] as const).map((key, i) => (
                <div key={key}>
                  <span>{["Intercepted", "Reached homes", "Matched at home", "Unrelated holds"][i]}</span>
                  <strong>{f ? f[key].toLocaleString("en-GB") : "–"}</strong>
                  {old && <small>Was {old[key]}</small>}
                </div>
              ))}
            </div>
            {!!f && f.homes > f.found && (
              <div className="unmatched">
                <i />
                {(f.homes - f.found).toLocaleString("en-GB")} unmatched at home across {f.zones.filter(Boolean).length}{" "}
                neighbourhoods
              </div>
            )}
            {ghost && (
              <div className="ghostnote">
                Comparing at {clock(t)} · Purple rings mark neighbourhoods with different counts of unmatched packs.{" "}
                <button onClick={() => setGhost(undefined)}>Hide comparison</button>
              </div>
            )}
          </div>
          <section
            className="panel"
            aria-label="Response"
            key={focus + "-" + (t === END ? "end" : t < ALERT ? "before" : "after")}
          >
            {busy ? (
              <h2>{run ? "Rewinding…" : "Preparing the ledger…"}</h2>
            ) : focus >= 0 ? (
              <Inspector
                key={focus}
                {...{ run, plan, t, focus, route }}
                follow={(i) => {
                  setRoute(i);
                  inspect(7);
                }}
                close={() => inspect(-1)}
              />
            ) : t === END ? (
              <Results
                next={() => start(nextIncident(plan.config))}
                {...{ plan, run, old, again, ghost }}
                rewind={change}
                share={() => show("Share replay")}
              />
            ) : (
              <Mission run={run} pause={pause} {...{ plan, t, act, skip, review }} change={() => change(t)} />
            )}
          </section>
        </div>
        <footer>
          <span>
            Fictional simulation · <a href={site("/")}>Browse published recalls</a>
          </span>
          <span>
            {storageError
              ? "Local saves unavailable"
              : saving && !review
                ? saved?.plan === plan && saved.time === t
                  ? "Saved locally · " + clock(t)
                  : playing
                    ? "Saves when paused"
                    : "Saving…"
                : "No account needed"}
          </span>
        </footer>
      </main>
      {modal && (
        <Modal
          title={modal}
          close={() => {
            choose(null);
            open(null);
          }}
        >
          {modal === "Archives" ? (
            <Archive start={start} selected={selected} />
          ) : modal === "Sandbox" ? (
            <Sandbox config={plan.config} start={start} />
          ) : modal === "Share replay" ? (
            <Share plan={plan} />
          ) : modal === "Daily" ? (
            <>
              <span className="eyebrow">Daily incident · {dailyPlan.config.seed}</span>
              <h2>{dailyPlan.config.product}</h2>
              <p>Everyone gets the same fictional incident today. A new shift begins at midnight UTC.</p>
              <button className="primary" onClick={() => start(dailyPlan)}>
                Start today’s shift
              </button>
            </>
          ) : (
            <>
              <span className="eyebrow">Field guide</span>
              <h2>How to play</h2>
              <p>
                One morning, 10,000 packs. At 09:14 a call comes in. Find the affected packs with as few unrelated holds
                as possible.
              </p>
              <h3>Explore the island</h3>
              <p>
                Tap a pin to inspect a ledger sample. In 3D, drag to pan and pinch to zoom. The 2D view uses the same
                clock and decisions.
              </p>
              <p>
                Icons group 50 growers, 20 plants, 100 shops and 1,000 households. Each van represents successive
                delivery loads.
              </p>
              <h3>Make the call</h3>
              <p>
                Every decision takes time. A hold intercepts stock. A notice helps people match packs already at home.
                The home count includes those matches.
              </p>
              <p>
                Earn a star for tracing deliveries and another for completing the hold and notice, including any
                updates. Finish with at least 90 points and no unrelated holds for the third star.
              </p>
              <h3>Try another timeline</h3>
              <p>
                Drag the clock to review your decisions. Rewind to replace one and compare both outcomes. Share a replay
                or try a historical investigation in Archives.
              </p>
              <p className="notice">
                All simulated responses and quantities are invented for play. For an actual product, consult the
                published warning.
              </p>
            </>
          )}
        </Modal>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
