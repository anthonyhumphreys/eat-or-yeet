import { exploreBrowse, exploreHistory } from "@/db/explore";
import { csv, sources, factLabel } from "@/lib/explore/model";
import { filters } from "@/lib/explore/params";
import { byId } from "@/lib/explore/studies";

function download(name: string, body: string, type = "text/csv") {
  return new Response(body, {
    headers: {
      "Content-Type": type + "; charset=utf-8",
      "Content-Disposition": 'attachment; filename="explore-' + name + '"',
      "X-Content-Type-Options": "nosniff",
    },
  });
}
const missing = () => new Response("No such record", { status: 404 });
const unavailable = () => new Response("Archive unavailable", { status: 503 });
export async function GET(request: Request) {
  const args = Object.fromEntries(new URL(request.url).searchParams);
  if (args.case) {
    const study = byId(args.case);
    if (!study) return missing();
    return download(
      study.id + ".csv",
      csv([
        [
          "Case",
          "Date",
          "Publisher country",
          "Named origin",
          "Named distribution",
          "Product",
          "Event",
          "Evidence",
          "Relationships",
          "Source",
          "Limit",
        ],
        ...study.events.map((e) => [
          study.title,
          e.date,
          e.country,
          e.origin ?? "",
          e.distribution ?? "",
          e.product,
          e.title,
          e.detail,
          e.links.map(([name, role]) => role + " · " + name).join(" | "),
          e.url,
          study.caveat,
        ]),
      ]),
    );
  }
  if (args.key) {
    if (!/^[a-f0-9]{64}$/.test(args.key) || !/^\d{1,15}$/.test(args.version)) return missing();
    const data = await exploreHistory({ key: args.key, id: Number(args.version) });
    if (!data) return unavailable();
    if (!data.length) return missing();
    return download(args.key + ".json", JSON.stringify(data[0], null, 2), "application/json");
  }
  let options;
  try {
    options = filters(args);
  } catch {
    return new Response("Invalid filters", { status: 400 });
  }
  const result = await exploreBrowse(options);
  if (!result) return unavailable();
  if (args.totals === "1")
    return download(
      "monthly.csv",
      csv([
        ["Archive snapshot", "Country", "Source", "Month", options.revisions ? "Edits" : "Notices", "Date basis"],
        ...result.months.map((m) => [
          String(result.snapshot ?? ""),
          sources[m.source][0],
          m.source,
          m.month,
          String(m.total),
          "Publication, catalogue update or first observation",
        ]),
      ]),
    );
  return download(
    "notices-" + options.page + ".csv",
    csv([
      [
        "Key",
        "Version",
        "Source",
        "Country",
        "Reference",
        "Title",
        "Published",
        "Updated",
        "Publisher revision",
        "Observed UTC",
        "Fields",
        "URL",
        "Input SHA-256",
        "Normalised SHA-256",
        "Previous version",
        "Latest changes",
        "Archive date",
        "Status",
        "Scope limited",
        "Details",
        "Extraction format",
        "Snapshot",
      ],
      ...result.rows.map(({ key, id, notice: n, observed, raw, digest, previous, edits, archiveDate }) => [
        key,
        String(id),
        n.source,
        sources[n.source][0],
        n.reference,
        n.title,
        n.published ?? "",
        n.updated ?? "",
        n.revision ?? "",
        new Date(observed).toISOString(),
        n.facts.map(factLabel).join(" | "),
        n.url,
        raw,
        digest,
        previous ? String(previous) : "",
        edits.join(" | "),
        archiveDate,
        n.status,
        String(Boolean(n.limited)),
        n.detail,
        String(n.extraction),
        String(result.snapshot ?? ""),
      ]),
    ]),
  );
}
