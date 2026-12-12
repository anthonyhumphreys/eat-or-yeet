import { exploreBrowse, exploreHistory } from "@/db/explore";
import { countries, countryKeys, dateLabel, factLabel, sources } from "@/lib/explore/model";
import { filters, numberParam, urlFor } from "@/lib/explore/params";
import { searchEvidence } from "@/lib/explore/studies";

const escape = (text: string) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const link = (href: string, label: string) => '<a href="' + escape(href) + '">' + escape(label) + "</a>";
const path = "/explore/list";
function page(body: string, status = 200) {
  return new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
 <meta name="robots" content="noindex"><title>Explore food notices · Eat or Yeet</title>
 <style>html{color-scheme:light dark}body{max-width:48rem;margin:2rem auto;padding:0 1rem;font:1rem/1.55 system-ui;overflow-wrap:anywhere}a{font-weight:600;text-underline-offset:.2em}li{margin-bottom:1rem}input,select,button{max-width:100%;box-sizing:border-box;padding:.6rem;font:inherit;margin:.25rem 0}h1,h2{line-height:1.1}</style>
 <main><a href="/explore/list">Eat or Yeet · Explore</a><h1>Food notice archive</h1>${body}</main></html>`,
    {
      status,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy":
          "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
      },
    },
  );
}

// The app router streams pages. This dedicated list needs no hydration or scripts.
export async function GET(request: Request) {
  const args = Object.fromEntries(new URL(request.url).searchParams);
  if (args.key) {
    const before = numberParam(args.before),
      beforeId = numberParam(args.beforeId);
    if (!/^[a-f0-9]{64}$/.test(args.key) || (args.before && !before) || (args.beforeId && !beforeId))
      return page("Invalid record", 400);
    const rows = await exploreHistory({ key: args.key, before, beforeId });
    if (!rows) return page("Archive unavailable", 503);
    if (!rows.length) return page("Unknown record", 404);
    return page(
      "<h2>Recorded versions</h2>" +
        rows
          .slice(0, 15)
          .map(
            ({ id, observed, notice: n, edits }) =>
              `<article><h3>${escape(n.title)}</h3>Observed ${new Date(observed).toISOString()} · ${escape(edits.join(", ") || "Capture")}
    <p>${escape(n.detail)}</p><ul>${n.facts.map((f) => "<li>" + escape(factLabel(f)) + "</li>").join("")}</ul>
    ${link(n.url, "Read the official source")} · ${link("/explore/export?key=" + args.key + "&version=" + id, "Evidence JSON")}</article>`,
          )
          .join("") +
        (rows.length > 15 ? link(path + "?key=" + args.key + "&beforeId=" + rows[14].id, "Older versions") : ""),
    );
  }
  let value;
  try {
    value = filters(args);
  } catch {
    return page("Invalid filters", 400);
  }
  const result = await exploreBrowse(value);
  const pinned = { ...value, snapshot: result?.snapshot };
  const events = searchEvidence(value.q, value.country);
  return page(`<form><input aria-label="Product, company or code" name="q" maxlength="120" value="${escape(value.q)}" placeholder="Product, company or code">
 <select name="country" aria-label="Publishing country"><option value="">All countries</option>${countryKeys.map((c) => '<option value="' + c + '"' + (c === value.country ? " selected" : "") + ">" + countries[c] + "</option>").join("")}</select>
 <button>Search</button></form><p>Use the official source for current instructions. Coverage varies by publisher.</p>
 <h2>Notices</h2>${!result ? "Archive unavailable" : result.total + " results"}<ul>${
   result?.rows
     .map(
       ({ key, notice: n, archiveDate }) =>
         `<li>${link(path + "?key=" + key, n.title)}<br>${sources[n.source][1]} · ${n.published ? "Published" : n.updated ? "Updated" : "First observed"} ${dateLabel(archiveDate)} · ${link(n.url, "Source")}</li>`,
     )
     .join("") ?? ""
 }</ul>
 ${value.page > 1 ? link(urlFor(path, { ...pinned, page: value.page - 1 }), "Previous page") : ""}
 ${result && value.page * result.pageSize < result.total ? link(urlFor(path, { ...pinned, page: value.page + 1 }), "Next page") : ""}
 <h2>Historical investigations</h2><ol>${events
   .map(
     ({ event, study }) => `<li>${escape(study.title)} · ${dateLabel(event.date)}<br>
 ${link(event.url, event.title)}<p>${escape(event.detail)}</p>${escape(event.links.map(([name, role]) => role + " · " + name).join(" / "))}</li>`,
   )
   .join("")}</ol>`);
}
