type OfficialSource = { authorityUrl: string; sourceId: string; authority: string };

export function publicOfficialSource(incident: OfficialSource): { url: string; label: string; note?: string } {
  let url: URL | undefined;
  try { url = new URL(incident.authorityUrl); } catch { /* Use the authority's public index below. */ }

  if (incident.authority === "Food Standards Agency") {
    if (url?.hostname === "alerts.food.gov.uk" && url.protocol === "https:") return { url: url.href, label: "Official source" };
    const notation = /^FSA-(?:AA|PRIN|FAFA)-\d+-\d{4}(?:-UPDATE-\d+)?$/i.test(incident.sourceId) ? incident.sourceId : null;
    return {
      url: notation ? `https://alerts.food.gov.uk/news-alerts/alert/${notation.toUpperCase()}` : "https://alerts.food.gov.uk/",
      label: notation ? "Official source" : "FSA public alerts",
    };
  }

  if (incident.authority === "U.S. Food and Drug Administration") {
    if (url?.hostname === "www.fda.gov" && url.protocol === "https:" && url.pathname.startsWith("/safety/recalls-market-withdrawals-safety-alerts/")) return { url: url.href, label: "Official source" };
    return {
      url: "https://www.accessdata.fda.gov/scripts/ires/index.cfm#/search/",
      label: "FDA public enforcement report",
      note: `Search the report for source ID ${incident.sourceId}. Some enforcement records have no separate public announcement.`,
    };
  }

  if (incident.authority === "Office for Product Safety and Standards") {
    if (url?.protocol === "https:" && url.hostname === "www.gov.uk" && url.pathname.startsWith("/product-safety-alerts-reports-recalls/")) return { url: url.href, label: "Official source" };
    return { url: "https://www.gov.uk/product-safety-alerts-reports-recalls", label: "OPSS product safety notices" };
  }

  if (incident.authority === "U.S. Consumer Product Safety Commission") {
    if (url?.protocol === "https:" && /^(?:www\.)?cpsc\.gov$/.test(url.hostname) && /^\/recalls\/\d{4}\//i.test(url.pathname)) return { url: url.href, label: "Official source" };
    return { url: "https://www.cpsc.gov/Recalls", label: "CPSC recalls", note: `Search CPSC recalls for recall number ${incident.sourceId}.` };
  }

  if (url?.protocol === "https:" && url.hostname === "www.fsis.usda.gov") return { url: url.href, label: "Official source" };
  return { url: "https://www.fsis.usda.gov/recalls", label: "USDA public recalls" };
}

/**
 * The reference people would quote: the notice's own number. OPSS notices are
 * stored by GOV.UK content ID, so their PSD number comes from the title.
 */
export function noticeReference(incident: OfficialSource & { title: string }): string {
  if (incident.authority === "Office for Product Safety and Standards") {
    return /\(([^()]*\d{4}-\d{4}[^()]*|PSA\d+)\)\s*$/i.exec(incident.title.trim())?.[1] ?? incident.sourceId;
  }
  return incident.sourceId;
}
