import nextEnv from "@next/env";
import { internal } from "../backend/api";
import { fetchMutation } from "../backend/http-client";
import { feeds, parseCatalogue } from "../backend/lib/explore_feeds";
import { fetchOfficialJson } from "../src/lib/incidents/official-source-http";
import { day } from "../src/lib/explore/model";

nextEnv.loadEnvConfig(process.cwd(), true);
const source = process.argv[2];
if ((source !== "cfia" && source !== "rappel") || process.argv.slice(3).some((arg) => arg !== "--apply")) {
  throw new Error("Usage: pnpm explore:backfill <cfia|rappel> [--apply]");
}
const start = new Date();
start.setUTCFullYear(start.getUTCFullYear() - 2);
const since = day(start.getTime());
const france = new URL(feeds.rappel);
france.pathname = france.pathname.replace(/records$/, "exports/json");
france.search = new URLSearchParams({
  where: `categorie_produit="alimentation" AND date_publication >= date'${since}'`,
  limit: "-1",
}).toString();
const url =
  source === "rappel"
    ? france.href
    : "https://recalls-rappels.canada.ca/sites/default/files/opendata-donneesouvertes/HCRSAMOpenData.json";
const data = await fetchOfficialJson(url, { sourceName: source, timeoutMs: 60000 });
const observed = Date.now();
const entries = parseCatalogue(source, data, since);
if (!entries.length) throw new Error("No historical entries found");
console.log(`${entries.length} verified ${source} catalogue entries since ${since}`);
if (process.argv.includes("--apply")) {
  for (let i = 0; i < entries.length; i += 50) {
    const items = entries.slice(i, i + 50).map((item) => ({ ...item, source }));
    await fetchMutation(internal.explore.backfill, { items, observed }, { admin: true });
  }
  console.log("Backfill complete. Existing references were left unchanged.");
} else console.log("Dry run. Supply --apply to insert missing references only.");
