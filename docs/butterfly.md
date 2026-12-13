# The Butterfly Effect

Start at `/play`. The island opens at 08:00. Tap the factory for a cutaway, inspect a sample pack and select the depot to follow a van. The first report pauses time at 09:14. The timeline supports the keyboard, touch and mouse. At 16:00 you can compare the result with another response to the same incident.

![Island and response controls](images/butterfly.png)

Earn one star by tracing deliveries and a second by completing the targeted hold, household notice and any updates. For the third, complete both objectives with at least 90 points and no unrelated holds. Change the first decision to compare your score or select **Next incident** to play another scenario in Sandbox.

## What the game teaches

A production run can cross several labels. Pulling one brand can miss other packs from the same run and hold unrelated stock. The line log gives a clue, dispatch records identify the lots, and a matching exercise asks the player to apply those records. A shop hold affects unsold stock. A notice can reach people who already bought a pack. Some incidents have a second bulletin.

A daily scenario derives from the UTC date. Sandbox lets players vary the seed, product, incident, turnover, traceability, lots and labels. Archives reads the same 12 investigations and primary links as Explore. Try `/play?case=waffles`. The evidence viewer presents the published sequence separately from the fictional exercise.

All game quantities, probabilities, timelines, operations and scores are invented for learning. The game makes no predictions about health or the effect of any real recall. It does not update the recall database or take part in product matching.

## Simulation and saves

- The worker computes 481 frames from 10,000 pack records. The buildings group 50 growers, 20 plants, 100 shops and 1,000 households into representative locations. Each van represents a series of loads scheduled on the same route.
- The score rounds the percentage of affected packs intercepted or matched at home, less 30 times the fraction of all stock held unnecessarily. A household match counts once. Markers identify neighbourhoods with outstanding packs. Purple rings compare their counts with the previous timeline at the same minute.
- Play happens in the browser. No inference, account, server-side simulation or live crawling is needed. A worker failure falls back to local computation. A WebGL failure switches to the SVG map. Reduced motion disables autoplay and camera easing. Hiding the tab pauses the clock.
- IndexedDB stores the most recent playable shift and minute on this origin. A new decision replaces the previous save. Share a link to keep a separate run. Comparison overlays last for the session.
- The `#replay=` fragment encodes a versioned configuration and ordered decisions. The decoder limits size and validates settings, prerequisites and timing. The receiving device recomputes the outcome. Keep the v1 rules stable when changing the model, or introduce a new version.

## Build and verification

`pnpm dev` and `pnpm build` generate `public/play`. During game development rerun `pnpm build:play` after edits. The bundle has a 3 MB gzip budget. Three.js loads only inside the game.

- Run `pnpm exec vitest run tests/butterfly.test.ts` for model, branching and replay tests.
- Run `pnpm build` followed by `PLAYWRIGHT_PRODUCTION=1 pnpm exec playwright test butterfly --config=playwright.fixture.config.ts` for desktop and mobile scenarios.
- For an isolated Cloudflare preview, run `pnpm build:play` and `pnpm exec wrangler dev --local --config play/wrangler.jsonc`. This serves only `build/butterfly`, with links back to Eat or Yeet. The optional static hosting configuration is separate from the backend Worker and needs no bindings or API keys.
