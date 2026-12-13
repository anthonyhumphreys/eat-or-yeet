import { describe, expect, it } from "vitest";
import {
  ALERT,
  nextIncident,
  END,
  amendment,
  daily,
  decide,
  decode,
  duration,
  encode,
  finish,
  fork,
  type Plan,
  type Action,
} from "../play/model";
import { PACKS, sample, simulate, score, trip, packPosition } from "../play/engine";
import { archive, historic, launch, parseReplay } from "../play/scenarios";
import { sites, vanPosition } from "../play/view";

const base: Plan = {
  mode: "sandbox",
  config: { seed: 42, kind: "ingredient", batches: 2, brands: 3, records: true, pace: 3, product: "Fruit bars" },
  moves: [],
};
function choose(plan: Plan, ...actions: Action[]) {
  for (const action of actions) {
    const previous = plan.moves.at(-1);
    const time = previous ? finish(plan.config, previous) : ALERT;
    plan = decide(plan, action === "amend" ? Math.max(amendment(plan.config), time) : time, action);
  }
  return plan;
}

describe("The Butterfly Effect", () => {
  it("each next shift changes the problem and can be replayed independently", () => {
    const prior = choose(base, "line", "dispatch");
    const next = nextIncident(prior.config);
    expect(next.mode).toBe("sandbox");
    expect(next.config.kind).not.toBe(prior.config.kind);
    expect(next.config.product).not.toBe(prior.config.product);
    expect(next.moves).toEqual([]);
    expect(parseReplay(encode(next))).toEqual(next);
  });
  it("changes the daily seed at UTC midnight and mixes incident types", () => {
    const day = daily(new Date("2026-08-31T23:59:59Z"));
    expect(day.config.seed).toBe(20260831);
    expect(daily(new Date("2026-09-01T00:00Z")).config.seed).toBe(20260901);
    expect(
      new Set(Array.from({ length: 30 }, (_, i) => daily(new Date(Date.UTC(2026, 8, 1 + i))).config.kind)).size,
    ).toBe(4);
    expect(parseReplay(encode(day))).toEqual(day);
  });
  it("keeps a stable world with shared suppliers, distinct labels and 10,000 packs", () => {
    const packs = Array.from({ length: PACKS }, (_, i) => sample(base.config, i));
    const distinct = (key: keyof (typeof packs)[number], n = PACKS) =>
      new Set(packs.slice(0, n).map((p) => p[key])).size;
    expect([distinct("grower"), distinct("site"), distinct("shop"), distinct("home")]).toEqual([50, 20, 100, 1000]);
    expect([distinct("grower", 1000), distinct("site", 1000), distinct("label", 1000)]).toEqual([1, 2, 3]);
    expect(sample(base.config, 339)).toEqual(packs[339]);
    for (let route = 0; route < 3; route++) {
      for (let wave = 0; wave < 9; wave++) {
        const { left, arrived } = trip(route, wave);
        expect(vanPosition(route, left)).toMatchObject({ wave, z: 3 });
        expect(vanPosition(route, arrived)).toMatchObject({ wave, x: sites[route + 3][0], z: sites[route + 3][1] + 3 });
      }
    }
  });
  it("rejects invalid, forged or out-of-order choices before simulating a shared link", () => {
    const value = encode(base);
    for (const suffix of [
      ".740.750",
      ".740.740",
      ".741",
      ".747",
      ".730",
      ".4800",
      ".0740",
      ".",
      "..",
      "123".repeat(70),
      ".740.901.800",
    ])
      expect(decode(value + suffix)).toBeNull();
    expect(decode(value.replace("sandbox", "daily"))).toBeNull();
    expect(decode(value.replace(".42.", ".0."))).toBeNull();
    expect(() => decide(base, ALERT, "amend")).toThrow();
    expect(() => decide(base, ALERT + 0.4, "brand")).toThrow();
    expect(launch(new URL("https://example.com/play#replay=invalid")).invalid).toBe(true);
  });
  it("only accepts genuine archive configurations and known cases", () => {
    expect(archive).toHaveLength(12);
    for (const { id } of archive) {
      const plan = historic(id);
      expect(parseReplay(encode(plan))).toEqual(plan);
      expect(parseReplay(encode({ ...plan, config: { ...plan.config, seed: 1 } }))).toBeNull();
      expect(launch(new URL("https://example.com/play?case=" + id)).plan).toEqual(plan);
    }
    expect(parseReplay(encode({ ...historic("waffles"), study: "invented" }))).toBeNull();
  });
  it("a branch preserves the past, drops unfinished work and changes actual outcomes", () => {
    const delayed = choose(base, "brand", "line", "dispatch", "hold", "notice");
    const clear = fork(delayed, ALERT + 1);
    expect(clear.moves).toEqual([]);
    expect(fork(delayed, ALERT + 6).moves).toHaveLength(1);
    const precise = choose(clear, "line", "dispatch", "hold", "notice");
    const original = simulate(delayed),
      run = simulate(precise);
    expect(run.frames.slice(0, ALERT + 6)).toEqual(original.frames.slice(0, ALERT + 6));
    expect(original.frames[END].extra).toBeGreaterThan(0);
    expect(run.frames[END].extra).toBe(0);
    expect(score(run.frames[END], run.affected)).toBeGreaterThan(score(original.frames[END], original.affected));
    expect(simulate(parseReplay(encode(precise))!)).toEqual(run);
    expect(run.examples.some((p) => packPosition(p, END) === "On hold")).toBe(true);
  });
  it("keeps sales, in-transit stock, shop inventory, matches and holds disjoint", () => {
    const run = simulate(choose(base, "line", "depot", "dispatch", "notice", "hold"));
    expect(run.affected).toBe(1000);
    for (const f of run.frames) {
      expect(Math.min(f.held, f.homes, f.found, f.shops, f.moving - f.shops, ...f.zones)).toBeGreaterThanOrEqual(0);
      expect(f.found + f.zones.reduce((a, b) => a + b, 0)).toBe(f.homes);
      expect(f.held + f.homes + f.moving).toBeLessThanOrEqual(run.affected);
    }
    expect(run.frames[END].homes + run.frames[END].held).toBe(run.affected);
    expect(run.frames[END].found).toBeGreaterThan(0);
    expect(duration({ ...base.config, records: false }, "dispatch")).toBeGreaterThan(duration(base.config, "dispatch"));
  });
  it("the second bulletin expands the original hold and household notice only after the amendment", () => {
    const plan = choose(historic("waffles"), "line", "dispatch", "notice", "hold");
    const extended = choose(plan, "amend");
    const before = simulate(plan),
      after = simulate(extended);
    const at = finish(plan.config, extended.moves.at(-1)!);
    expect(after.affected).toBe(2000);
    expect(before.frames.slice(0, at)).toEqual(after.frames.slice(0, at));
    expect(after.frames[END].held).toBeGreaterThan(before.frames[END].held);
    expect(after.frames[END].found).toBeGreaterThan(before.frames[END].found);
  });
});
