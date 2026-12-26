import { ArrowRight, ChevronLeft, ExternalLink, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { getIncidentBySlug } from "@/db/queries";
import { NoticeHistory } from "@/components/incidents/notice-history";
import { IncidentTargets } from "@/components/incidents/incident-targets";
import { RecallNews } from "@/components/news/recall-news";
import { ShareButton } from "@/components/share-button";
import { Button } from "@/components/ui/button";
import { browseReturnUrl, filterUrl } from "@/lib/incidents/browse-navigation";
import { rowSuperCategories } from "@/lib/incidents/browse";
import { classifyHazard } from "@/lib/incidents/hazard";
import { recallName } from "@/lib/incidents/product-name";
import { noticeReference, publicOfficialSource } from "@/lib/incidents/public-source";
import { formatRecallDate, timeAgo } from "@/lib/incidents/recency";

export const revalidate = 1800;

const timeFormat = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London", timeZoneName: "short" });
const FDA = "U.S. Food and Drug Administration";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const incident = await getIncidentBySlug(slug);
  if (!incident) return { title: "Recall not found" };
  const name = recallName(incident);
  return { title: `${name.product} ${name.notice === "report" ? "safety report" : name.notice === "alert" ? "safety alert" : "recall"}`, description: incident.summary.slice(0, 160), alternates: { canonical: `/incidents/${slug}` } };
}

// One page per recall, however people arrive (the list, a check, or a link from a chat or an AI assistant):
// what it is, what to do, which products, then the official record, the company's word, and the news.
export default async function IncidentPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const { slug } = await params;
  const incident = await getIncidentBySlug(slug);
  if (!incident) notFound();
  const returnTo = browseReturnUrl((await searchParams)?.returnTo);
  const listUrl = returnTo ?? `/?region=${incident.region}`;
  const source = publicOfficialSource(incident);
  const hazard = classifyHazard(incident);
  const name = recallName(incident);
  const hazardText = incident.hazard?.trim() || incident.pathogen;
  // The FDA publishes recalling companies' own announcements as its recall notices.
  const companyAnnouncement = incident.authority === FDA && source.label === "Official source";
  // Pack checks only cover food recalls so far.
  const types = rowSuperCategories(incident);
  const checkable = types.includes("Food");
  const toy = types.includes("Toys");
  const medicine = types.includes("Medical");
  const noticeLabel = name.notice === "report" ? "Safety report" : name.notice === "alert" ? "Safety alert" : null;
  const badge = noticeLabel ?? (medicine ? "Published recall report" : incident.status === "resolved" ? "Resolved recall" : "Active recall");
  const seeAll = toy ? { href: filterUrl("/", incident.region, { q: "", type: "Toys" }), label: `See all ${incident.region} toy recalls` } : { href: `/?region=${incident.region}`, label: `See all ${incident.region} recalls` };

  return (
    <article className="page-shell py-6 sm:py-10">
      <Link href={listUrl} className="-ml-2 mb-4 inline-flex min-h-10 items-center gap-1 rounded-full px-2 text-sm font-semibold text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"><ChevronLeft className="size-4" aria-hidden />{returnTo ? "Back to recalls" : `All ${incident.region} recalls`}</Link>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-12">
        <div className="min-w-0">
          <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-yeet px-2.5 py-0.5 text-xs font-bold text-white dark:text-background"><TriangleAlert className="size-3.5" aria-hidden />{badge} · {hazard.label}</span>
                <span className="text-muted-foreground">Updated <time dateTime={incident.updatedAt.toISOString()}>{formatRecallDate(incident.updatedAt)}</time> · {timeAgo(incident.updatedAt.valueOf())}</span>
              </p>
              <h1 className="mt-4 max-w-3xl text-[1.75rem] font-black leading-[1.12] tracking-[-0.03em] sm:text-4xl">{name.product}</h1>
              {name.company ? <p className="mt-2 font-semibold text-muted-foreground">Recalled by {name.company}</p> : null}
              {incident.summary ? <p className="mt-3 max-w-[65ch] leading-7 text-muted-foreground">{incident.summary}</p> : null}
              {medicine ? <p className="mt-3 max-w-[65ch] text-sm leading-6 text-muted-foreground">Current recall status is unverified. FDA does not update drug-enforcement status after publication. Check the latest official information or ask a pharmacist.</p> : null}
              {noticeLabel ? <p className="mt-3 max-w-[65ch] text-sm leading-6 text-muted-foreground">OPSS published this {noticeLabel.toLowerCase()} to explain the risk and any action taken. If you have one, follow the advice below.</p> : null}
            </div>
            <ShareButton url={`/incidents/${incident.slug}`} label={noticeLabel ? `Share this ${noticeLabel.toLowerCase()}` : "Share this recall"} title={`${noticeLabel ?? "Recall"}: ${name.product}`} text={`Heads up: ${name.product}${name.company ? ` from ${name.company}` : ""} ${noticeLabel ? `has an official ${noticeLabel.toLowerCase()}` : "has been recalled"} (${hazard.label}).`} className="self-start" />
          </header>

          <section aria-labelledby="advice-heading" className="mt-7 rounded-xl bg-yeet-soft p-5 sm:p-6">
            <h2 id="advice-heading" className="flex items-center gap-2 text-lg font-black text-yeet"><TriangleAlert className="size-5" aria-hidden />What to do</h2>
            <p className="mt-2 max-w-[65ch] font-semibold leading-7">{incident.consumerAdvice}</p>
            <a href={source.url} target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold underline underline-offset-4 lg:hidden">{source.label === "Official source" ? "Read the official notice" : source.label}<ExternalLink className="size-3.5" aria-hidden /><span className="sr-only">, opens in a new tab</span></a>
            {checkable ? (
              <div className="mt-5 flex flex-col gap-3 border-t border-yeet/20 pt-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="font-bold">Have one at home?</h3>
                  <p className="text-sm leading-6">Use the codes and dates on your pack to search food recalls.</p>
                </div>
                <Button asChild variant="solid" className="h-11 shrink-0 rounded-full px-5 font-bold"><Link href={`/search?mode=details&region=${incident.region}`}>Search by label<ArrowRight aria-hidden /></Link></Button>
              </div>
            ) : toy ? (
              <div className="mt-5 border-t border-yeet/20 pt-4">
                <h3 className="font-bold">Have one at home?</h3>
                <p className="text-sm leading-6">Compare the brand, model, batch or barcode on yours with <a href="#products-heading" className="font-semibold underline underline-offset-4">the products listed below</a>. Toys can’t be checked by scanning yet.</p>
              </div>
            ) : null}
          </section>

          <div className="mt-10 space-y-10">
            <section aria-labelledby="products-heading">
              <div className="mb-4">
                <h2 id="products-heading" className="text-xl font-black tracking-tight">Which products</h2>
              </div>
              <IncidentTargets targets={incident.targets} />
            </section>
            {checkable && <Suspense fallback={null}><NoticeHistory slug={slug} /></Suspense>}
            {hazardText && hazardText !== incident.summary ? (
              <section aria-labelledby="detail-heading">
                <h2 id="detail-heading" className="text-xl font-black tracking-tight">More detail</h2>
                <p className="mt-3 max-w-[65ch] whitespace-pre-line text-sm leading-6 text-muted-foreground">{hazardText}</p>
              </section>
            ) : null}
            <Suspense fallback={<p role="status" className="text-sm leading-6 text-muted-foreground">Loading related news…</p>}>
              <RecallNews incident={incident} />
            </Suspense>
            <Link href={seeAll.href} className="inline-flex min-h-11 items-center gap-2 rounded-full border px-5 text-sm font-bold hover:border-muted-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">{seeAll.label}<ArrowRight className="size-4" aria-hidden /></Link>
          </div>
        </div>

        <aside className="space-y-6 lg:sticky lg:top-6 lg:self-start">
          <section aria-labelledby="official-heading" className="rounded-xl border bg-card p-5 text-sm">
            <h2 id="official-heading" className="text-base font-black tracking-tight">Official information</h2>
            <dl className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-3">
              <dt className="text-muted-foreground">Notice</dt><dd className="font-semibold leading-5">{incident.title}</dd>
              <dt className="text-muted-foreground">Authority</dt><dd className="font-semibold">{incident.authority}</dd>
              <dt className="text-muted-foreground">Published</dt><dd className="font-semibold tabular-nums">{formatRecallDate(incident.publishedAt)}</dd>
              <dt className="text-muted-foreground">Updated</dt><dd className="font-semibold tabular-nums">{formatRecallDate(incident.updatedAt)}, {timeFormat.format(incident.updatedAt)}</dd>
              <dt className="text-muted-foreground">Reference</dt><dd className="font-mono text-xs leading-5">{noticeReference(incident)}</dd>
            </dl>
            <Button asChild variant="solid" className="mt-5 h-11 w-full rounded-full font-bold"><a href={source.url} target="_blank" rel="noreferrer">{source.label === "Official source" ? "Read the official notice" : source.label}<ExternalLink aria-hidden /><span className="sr-only">, opens in a new tab</span></a></Button>
            {source.note ? <p className="mt-3 text-xs leading-5 text-muted-foreground">{source.note}</p> : null}
            <div className="mt-5 border-t pt-4">
              <h3 className="font-bold">Company statement</h3>
              <p className="mt-1 leading-6 text-muted-foreground">
                {companyAnnouncement
                  ? "The FDA notice above is the company’s own announcement, published by the FDA."
                  : "No company statement on file for this recall. Follow the official notice above."}
              </p>
            </div>
          </section>
        </aside>
      </div>
    </article>
  );
}
