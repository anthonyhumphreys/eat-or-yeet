import "server-only";
import { unstable_cache } from "next/cache";
import { api } from "@backend/api";
import { fetchQuery } from "@backend/client";
import type { Filters } from "@/lib/explore/model";

const browse = unstable_cache(
  (url: string, filters: Filters) => fetchQuery(api.explore.browse, filters, { url }),
  ["explore:list:1"],
  { revalidate: 300 },
);
const directory = unstable_cache(
  (url: string, { q, country, role, page }: Filters) =>
    fetchQuery(api.explore.directory, { q, country, role, page }, { url }),
  ["explore:directory:1"],
  { revalidate: 300 },
);
const history = unstable_cache(
  (url: string, args: { key?: string; slug?: string; before?: number; id?: number }) =>
    fetchQuery(api.explore.history, args, { url }),
  ["explore:history:1"],
  { revalidate: 300 },
);
const health = unstable_cache((url: string) => fetchQuery(api.explore.health, {}, { url }), ["explore:status:1"], {
  revalidate: 300,
});

// A partial rollout or an offline archive must not prevent reading the original recall.
function available<T>(call: (url: string) => Promise<T>): Promise<T | null> {
  const url = process.env.BACKEND_URL;
  return url ? call(url).catch(() => null) : Promise.resolve(null);
}
export const exploreDirectory = (filters: Filters) => available((url) => directory(url, filters));
export const exploreBrowse = (filters: Filters) => available((url) => browse(url, filters));
export const exploreHistory = (args: { key?: string; slug?: string; before?: number; id?: number }) =>
  available((url) => history(url, args));
export const exploreHealth = () => available((url) => health(url));
export type BrowseResult = Awaited<ReturnType<typeof exploreBrowse>>;
