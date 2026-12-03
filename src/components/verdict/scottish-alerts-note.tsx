import { ExternalLink } from "lucide-react";

export function ScottishAlertsNote() {
  return (
    <p className="mt-3 max-w-xl text-sm leading-6">
      This check does not include alerts published only by Food Standards Scotland.{" "}
      <a href="https://www.foodstandards.gov.scot/alerts" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 font-semibold underline underline-offset-4">
        Check Food Standards Scotland alerts<ExternalLink className="size-3.5" aria-hidden />
      </a>
    </p>
  );
}
