# Eat or Yeet Explore

**Design proposal** · Recall atlas, food connections and public record

[Download the interactive prototype](./prototype.html) using GitHub’s **Download raw file** button and open it in a browser. The file works offline apart from the linked sources. It uses selected 2024 notices from six countries. The coverage and release targets below describe the proposal.

Try **From cucumbers to sushi** on the atlas, choose **Trace products**, then follow **SunFed** to the Canadian warning and choose **See notice history**. The **Public record** view also exports a CSV of the demo events with source links.

![The proposed recall atlas with a world map, timeline and four historical cases](./atlas.png)

## Why Explore

A person opens a recall from a group chat. They saw it last week, so the first thing they want to know is whether the packet in their cupboard has since been added. A journalist following the same link wants to know which brands were involved, which countries published warnings and when the wording changed. Give them the same evidence at different levels of detail.

**One public launch** — On the same day, open a global recall atlas, a searchable directory of food companies, factories and products, and a public archive of notice changes. Give each its own front door and let visitors move between them without losing their place. Build the entire experience in private. Switch it on together, alongside the current recall list and pack checker.

## The launch experience

Start at a world map replaying a year of published notices. Pause on a cluster and zoom in until a particular food comes into focus. Pick a sushi product, discover the implicated ingredient and follow the documented connections to a gyro kit. Rewind the Canadian warning to see the new product come into scope. Export the evidence behind the story, then share a link that opens at the same date. Anyone can repeat that journey from a product, a company name or a notice.

Visitors can start in any of three views at `/explore`.

- **Atlas** — Which countries have published related notices? Search across markets, replay time, and open a case. Show how many notices form one case and where links are disputed. Let readers distinguish publication, production and stated distribution on the map.
- **Food connections** — Who made, supplied or sold this? Search by brand, ingredient, establishment mark or company. Walk the evidence from a shop label back to a named site. Show a dated ownership trail where the records support it. Offer a list alternative to the visual network.
- **Public record** — What changed, when, and who said so? Compare two versions, inspect source captures where permitted, filter by change type, and download the results with a methodology note.

Keep the existing homepage focused on current recalls. Add **Explore** to desktop navigation, a mobile link below the current list and contextual links from individual recalls. Launch with a curated front page of investigations, including cross-border events, one-ingredient recalls and a documented establishment shared by different labels.

### Launch targets

Actual coverage depends on the source audit.

- **Reach** — Aim for ten jurisdictions across at least three continents. Start source investigations in the UK, US, Canada, Ireland, Australia and New Zealand. Assess France, Germany, Japan and Singapore for the remaining places. Publish actual date ranges, native-language links, gaps, update cadence and excluded categories per source. Count only working, monitored feeds. A historical example alone does not count.
- **Time** — Target two years of searchable notices wherever archives allow. Start preserving observations immediately. Distinguish a dated publication from an available copy of that publication. Replay by event time with a separate view of what Eat or Yeet had observed by a chosen date.
- **Depth** — Prepare twelve fully sourced investigations across the launch markets, including three multi-country cases and two establishment-to-product trails. Make the full eligible archive searchable outside those examples. Let someone enter an ordinary brand from their kitchen and see either documented links or a precise explanation of missing coverage.
- **Accountability** — Ship the public comparison tool, data-quality reports, correction log, stable citations and downloadable evidence with the atlas. Start with product additions, changes to dates or lots, and distribution revisions. Enable publication interval comparisons only for records with comparable timestamps.
- **Speed and cost** — Aim for cached case pages usable within 2.5 seconds on a representative mid-range phone. Monitor import credits, archiving, query and review cost per source. Agree an operating ceiling from measured private runs. No AI inference in production.

## A story worth showing

The strongest demo starts with a question. **What connects a sushi roll and a family gyro kit?** In late 2024, the [FDA grouped both recalls with cucumber recalls linked to the same grower](https://www.fda.gov/safety/major-product-recalls/2024-recalls-food-products-associated-americanslicer-whole-cucumbers-grown-agrotato-sa-de-cv-sonora). [Yummi Sushi’s notice](https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts/yummi-sushi-llc-voluntarily-recalls-cucumber-products-because-possible-health-risk) mentions SunFed. The [gyro kit notice](https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts/resers-fine-foods-inc-recalls-select-lots-sprouts-farmers-market-gyro-family-kits-due-potential) describes cucumber in tzatziki. The documents support different claims. A person exploring the case should be able to see the precise difference in one tap.

Canada supplies a second test. Its [consumer advisory](https://recalls-rappels.canada.ca/en/alert-recall/sunfed-produce-llc-recalls-whole-fresh-american-cucumbers-due-salmonella) preceded a [food recall warning](https://recalls-rappels.canada.ca/en/alert-recall/sunfed-brand-field-cucumbers-and-slicer-cucumbers-recalled-due-salmonella). The warning's history records an additional product on 4 December and more precise distribution on 13 December. Two different products have the same produce code. Treating a shared code as proof of identity would erase exactly the change a shopper needed to see.

Use this as a **historical reconstruction** with links. The publisher's change log tells us about revisions. We do not possess a recording of every earlier page. For a UK test use the [FSA mustard alert, update 16](https://alerts.food.gov.uk/news-alerts/alert/FSA-AA-51-2024-UPDATE-16), which also refers to a separate alert series. Preserve both identities.

## Interaction details

### 1 · What changed?  `/incidents/[slug]` and `/explore/record/[id]`

On the existing page, leave official advice and products first. Add one compact row before the news, for example **4 Dec · Slicer cucumbers added** with **See all changes**. If an earlier version is unavailable say **History starts here**. Keep the current notice one tap away on every historical screen.

The full view compares meaningful fields such as products, lot codes, dates, advice and distribution. Label additions and removals in words. Show the source, date precision, and whether each entry comes from our own capture or the publisher's history. Make each comparison linkable. A correction to our own extraction gets its own label and audit trail.

Let researchers download an evidence bundle and ask questions such as “How often did this source add products after publication?” Publish the eligible population, missing history, exclusions and downloadable rows alongside each result. Avoid rankings based on raw counts. The time between two publications cannot tell us when a company learned of a problem.

### 2 · Who made it?  `/explore/products` and `/explore/organisations/[id]`

Start with a searchable list of products, brands, companies and sites. On a phone, show one product at a time with **Named in the notice**, **Related through this incident**, and **What we can't establish**. On a wide screen keep the list visible beside the evidence. Let someone move from a product to a dated site record and then to other documented products made there.

Every relationship needs a verb, source passage or field, dates and review status. Keep brand owner, grower, manufacturer, distributor, retailer and recalling firm distinct. A notice naming two products establishes co-mention. A manufacturing claim needs independent evidence. Never extend a recall to another product by association.

Start with exact source references. Test establishment joins against the [USDA inspection directory](https://ask.fsis.usda.gov/article/Where-can-I-find-information-about-a-USDA-inspected-establishment) and [FSA's England and Wales register](https://data.food.gov.uk/catalog/datasets/1e61736a-2a1a-4c6a-b8b1-e45912ebc8e3) within their actual categories and dates. Measure the share of notices with usable identifiers before committing to broad factory coverage. Keep fuzzy name suggestions in a private review queue. Show unknowns plainly and provide a correction route.

### 3 · Recall atlas  `/explore` and `/explore/cases/[id]`

Open Explore on a searchable index of cases, with filters for date, country, category and source. The desktop map and list select each other. On mobile, lead with a compressed map, then the case list. Offer an immediate list-only view. A case opens with **Map**, **Connections** and **Changes**. A date scrubber replays what was published. A list and previous/next controls offer the same route without a map or animation.

Distinguish the issuing country, named distribution and production origin. Never colour an entire country as affected because an agency there published a notice. Distinguish missing coverage from a covered source returning zero results. Show when each source last succeeded, partial runs and gaps. Retain filters, case and selected date in the URL. Keep global exploration independent of the shopper’s UK/US setting.

Use the site's Geist headings, cream and charcoal surfaces, marigold selection, descriptive links and flat rows. Reserve warning red for official warnings. Preserve keyboard focus, text alternatives, reduced motion and readable long names at 320px. Keep all atlas assets off the homepage.

## Private build programme · one coordinated release

Run the evidence work first and use fixtures to design all three experiences alongside it. The tracks below converge in a single launch rehearsal. None is a separately released product.

**Foundation · Capture now.** Start with the existing UK and US food imports. Baseline current records, then preserve subsequent revisions in private. Replay a scope expansion, resolution, repeated import, failed run, parser change and a reversion. A retry cannot duplicate an event. Every stored revision must be reproducible.

**Atlas work · Expand in parallel.** Build a reusable adapter test suite. Evaluate [Canada's catalogue](https://recalls-rappels.canada.ca/en), [Irish alerts](https://www.fsai.ie/news-and-alerts/latest-news/fsai-issues-precautionary-warning-for-consumers-wi), [Australian notices](https://www.foodstandards.gov.au/food-recalls/recall-alert/track-meals-pty-ltd-slow-cooked-australian-steak-200g) and [New Zealand's archive](https://www.mpi.govt.nz/food-safety-home/food-recalls-and-complaints/recalled-food-products) alongside other proposed markets. Check reuse rights, native language, multilingual duplicates, pagination, recall types and update frequency before onboarding. Precompute time buckets and country summaries from all qualified feeds. Launch new markets in Explore without expanding pack-check coverage.

**Directory work · Prove relationships.** Build organisation search, aliases, product profiles, register imports, a review queue and dated relationship trails. Use exact identifiers and issuer references before text candidates. Test a shared name, change of site operator, same product code with different dates and an appealing but unsupported supplier link. A reviewer must be able to split a mistaken merge and republish corrected relationships.

**Public record work · Make changes inspectable.** Build comparisons, downloadable datasets, source coverage and public correction pages. Give five people a phone and ask what changed in the Canadian warning on 4 December. Aim for four to identify the product and locate the primary source within a minute. Check that a journalist can reproduce every published aggregate from its export.

**Editorial and launch work · Tell the stories.** Produce the twelve investigations using the same tools available to the public. Have a second reader verify every relationship and identify the limits of each story. Run all sources privately across multiple refresh cycles, rehearse a source outage and restore from snapshots. Test mobile, assistive technology, deep links, query load and spend under a traffic spike. Keep the current recall service isolated and rehearse disabling Explore independently.

**Launch day** — Publish the three destinations, investigations, evidence bundles, methodology and source status together. Lead the announcement with a short journey from a familiar product to an unexpected connection and a dated change. Have a person responsible for corrections and feed reliability. If a source slips, replace it with another qualified source or narrow the stated geographic coverage. Preserve all three capabilities.

**How we’ll know it worked** — Watch the share of visits that move between views, time to reach a primary source, successful evidence exports, unsupported-link reports, corrections and per-feed freshness. Keep existing recall browsing speed and deterministic pack results as regression checks.

## Implementation notes

- **Capture.** The current importer patches records in `backend/incidents.ts:456–536`. Fork the observation before the unchanged shortcut. Record an idempotent event keyed by source, notice and run, including publication, source revision and observation times separately. Preserve date-only precision. Track coverage per run. Repeated identical observations can point at the same content. A sequence A → B → A is three states.
- **Evidence.** Store permitted snapshots by content hash in a dedicated private R2 prefix with its own lifecycle. Existing import objects are temporary (`docs/architecture.md:55`). Keep source payload hashes separate from normalized fields, parser versions and public diffs. The existing fingerprint includes derived data (`src/lib/incidents/fingerprint.ts:11–18`). Keep a citation and minimum permitted metadata where archiving or republication is restricted.
- **Publication.** Use a D1 outbox with the existing Queue. Publish version history only after the run is complete and evidence is available. Retry safely, surface gaps, and never let a failed history job stall current notices. Distinguish withdrawal from a missing page. Record source renames, deletions and corrections without erasing earlier evidence.
- **Relationships.** Start with indexed D1 records for notices, versions, events, cases, entities and evidence-backed links. Multiple notices may describe one case. A case link never joins product target groups. Keep the research country's identifier separate from the two-region checker contract (`src/lib/incidents/types.ts:17–24`). No new region, relationship or historical version participates in a pack verdict.
- **Delivery.** Reuse Next.js for pages and interactive controls, Workers for background work, cached summaries for public reads and static geography for the atlas. Keep a plain HTML list available. The proposed insertion point is `src/app`/incidents/[slug]`/page.tsx:99–109`. Show “last checked” from the ledger. Current scheduling is largely daily (`docs/architecture.md:63–69`), so faster updates are a separate source-by-source project.
- **Cost.** Use AI during development to build adapters, replay fixtures, parsers and interfaces. Production uses ordinary scheduled code and reviewed evidence. No model calls. Measure retrieval credits, archive growth, D1 reads/writes and human review time per source during private testing. Prefer direct feeds, cap paid fetches, deduplicate bytes and precompute map summaries. Expand only where the cost and evidence quality justify it.

**A useful internal test before launch** — Import the same warning twice, capture a changed product group, replay an older version, then correct the parser. A shopper should see just the genuine source changes, a researcher should be able to cite them, and the existing checker should behave exactly as before.
