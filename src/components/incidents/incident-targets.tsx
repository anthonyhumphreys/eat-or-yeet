import type { MatchableTarget } from "@/lib/domain/types";
import type { TargetType } from "@/lib/domain/schemas";

const labels: Record<TargetType, string> = {
  gtin: "Barcode",
  product: "Product",
  category: "Category",
  brand: "Brand",
  producer: "Producer",
  farm: "Farm",
  batch: "Batch code",
  lot: "Lot code",
  establishment: "Establishment mark",
  approval: "Approval number",
  eggProducerCode: "Egg code",
  country: "Country",
  retailer: "Sold at",
  model: "Model or code",
};
const codeTypes = new Set<TargetType>(["gtin", "batch", "lot", "establishment", "approval", "eggProducerCode", "model"]);
const datePrefix = /^affected date information:\s*/i;

/** Model targets keep the notice's own name for the code ("Amazon ASIN", "SKU") in their notes. */
function targetLabel(target: MatchableTarget) {
  if (target.type === "model" && target.notes) return target.notes;
  return labels[target.type as TargetType] ?? target.type;
}

/** One block per affected product, with the identifiers you would compare against your pack. */
export function IncidentTargets({ targets }: { targets: MatchableTarget[] }) {
  if (targets.length === 0) return <p className="text-sm text-muted-foreground">The official notice does not list structured product details. Check the official source.</p>;
  const groups = new Map<string, MatchableTarget[]>();
  for (const target of targets) groups.set(target.groupId ?? target.id, [...(groups.get(target.groupId ?? target.id) ?? []), target]);

  return (
    <ul className="divide-y rounded-xl border">
      {[...groups.values()].map((group) => {
        const title = group.find((target) => target.type === "product") ?? group[0];
        const noted = group.filter((target) => target.type !== "model" && target.notes);
        const dates = [...new Set(noted.filter((target) => datePrefix.test(target.notes!)).map((target) => target.notes!.replace(datePrefix, "")))];
        const notes = [...new Set(noted.filter((target) => !datePrefix.test(target.notes!)).map((target) => target.notes!))];
        const details = group.filter((target) => target !== title);
        return (
          <li key={title.id} className="p-4 sm:p-5">
            <p className="font-semibold leading-snug">{title.value}</p>
            {notes.length ? <p className="mt-1 max-w-[65ch] text-sm leading-6 text-muted-foreground">{notes.join(" ")}</p> : null}
            {details.length || dates.length ? (
              <dl className="mt-3 grid grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
                {details.map((target) => (
                  <div key={target.id} className="contents">
                    <dt className="text-muted-foreground">{targetLabel(target)}</dt>
                    <dd className={`min-w-0 break-words ${codeTypes.has(target.type as TargetType) ? "font-mono text-[0.8125rem] font-semibold tracking-wide" : "font-medium"}`}>{target.value}</dd>
                  </div>
                ))}
                {dates.length ? <div className="contents"><dt className="text-muted-foreground">Dates on pack</dt><dd className="font-medium tabular-nums">{dates.join("; ")}</dd></div> : null}
              </dl>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
