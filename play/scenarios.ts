import { studies } from "../src/lib/explore/studies";
import { daily, decode, encode, type Kind, type Plan } from "./model";

export const archive = studies;
const exercises: Record<string, [Kind, string]> = {
  cucumbers: ["ingredient", "Salad bowls"],
  mustard: ["ingredient", "Spice mixes"],
  waffles: ["extension", "Pancakes"],
  camembert: ["site", "Cheese"],
  "ice-cream": ["site", "Ice cream"],
  coconut: ["ingredient", "Fruit bars"],
  "plant-drinks": ["site", "Plant drinks"],
  salad: ["ingredient", "Salad bowls"],
  "smoked-salmon": ["extension", "Smoked salmon"],
  "spice-mixes": ["label", "Spice mixes"],
  camping: ["label", "Meal kits"],
  matcha: ["label", "Matcha biscuits"],
};
export function historic(id: string): Plan {
  const study = archive.find((s) => s.id === id);
  if (!study) throw Error("Unknown case");
  const [kind, product] = exercises[id];
  return {
    mode: "archive",
    study: id,
    config: {
      seed: Number(study.events[0].date.replaceAll("-", "")),
      product,
      kind,
      brands: 3,
      batches: 3,
      records: false,
      pace: 2,
    },
    moves: [],
  };
}
export function parseReplay(input: string) {
  const plan = decode(input);
  if (plan?.mode === "archive") {
    if (!archive.some((s) => s.id === plan.study) || encode({ ...plan, moves: [] }) !== encode(historic(plan.study!)))
      return null;
  }
  return plan;
}
export function launch(url: URL) {
  const replay = url.hash.startsWith("#replay=") ? parseReplay(url.hash.slice(8)) : null;
  const study = archive.find((s) => s.id === url.searchParams.get("case"));
  return {
    plan: replay ?? (study ? historic(study.id) : daily()),
    replaying: !!replay,
    archive: study && !replay ? study.id : null,
    invalid: !!url.hash && !replay,
  };
}
export function shareUrl(plan: Plan) {
  const url = new URL(location.href);
  url.search = "";
  url.hash = "replay=" + encode(plan);
  return url.href;
}
export function site(path: string) {
  return new URL(path, document.querySelector<HTMLMetaElement>('meta[name="home"]')?.content || location.origin).href;
}
