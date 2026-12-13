// The unit of time is a simulated minute after 08:00 UTC. Keep v1 integer
// arithmetic and action order stable. Shared links contain choices, never scores.
export const ALERT = 74,
  END = 480;
export const kinds = ["label", "ingredient", "site", "extension"] as const;
export type Kind = (typeof kinds)[number];
export const incidents = {
  label: {
    title: "The wrong wrapper",
    brief: "A packaging error has been reported. Compare the lot printed on the wrapper with the line log.",
    clue: "One packing run used the wrong wrapper. Trace every label from that run.",
  },
  ingredient: {
    title: "A shared ingredient",
    brief: "The supplier flagged a delivery. The same ingredient may have gone into more than one product.",
    clue: "The delivery went to two plants. Trace the ingredient reference across both sites.",
  },
  site: {
    title: "The plant mark",
    brief: "A site has reported a labelling fault on one shift. Look for the plant mark and the production window.",
    clue: "Only one shift at this site is in scope. Other shifts use the same plant code.",
  },
  extension: {
    title: "The second notice",
    brief: "A notice names one production run. New information may change the scope while the town is trading.",
    clue: "The first run is confirmed. Keep checking the dispatch records for an amendment.",
  },
};
export const labels = ["Sunfield", "Moor Lane", "Finch & Co"];
export const districts = ["Harbour", "Orchard", "Hilltop"];
export const locations = ["Growers", "Factory", "Depot", ...districts, "Households", "Delivery van"];
export const order = ["line", "dispatch", "brand", "depot", "hold", "notice", "amend"] as const;
export type Action = (typeof order)[number];
export type Config = {
  seed: number;
  kind: Kind;
  brands: number;
  batches: number;
  records: boolean;
  pace: number;
  product: string;
};
export type Move = { at: number; action: Action };
export type Plan = { config: Config; moves: Move[]; mode: "daily" | "archive" | "sandbox"; study?: string };
export const products = [
  "Oat biscuits",
  "Fruit bars",
  "Granola",
  "Pancakes",
  "Salad bowls",
  "Ice cream",
  "Cheese",
  "Plant drinks",
  "Spice mixes",
  "Smoked salmon",
  "Matcha biscuits",
  "Meal kits",
];
export function clock(t: number) {
  return String(8 + Math.floor(t / 60)).padStart(2, "0") + ":" + String(Math.floor(t % 60)).padStart(2, "0");
}
export function random(seed: number) {
  let n = seed;
  return (max: number) => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return Math.floor((n / 4294967296) * max);
  };
}
export function daily(date = new Date()): Plan {
  const seed = Number(date.toISOString().slice(0, 10).replaceAll("-", ""));
  // Mix neighbouring dates before selecting the incident. The first few
  // outputs of a linear generator would group similar shifts together.
  const n = Math.imul(seed, 2654435761);
  const pick = random(Math.imul(n ^ (n >>> 16), 2246822507));
  return {
    mode: "daily",
    config: {
      seed,
      kind: kinds[pick(4)],
      brands: 2 + pick(2),
      batches: 2 + pick(4),
      records: !!pick(2),
      pace: 1 + pick(3),
      product: products[pick(6)],
    },
    moves: [],
  };
}
export function nextIncident(c: Config): Plan {
  const seed = 1 + (c.seed % 99999999);
  const pick = random(Math.imul(seed, 2654435761));
  return {
    mode: "sandbox",
    moves: [],
    config: {
      seed,
      kind: kinds[(kinds.indexOf(c.kind) + 1) % kinds.length],
      product: products[(products.indexOf(c.product) + 1 + pick(products.length - 1)) % products.length],
      brands: 2 + pick(2),
      batches: 2 + pick(4),
      records: !c.records,
      pace: 1 + pick(3),
    },
  };
}
export function amendment(c: Config) {
  return c.kind === "extension" ? 160 + (c.seed % 38) : Infinity;
}
export const code = (c: Config) => "B" + (11 + (c.seed % 78));
export const batch = (c: Config, run: number) => "B" + (11 + (c.seed % 78) + run);
export const plant = (c: Config) => 1 + (c.seed % 19);
export const ingredient = (c: Config) => "G" + (1 + (c.seed % 49));
export const decisions = {
  line: ["Inspect the line log", "Find out which packs share the fault.", 15, 1],
  dispatch: ["Trace deliveries", "Reveal every label and lot in the run.", 25, 2],
  brand: ["Hold Sunfield stock", "Fast, but holds every lot under one brand.", 6, 3],
  depot: ["Stop outbound loads", "Catch packs before the next van leaves.", 9, 2],
  hold: ["Hold traced packs", "Match the lot to stop sales and deliveries.", 17, 3],
  notice: ["Issue a notice", "Help buyers check packs already at home.", 14, 6],
  amend: ["Expand the response", "Include the extra lot in both actions.", 14, 2],
} as const;
export function duration(c: Config, a: Action) {
  return decisions[a][2] + (!c.records && (a === "dispatch" || a === "line") ? 17 : 0);
}
export const finish = (c: Config, m: Move) => m.at + duration(c, m.action);
export function completed(plan: Plan, t: number) {
  return plan.moves.filter((m) => finish(plan.config, m) <= t).map((m) => m.action);
}
export function reason(plan: Plan, at: number, a: Action): string {
  const done = completed(plan, at);
  if (at < ALERT) return "First report at " + clock(ALERT);
  if (at + duration(plan.config, a) > END) return "Too late today";
  if (plan.moves.some((m) => m.at <= at && finish(plan.config, m) > at)) return "Work in progress";
  if (done.includes(a)) return "Complete";
  if (a === "amend" && at < amendment(plan.config)) return "No amendment";
  if (a === "dispatch" && !done.includes("line")) return "Inspect the line first";
  if ((a === "hold" || a === "notice" || a === "amend") && !done.includes("dispatch")) return "Trace deliveries first";
  if (a === "depot" && !done.includes("line")) return "Inspect the line first";
  if (a === "amend" && (!done.includes("notice") || !done.includes("hold"))) return "Complete the hold and notice";
  return "";
}
export function decide(plan: Plan, at: number, action: Action): Plan {
  if (!Number.isInteger(at) || reason(plan, at, action)) throw Error("Unavailable decision");
  return { ...plan, moves: [...plan.moves.filter((m) => m.at < at), { at, action }] };
}
export function fork(plan: Plan, t: number): Plan {
  return { ...plan, moves: plan.moves.filter((m) => finish(plan.config, m) <= t) };
}
export function encode(plan: Plan) {
  const c = plan.config;
  return [
    "v1",
    plan.mode,
    plan.study ?? "-",
    c.seed,
    kinds.indexOf(c.kind),
    c.brands,
    c.batches,
    +c.records,
    c.pace,
    products.indexOf(c.product),
    ...plan.moves.map((m) => m.at * 10 + order.indexOf(m.action)),
  ].join(".");
}
export function decode(value: string): Plan | null {
  if (value.length > 150 || !/^[a-z0-9.-]+$/.test(value)) return null;
  const [v, mode, study, ...args] = value.split(".");
  if (
    v !== "v1" ||
    !["daily", "archive", "sandbox"].includes(mode) ||
    !study ||
    args.length < 7 ||
    args.length > 14 ||
    args.some((a) => !/^\d+$/.test(a))
  )
    return null;
  const [seed, k, brands, batches, r, pace, p, ...moves] = args.map(Number);
  if (
    !Number.isSafeInteger(seed) ||
    seed < 1 ||
    seed > 99999999 ||
    !kinds[k] ||
    !products[p] ||
    brands < 1 ||
    brands > 3 ||
    batches < 1 ||
    batches > 6 ||
    r > 1 ||
    pace < 1 ||
    pace > 3
  )
    return null;
  let plan: Plan = {
    mode: mode as Plan["mode"],
    study: study === "-" ? undefined : study,
    config: { seed, kind: kinds[k], brands, batches, records: !!r, pace, product: products[p] },
    moves: [],
  };
  if (mode === "daily") {
    const d = new Date(Date.UTC(Math.floor(seed / 10000), (Math.floor(seed / 100) % 100) - 1, seed % 100));
    if (!Number.isFinite(+d) || encode(daily(d)) !== encode(plan)) return null;
  }
  if ((mode === "archive") !== !!plan.study) return null;
  for (const value of moves) {
    const action = order[value % 10],
      at = Math.floor(value / 10);
    if (!action || at < (plan.moves.at(-1)?.at ?? 0) || reason(plan, at, action)) return null;
    plan = decide(plan, at, action);
  }
  return encode(plan) === value ? plan : null;
}
export function report(plan: Plan, a: Action) {
  const c = plan.config;
  switch (a) {
    case "line":
      return incidents[c.kind].clue;
    case "dispatch":
      return (
        labels.slice(0, c.brands).join(" · ") +
        " — " +
        c.batches +
        " lots across 100 shops. " +
        (c.records ? "Dispatch scans link every route." : "Paper records added 17 minutes to the trace.")
      );
    case "brand":
      return c.brands === 1
        ? "Sunfield pulled its entire line, including unrelated lots."
        : "Sunfield pulled its entire line. Other labels keep trading.";
    case "depot":
      return "Loads still at the depot are on hold. Vans already on the road continue.";
    case "hold":
      return "Shops and drivers are holding traced packs. Earlier purchases still need attention.";
    case "notice":
      return "Households can now match their packs. Some will never see the message.";
    case "amend":
      return "Shops, drivers and households have the updated lot list.";
  }
}
