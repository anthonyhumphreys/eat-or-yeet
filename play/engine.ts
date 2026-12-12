import { amendment, batch, END, finish, ingredient, plant, random, type Config, type Plan } from "./model";

export const PACKS = 10000,
  PER_LOT = 500;
export const LAST_RUN = 20;
export type Pack = {
  serial: number;
  lot: number;
  label: number;
  site: number;
  grower: number;
  shop: number;
  home: number;
  left: number;
  arrived: number;
  sold: number;
  held: number;
  found: number;
};
// Each delivery serves a single district. The vans follow the same schedule
// as the dispatch ledger, including while the clock runs backwards.
export function trip(district: number, wave: number) {
  const left = 25 + district * 9 + wave * 40;
  return { left, arrived: left + 32 + district * 3 };
}
export function sample(c: Config, serial: number): Pack {
  const roll = random((c.seed ^ Math.imul(serial + 1, 2654435761)) >>> 0);
  const lot = Math.floor(serial / PER_LOT);
  const inRun = lot < c.batches + Number(c.kind === "extension");
  const site = inRun ? plant(c) + Number(c.kind === "ingredient" && serial % 2 === 1) : 1 + roll(20);
  const grower = inRun && c.kind === "ingredient" ? Number(ingredient(c).slice(1)) : 1 + roll(50);
  const label = serial % c.brands;
  const shop = roll(100);
  const { left, arrived } = trip(shop % 3, roll(9));
  const sold = Math.max(85, arrived + 5) + roll([0, 324, 187, 104][c.pace]);
  return {
    serial,
    lot,
    label,
    site,
    grower,
    shop,
    home: roll(1000),
    left,
    arrived,
    sold,
    held: Infinity,
    found: Infinity,
  };
}
export type Frame = {
  held: number;
  extra: number;
  homes: number;
  found: number;
  moving: number;
  shops: number;
  // Twelve representative neighbourhoods track the number of outstanding packs.
  zones: number[];
};
export type Run = { frames: Frame[]; affected: number; examples: Pack[]; routes: number[] };
export type Request = { id: number; plan: Plan };
export type Reply = { id: number; run: Run };

export function simulate(plan: Plan): Run {
  const c = plan.config;
  const times = Object.fromEntries(plan.moves.map((m) => [m.action, finish(c, m)]));
  const extend = Number(Number.isFinite(amendment(c)));
  const affected = (c.batches + extend) * PER_LOT;
  const frames = Array.from(
    { length: END + 1 },
    (): Frame => ({ held: 0, extra: 0, homes: 0, found: 0, moving: 0, shops: 0, zones: Array(12).fill(0) }),
  );
  const examples: Pack[] = [];
  const routes = [0, 0, 0];
  // Add deltas at handoffs. Prefix sums below give O(1) random access
  // without advancing ten thousand objects on every animation frame.
  for (let serial = 0; serial < PACKS; serial++) {
    const p = sample(c, serial);
    // Sales beyond the shift stay in shop inventory.
    const relevant = serial < affected;
    const scope = p.lot < c.batches;
    const hold = scope ? times.hold : times.amend;
    const notice = scope ? times.notice : times.amend;
    const brand = p.label === 0 ? times.brand : undefined;
    const halt = Math.min(
      brand ?? Infinity,
      relevant ? (hold ?? Infinity) : Infinity,
      scope && times.depot <= p.left ? times.depot : Infinity,
    );
    if (halt <= p.sold && halt <= END) {
      p.held = halt;
      if (relevant) frames[halt].held++;
      else frames[halt].extra++;
    }
    if (relevant) {
      routes[p.shop % 3]++;
      if (p.left < p.held) frames[p.left].moving++;
      if (p.arrived < p.held) frames[p.arrived].shops++;
      if (p.held <= END) {
        if (p.held > p.left) frames[p.held].moving--;
        if (p.held > p.arrived) frames[p.held].shops--;
      }
      if (p.sold < p.held && p.sold <= END) {
        const f = frames[p.sold];
        f.homes++;
        f.shops--;
        f.moving--;
        f.zones[p.home % 12]++;
        // Fictional response behaviour is seeded independently of player choices.
        const reach = random(Math.imul(serial + 7, 3313) ^ c.seed);
        if (notice !== undefined && reach(100) < (c.records ? 82 : 56)) {
          p.found = Math.max(p.sold, notice) + 10 + reach(100);
          if (p.found <= END) {
            frames[p.found].found++;
            frames[p.found].zones[p.home % 12]--;
          }
        }
      }
    }
    if (serial % PER_LOT < 6) examples.push(p);
  }
  for (let i = 1; i <= END; i++) {
    const f = frames[i],
      prev = frames[i - 1];
    for (const key of ["held", "extra", "homes", "found", "moving", "shops"] as const) f[key] += prev[key];
    f.zones.forEach((_, j) => (f.zones[j] += prev.zones[j]));
  }
  return { frames, affected, examples, routes };
}
export function packPosition(p: Pack, t: number) {
  if (p.found <= t) return "Matched at home";
  if (p.held <= t) return "On hold";
  if (p.sold <= t) return "Household " + (p.home + 1);
  if (p.arrived <= t) return "Shop " + (p.shop + 1);
  if (p.left <= t) return "In transit";
  return "Depot";
}
export function scopeText(c: Config, t: number) {
  const extra = t >= amendment(c) ? 1 : 0;
  return Array.from({ length: c.batches + extra }, (_, i) => batch(c, i)).join(" · ");
}
export function score(frame: Frame, total: number) {
  return Math.max(0, Math.round((100 * (frame.held + frame.found)) / total - (30 * frame.extra) / PACKS));
}
