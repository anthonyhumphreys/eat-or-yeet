# Architecture

Updated: 31 October 2026. Cloudflare became the production backend on 14 October. [ADR 0002](adr/0002-migrate-backend-to-cloudflare.md) records the decision and trade-offs.

## Components and data flow

| Component | Responsibility | Implementation |
| --- | --- | --- |
| Next.js on Vercel | Website, deterministic checking, public/private MCP, Notion OAuth/webhooks and optional analytics forwarding | `src/app/`, `src/lib/`, `apps/eat-or-yeet/` |
| Cloudflare Worker | Authenticated operations and background-job execution | `backend/worker.ts`, `runtime.ts`, generated `api.ts` and `registry.ts` |
| D1 | Warnings, matching projections, ingestion state, metadata, quotas, shares, encrypted Notion connections and transactional job outbox | `backend/schema.ts`, `database.ts`, `migrations/` |
| Cloudflare Queues and Cron Triggers | Durable delivery, retries, expired-lease recovery and recurring maintenance | `backend/jobs.ts`, `wrangler.jsonc` |
| Private R2 | Temporary uploaded source snapshots and prepared import batches | `backend/incidents.ts`, `runtime.ts` |
| External NAS importer | Fetch and validate complete USDA FSIS snapshots and FDA announcement listings, then upload with source-specific credentials | `scripts/fsis-sync-worker.ts`, `deploy/fsis-sync/` |
| External APIs | Official warning sources, Open Food Facts metadata, Notion list access and opt-in PostHog capture | Source and integration modules under `src/lib/` and `integrations/notion/` |

```mermaid
flowchart TB
    Browser[Website visitor] --> Web[Next.js on Vercel]
    Agents[Agent hosts and MCP Apps] --> MCP[MCP routes on Vercel]
    MCP --> Services[Shared check and warning services]
    Web --> Services
    Services --> Matcher[Deterministic matcher]
    Services -->|Authenticated operations| Worker[Cloudflare Worker]
    Services --> OFF[Open Food Facts metadata]
    Notion[Notion consent and signed events] --> Routes[Notion routes on Vercel]
    Routes -->|Authenticated operations| Worker
    Worker --> D1[(D1 records and job outbox)]
    Cron[Cloudflare Cron Triggers] --> Worker
    Worker -->|Publish due jobs| Queue[Cloudflare Queue]
    Queue -->|Execute leased jobs| Worker
    Worker --> R2[(Private R2 snapshots and batches)]
    Worker --> Direct[FSA and openFDA feeds]
    Worker -->|Managed list reviews| NotionAPI[Notion API]
    Worker -->|Private review tool| MCP
    NAS[External NAS importer] --> USDA[USDA FSIS API]
    NAS --> Listing[FDA structured announcement listing]
    NAS -->|USDA snapshot and FDA listing uploads| Worker
    Worker -->|Known FDA detail URLs, two browsers| Firecrawl[Firecrawl original HTTP responses]
    Worker -->|Failed numbered food lookup only, capped| Alexandria[Firecrawl Alexandria]
```

Browsing current warnings is the main public flow; checking a pack is optional. The application uses no AI inference or photo uploads. Barcode detection runs in the browser, with manual entry as a fallback. Agent hosts use the same services and matcher as the website.

## State, transactions and jobs

D1 retains opaque record IDs and creation timestamps from the legacy backend. JSON records are validated through the domain schema, with SQLite expression indexes for declared queries. Public reads use compact warning projections rather than original source payloads. Public browsing uses a separate D1 projection, a regional ordering index, facet indexes and an FTS5 trigram index for the existing normalized substring search. Matching-row writes and derived index changes commit in the same guarded batch. Unchanged imports still skip writes. Trigger-maintained dirty markers prevent using an index changed by an older writer until it is rebuilt.

The website normally loads 40 browse rows with complete result/facet counts. Further pages use a first-party read endpoint with revision-bound, ten-minute cursors and eligibility-boundary checks. Filter requests are cancelled when superseded; a changed revision restarts the list visibly. Cache keys include backend URL, region, filters, cursor and dataset revision, with a one-minute TTL and explicit time-boundary checks. Food checks and MCP retain their existing source-health and food-only search contracts. During a backend rollout or index rebuild, the website can use the complete legacy regional-list path.

Queries bracket reads with a database revision. Mutations stage record changes and scheduled jobs, then commit one guarded D1 batch. A changed revision causes a retry. The global revision and single Queue consumer trade write throughput for simple consistency at the current workload.

The D1 outbox and domain writes commit together. Queue delivery uses a 20-minute lease and a claim token; stale deliveries cannot complete newer claims. A minute cron publishes due work and recovers expired leases. Failed jobs retry with bounded backoff, then remain failed for inspection. Acknowledged or queued work is not proof that a source import or Notion review completed. Third-party effects retain their own idempotency and lifecycle guards.

Source imports use private R2 batches of at most 25 notices. Each committed batch updates notices, projections, progress and continuation together. Successful objects are deleted. R2 lifecycle rules expire abandoned `source-imports/` objects after seven days and `fsis/` / `fda-announcements/` uploads after one day.

## Sources and freshness

The hosted Firecrawl path runs entirely in Cloudflare: the external importer uploads FDA's validated listing, then Queue jobs submit the known detail URLs as one two-browser batch and persist its job ID. Bounded result pages provide original HTTP bytes for the existing deterministic parser; rendered DOM output is rejected. All expected notices must validate before preparing R2 batches for the D1 import. The Firecrawl key is a Worker secret. See the [operations guide](firecrawl.md); provider API transports are unchanged.

A separate enabled Alexandria fallback can recover a failed numbered FDA food-enforcement lookup after the direct API fails. It preserves the original record and existing parser, reserves five credits atomically in D1, and stops at 100 credits per UTC day. It never replaces bulk enforcement retrieval or turns a budget failure into a successful import.

Workers fetch FSA warnings and openFDA food/drug enforcement records. The NAS fetches USDA FSIS and FDA's food/supplement announcement listing because those endpoints were unavailable or incomplete from hosted fetches. FDA detail retrieval runs through Firecrawl in Cloudflare. Both external imports run at startup, daily after success and hourly after failure; combined importer health requires both to succeed. See [source sync](usda-sync.md).

The production Worker schedules source refreshes at 04:17 UTC, temporary-data cleanup at 05:17 UTC, Notion cleanup at 05:23 UTC and product-category lookup hourly at minute 41. USDA snapshot mode and FDA Firecrawl mode exclude those sources from independent hosted refreshes. Staging declares only the minute outbox/recovery cron and disables scheduled source refreshes and category lookups. These schedules come from `wrangler.jsonc` and `backend/jobs.ts`.

Toy recalls are browse-only. The Worker reads OPSS toy notices from the GOV.UK search and content APIs and CPSC recalls announced since 2021 from the SaferProducts.gov recall API. An explicit OPSS recall from end users takes priority over the notice heading, then the heading takes priority over the finder tag. Other safety reports and alerts are stored as `reported`. Reports whose only measures stopped the product before sale (border rejection, destruction) are left out. CPSC covers every consumer product, so toy recalls are picked out from the title, products and hazard (`src/lib/incidents/toys.ts`). Neither source feeds pack checks, the food health gate or MCP. OPSS recalls that leave the listing are rechecked by their GOV.UK path and resolved when withdrawn or removed.

Food checks read source health on every request. A missing, failed, incomplete or older-than-48-hour source blocks a negative result. Revision-keyed persistent pages and the five-minute prepared matcher cache reduce repeated reads without extending source freshness. Medical browsing uses separately qualified FDA drug reports and does not contribute to food-check eligibility.

## Explore

The research archive uses a separate country catalogue in `src/lib/explore/model.ts`. Its data never enters a pack check. Each source descriptor states the jurisdiction, publisher and scope. Rolling international feeds run through bounded HTTPS retrieval and source-specific parsers in `backend/lib/explore_feeds.ts`. The atlas counts references by publisher. It cannot establish where a product was sold or the prevalence of a hazard.

Migration 0003 creates a D1 inbox for existing and incoming UK and US food records. A pending record points to the incident until a later update saves its prior content. Processing waits for successful completion. For an incomplete run, an indexed retry marker allows even a matching fingerprint to be re-observed in a later successful run. A separate job writes normalised public fields to the private `explore/` prefix in R2. The Worker commits observations and inbox acknowledgements in one D1 batch. The original importer retains responsibility for its raw inputs.

Migration 0004 preserves version IDs while allowing multiple observations at the same time. Versions sort by observation time, domestic inbox sequence and version ID. A late capture adds a predecessor link in `explore_repairs` for its immediate successor. A pinned export sees only links that existed at its snapshot. Only the newest observation updates the directory. The same transaction acknowledges a successful inbox entry after verifying its stored content or an identical preceding observation.

The input and normalised digests use SHA-256 over JSON with recursively sorted object keys. The domestic input is the source object. For international listings the input covers selected listing fields. Normalisation orders whole product groups by their contents so a row reorder preserves lot associations. A Canadian RSS headline can carry forward the dated product, category and issue from the same catalogue reference. Its input digest covers the RSS fields and the normalised digest includes the retained catalogue details. An identical retry produces no new edition. Comparing to the immediate predecessor preserves a return to earlier wording. Missing listings never cause a withdrawal. The history starts at first capture. Source publication, catalogue update and observation dates remain distinct.

For a new head, the D1 insert trigger advances the latest pointer and replaces its searchable fields atomically. A field search follows a role and exact value. Product groups and date ranges stay in the evidence. The directory makes no inferences about ownership or common suppliers. The investigations in `src/lib/explore/studies.ts` keep claims, roles, dates, limits and source URLs together. Edit or split a documented link there through code review. The list, relationship view, timelines and evidence CSV all consume the same records.

Next.js caches Explore reads for five minutes. Pagination and CSV exports carry the maximum included version ID to keep a result set reproducible. A date cut selects the last observation of each notice by the end of that UTC day before applying filters. The edit log includes superseded revisions. `/explore/list` serves a script-free HTML view, and historical investigations remain available if the Worker is unavailable. Geography in `src/app/explore/land.json` is simplified from the [public-domain Natural Earth country boundaries](https://www.naturalearthdata.com/downloads/110m-cultural-vectors/).

## Credentials and deployment boundaries

Vercel server routes use `BACKEND_URL` and `BACKEND_SECRET`; browsers never call authenticated Worker operations directly. Operator access and the two upload tokens are separate capabilities. Notion OAuth credentials are encrypted before storage; the encryption key must agree between Vercel and the Worker. Managed reviews use D1/Queues, not the NAS.

Local development runs Next.js with Wrangler and local D1/R2/Queue state, without a cloud account. Staging and production have distinct resources and secrets. Apply D1 migrations and deploy the compatible Worker before the Vercel application. `pnpm build:vercel` builds Next.js and its embedded MCP app only. There is no active Convex runtime or Vercel cron configuration.

The [deployment guide](cloudflare-deployment.md) covers commands, credentials, imports and rollback. The [cutover record](cloudflare-cutover-2026-10-14.md) contains dated migration evidence. Pre-migration usage reports are historical; [current cost guidance](cost-estimate.md) lists the measurements needed for this infrastructure. Live Notion acceptance on Cloudflare and physical camera tests are still unverified by the cutover record.
