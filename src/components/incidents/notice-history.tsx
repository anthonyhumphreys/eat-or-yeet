import Link from "next/link";
import { History } from "lucide-react";
import { exploreHistory } from "@/db/explore";
import { dateLabel, day, changes } from "@/lib/explore/model";

export async function NoticeHistory({ slug }: { slug: string }) {
  const rows = await exploreHistory({ slug });
  if (!rows?.length) return null;
  const latest = rows[0];
  const added =
    rows[1] && latest.raw !== rows[1].raw
      ? changes(rows[1].notice, latest.notice).find((change) => change.field === "Added")
      : null;
  return (
    <section aria-label="Notice history">
      <Link
        href={"/explore/record/" + latest.key}
        prefetch={false}
        className="inline-flex min-h-11 items-center gap-2 font-bold text-link hover:underline"
      >
        <History size={18} aria-hidden />
        {latest.previous ? "What changed?" : "Notice history"}
      </Link>
      <p className="text-sm text-muted-foreground">
        {added ? "Added " + added.after : latest.previous ? "Latest version observed" : "History starts here"} ·{" "}
        {dateLabel(day(latest.observed))}
      </p>
    </section>
  );
}
