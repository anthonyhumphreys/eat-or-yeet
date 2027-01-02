import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { WarningExplorer, type ExplorerRow } from "@/components/incidents/warning-explorer";
import { RegionalNews } from "@/components/news/regional-news";
import { getInitialBrowse } from "@/db/browse";
import { listActivePublicIncidents } from "@/db/queries";
import { isSuperCategory, productCategories, type ProductCategory } from "@/lib/incidents/browse";
import { warningSearchText } from "@/lib/incidents/warning-search";
import { classifyHazard, hazardKinds, type HazardKind } from "@/lib/incidents/hazard";
import { type WarningRegion } from "@/lib/location";

export type WarningParams = Record<string, string | string[] | undefined>;

const HOME_NEWS_LIMIT = 8;

function param(params: WarningParams, key: string) {
  const value = params[key];
  return typeof value === "string" ? value : undefined;
}

export async function WarningFeed({ params, region }: { params: WarningParams; region: WarningRegion }) {
  const category = param(params, "category");
  const type = param(params, "type");
  const hazard = param(params, "hazard");
  const page = param(params, "page");
  const initialPage = page && /^\d{1,3}$/.test(page) ? Math.max(1,Number(page)) : 1;
  const initial = {
    q:(param(params,"q") ?? "").slice(0,120),
    hazard:hazardKinds.includes(hazard as HazardKind)?hazard as HazardKind:undefined,
    type:isSuperCategory(type)?type:undefined,
    category:productCategories.includes(category as ProductCategory)?category as ProductCategory:undefined,
    store:param(params,"store")?.slice(0,120) || undefined,
  };
  // Older Workers and incomplete index rebuilds retain the complete legacy browse path during rollout.
  const indexed = await getInitialBrowse(region,initial,initialPage).catch(()=>null);
  const [warnings] = indexed ? [] : await Promise.allSettled([listActivePublicIncidents(region)]);
  const regional = warnings?.status === "fulfilled" ? warnings.value.filter((row) => row.region === region) : null;
  const rows: ExplorerRow[] | null = indexed?.rows ?? (regional
    ? regional.map((row) => ({
      id: row.id,
      slug: row.slug,
      title: row.title,
      updatedAt: row.updatedAt.valueOf(),
      categories: row.categories as ProductCategory[],
      superCategories: [...row.superCategories],
      stores: row.stores,
      hazard: row.browseHazard ?? classifyHazard(row),
      searchText: warningSearchText({ ...row, hazard: row.browseHazard ?? classifyHazard(row), hazardText: row.hazard }),
    }))
    : null);

  return (
    <div className="grid gap-10">
      <div className="min-w-0">
        <WarningExplorer
          rows={rows}
          region={region}
          initialPage={initialPage}
          initial={initial}
          serverPage={indexed ?? undefined}
        />
        <Link prefetch={false} href="/explore" className="mt-6 inline-flex min-h-11 items-center gap-2 font-bold text-link hover:underline">Explore food recalls worldwide <ArrowRight className="size-4" aria-hidden /></Link>
      </div>
      <aside id="news" className="min-w-0 scroll-mt-4">
        <Suspense key={region} fallback={<p role="status" className="text-sm text-muted-foreground">Loading news…</p>}>
          <RegionalNews region={region} limit={HOME_NEWS_LIMIT} />
        </Suspense>
      </aside>
    </div>
  );
}
