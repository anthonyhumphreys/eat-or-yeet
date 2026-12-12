import { createServer } from "node:http";
import { version } from "../../backend/lib/explore_archive";
import { internal } from "../../backend/api";
import { BackendError } from "../../backend/values";
import { parseOpssNotice } from "../../src/lib/incidents/opss";
import { serialiseSourceIncident } from "../../src/lib/incidents/serialise";
import { createBackend } from "../../tests/backend-harness";
import opss from "../../tests/fixtures/opss-toy-notices.json";

const backend = createBackend();
await backend.run(async (ctx) => {
  for (const region of ["UK", "US"] as const) {
    for (let index = 0; index < 130; index++) {
      const medical = region === "US" && index >= 110;
      const record = {
        title: region === "UK" ? `Fixture recall ${index}` : medical ? `Fixture medicine recall ${index}` : `Fixture chocolate recall ${index}`,
        slug: `${region === "UK" ? "fixture" : "us-fixture"}-${index}`, region,
        status: medical ? "reported" as const : "active" as const,
        startsAt: 0, isDemo: false,
        hazard: medical ? "Subpotent drug" : "Undeclared milk, egg and sesame allergens",
        summary: "Fixture warning",
        consumerAdvice: medical ? "Do not stop taking a prescribed medicine without medical advice. Ask a pharmacist." : "Return the affected fixture product.",
        authority: medical ? "U.S. Food and Drug Administration" : "Food Standards Agency",
        authorityUrl: medical ? "https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts" : "https://alerts.food.gov.uk/",
        sourceId: `FSA-PRIN-${index}-2026`,
        publishedAt: Date.now() - 1000, updatedAt: Date.now() - index * 1000, severity: "medium" as const, confidence: 1, targets: [],
      };
      const incidentId = await ctx.db.insert("incidents", { ...record, retrievedAt: Date.now(), originalSourceData: {} });
      await ctx.db.insert("incidentMatchData", { ...record, incidentId,
        categories: medical ? ["Over-the-counter medicines"] : ["Snacks & sweets"],
        superCategories: medical ? ["Medical"] : ["Food"], stores: ["Waitrose"] });
    }
  }
});

await backend.mutation(internal.incidents.upsertBatch, {
  items: [opss.recall, opss.listingReport].map(notice => ({
    ...serialiseSourceIncident(parseOpssNotice(notice)), sourceKey: "opss-toys",
  })),
});

// A separate Explore history without adding any rows to the shopper feed.
const observed = Date.parse("2026-04-20T12:00Z");
const product = { extraction:1, source:"fsa" as const, slug:"fixture-0", reference:"FSA-PRIN-0-2026", title:"Fixture oat biscuits", status:"active",
  url:"https://alerts.food.gov.uk/", published:"2026-04-20", detail:"Fixture warning", facts:[{role:"Brand" as const,value:"Fixture Oats"}] };
await backend.mutation(internal.explore.commit, {
  items:[
    version(product,observed),
    version({...product,facts:[...product.facts,{role:"Batch",value:"X17"}]},observed+3600000),
    version({...product,source:"fsis",slug:undefined,reference:"FSIS-1",url:"https://www.fsis.usda.gov/recalls",published:"2026-05-12",title:"Fixture sausage"},observed+30*86400000)
  ], attempted:observed,ack:[],failed:false
});

createServer(async (request, response) => {
  if (request.url === "/health") { response.end("ok"); return; }
  if (request.headers.authorization !== "Bearer fixture-backend-secret") { response.writeHead(401); response.end(); return; }
  try {
    let body = "";
    for await (const chunk of request) body += chunk;
    const { operation, args } = JSON.parse(body);
    const result = await backend.query({ name: operation }, args);
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ result }));
  } catch (error) { response.writeHead(error instanceof BackendError ? 409 : 500); response.end(JSON.stringify({ error: error instanceof BackendError ? error.data : "Fixture operation failed" })); }
}).listen(Number(process.env.FIXTURE_BACKEND_PORT ?? 9161), "127.0.0.1");
