# Compact Prototype HUD and Dynamic Mission Tracker

## Status

**PARTIAL** — the compact HUD, authoritative mission presentation, server-derived distance rewards, tests, and client build are implemented. No real-browser screenshot/manual layout check was performed, and runtime Arena hit/defeat events remain unavailable; those limitations are called out below.

## Changed files

### Client

- `src/game/ui/HUD.jsx` — compact left-anchored HUD, wallet/SAVE row, health bar, formatted run distance, and reusable mission tracker.
- `src/game/ui/MissionTracker.jsx` — accessible progress rows, completion styling, reduced-motion handling, and reward accents.
- `src/game/ui/missionTracker.js` — pure distance formatter and server-state mission row selector.
- `src/game/ui/StationPanel.jsx` — displays authoritative category tiers, current/completed states and historical rewards.
- `src/game/ui/index.js` — exports `MissionTracker`.
- `src/BubbleRunner.js` — connects authenticated mission snapshots and confirmed event results to the HUD/wallet; rejects stale snapshots and deduplicates completion feedback.
- `src/game/core/GameEngine.js` — leaves wallet credits and orb feedback to server-confirmed results while keeping distance/orb state publication.
- `src/game/ui/GameUI.test.jsx`, `src/game/ui/missionTracker.test.js`, `src/BubbleRunner.test.js`, `src/game/core/GameEngine.test.js` — layout, formatting, visibility, completion, reconnect, health, save, and wallet regressions.
- `HUD_DYNAMIC_MISSION_TRACKER_IMPLEMENTATION_REPORT.md` — this report.

### API

- `services/missionService.js` — shares the existing 300-meter/10-coin recurring distance rule between reward calculation and the authenticated response; adds additive response metadata and bounded retry for transient MySQL lock errors.
- `test/missions.test.js` — verifies the distance metadata/rewards, deduplication, server event fixtures, and mission availability.
- `scripts/migrate.js`, `migrations/008-mission-categories.sql`, `migrations/009-legacy-progress-completions.sql` — the separate category-progression task's schema, data migration and recovery support.

## Authoritative data and event contracts

- `GET /api/missions` remains the authenticated source for `balance`, active mission definitions/progress/availability, `distanceReward: { intervalMeters, rewardCoins }`, `stateRevision` (the latest per-user `mission_event_receipts.id`) and category/tier snapshots. `data` remains present but now contains 40 tier definitions rather than four repeatable missions.
- Existing authenticated run-session and mission-event routes remain the source of run progress and rewards. Confirmed event responses now also include `distanceRewardCoins`, `distanceMilestones`, and `distanceRewardTargetMeters`; no client-supplied reward amount is used.
- Shared-world pickup continues through the existing `world:orb:collect` Socket.IO contract and the server's `missionService.applyVerifiedEvent` result. Duplicate pickup responses refresh state without replaying reward effects.
- `BubbleRunner` displays `missionState.balance` in both the HUD and shop. Wallet changes are applied from the authenticated mission/purchase response, not from local engine coin increments.
- Smooth run distance comes from `GameEngine`'s existing `distance` snapshot (`runDistancePixels / 10`, published at its existing bounded cadence); health/max-health remain engine state. Persistent mission progress is never reset on a scene transition; per-run distance remains separate.
- The distance category contains ten one-time cumulative tiers; its first tier is `300m`/`10` coins and the second is `600m`/`11` coins. It is independent of the separate recurring run wallet milestone (`300m`/`10` coins). All tier values and progress come from the API; historical completion records retain their actual historical rewards.

## Layout and behavior

- HUD position: `top: 10px`, `left: 10px`; width `min(232px, calc(100vw - 20px))`; scrollable max-height `calc(100% - 82px)`. It has no opaque card background.
- Wallet and native keyboard-accessible `SAVE` button share one flex row. Health bar is `8px` high, full width, with the existing red-to-green gradient and a clamped `0–100%` fill. Health and run distance are on a space-between row; the distance and scene label are absent outside the run HUD.
- Mission rows are ordered with the recurring distance milestone first, then in the API's stable order. Their tracks are `4px` high with cyan fill, subdued dark background, readable labels, and gold reward text. Progress bars expose `role="progressbar"` and values; movement is not announced through a live region. Width transitions are disabled for `prefers-reduced-motion`.
- Distance uses one formatter for the HUD and distance missions: `0 → 0m`, `201 → 201m`, `999 → 999m`, `1000 → 1,000km`, `1201 → 1,201km`, `12540 → 12,540km`.
- In Bubble Run, milestone progress is `distance % interval`; the target is the next interval. For the configured `300m` interval, `201m` is `201/300` toward `300m`, while `301m` is `1/300` toward `600m`. A confirmed milestone temporarily shows the last reward/target reached; it then returns to current remainder/next target.
- Mission rows require an active definition, `available === true`, and positive progress or a just-confirmed completion. All tiers confirmed in one event show full bars for `1.2s`; after that the current tier uses the authoritative cumulative count. Several rewards in one response aggregate into one win sound/toast. Hydration/reconnect does not replay effects; a late confirmed response still announces new rewards without replacing a newer snapshot.
- The existing HUD's `🦆` text marker is reused for coin/reward accents. No separate duckcoin image asset was found in the repository; the game art itself was not replaced.

## Database/API compatibility

- **Schema changes:** migrations `008` and `009` from the category-progression task add category/progress/completion data and link definitions to tiers; there is no HUD-specific award table or endpoint.
- **Response changes:** `distanceReward`, `stateRevision`, category/tier state and per-event distance reward metadata are provided by existing authenticated endpoints. The prior flat `data` field is retained but its repeatable-mission semantics changed; old clients that assume exactly four missions require updating.
- The service retries only `ER_LOCK_DEADLOCK` and `ER_LOCK_WAIT_TIMEOUT`, at most twice after the initial transaction attempt, with short backoff. Other errors retain existing failure behavior.

## Verification commands and results

- Client tests: `cd /home/l470/Projects/cuberts/cuberts_client && npm test -- --runInBand` — **PASS**, 10 suites, 89 tests.
- Client production build: `cd /home/l470/Projects/cuberts/cuberts_client && npm run build` — **PASS**, webpack production compilation succeeded.
- API tests: `cd /home/l470/Projects/cuberts/cuberts_api && npm test -- --test-concurrency=1` — **PASS**, 13 tests, including live MySQL/API mission and shared-world tests.
- Diff whitespace checks: `git diff --check` in both client and API repositories — **PASS**.
- Targeted HUD, selector and integration tests: `npm test -- --runInBand src/BubbleRunner.test.js src/game/ui/missionTracker.test.js src/game/ui/GameUI.test.jsx` — **PASS**, 3 suites, 42 tests.
- A non-fatal Node `punycode` deprecation warning appeared during client tests.

## Acceptance matrix

| # | Status | Evidence / limitation |
|---|---|---|
| 1 | **PASS** | `GameUI.test.jsx` checks 10px left/top anchoring, 232px responsive width, same-row wallet/SAVE, 8px health bar, opposite-edge HP/distance row, and absence of HUD scene/`DISTANCE` text. Browser screenshot was not captured. |
| 2 | **PASS** | Health tests cover `0`, `50`, `100`, over-maximum clamping, and `0/140`; SAVE remains a native button and its save flow is covered in `BubbleRunner.test.js`. |
| 3 | **PASS** | `missionTracker.test.js` asserts all six required formatter examples. |
| 4 | **PASS** | Selector tests cover entry, `201m`, and `301m`; API tests assert configured `300m`/`10` reward semantics and actual crossing reward/target. |
| 5 | **PASS** | API tests cover orb event progress and duplicates; selector/UI tests render the first positive server progress and hide untouched missions. Shared-world pickup tests cover reservation/idempotency. |
| 6 | **PASS** | Legitimate `applyVerifiedEvent` hit/defeat fixtures verify mission progress/rewards, and UI tests confirm unavailable definitions stay hidden. **Runtime Arena combat is not implemented/available**, so no live combat event was exercised. |
| 7 | **PASS** | Concurrent mission rows, distinct distance rewards, stable order, and a generic future mission type are covered by selector/UI tests. |
| 8 | **PASS** | `BubbleRunner.test.js` checks server wallet update, full completion row, one win effect/reward toast, no replay after reconnect, a delayed confirmed response without stale wallet overwrite, and the `1.2s` reset; selectors cover multiple completed tiers. API tests verify duplicate event state/balance. |
| 9 | **PASS** | Persistent database progress and reconnect refresh are covered; client retains mission state on scene transitions and the engine exposes distance only while in Bubble Run. A manual browser reload was not separately performed. |
| 10 | **NOT RUN** | Responsive width, large balance, long labels, and reduced-motion CSS are asserted in JSDOM. Real small-viewport rendering and visual overlap with header/canvas controls were not browser-verified. |
| 11 | **PASS** | Full client/API suites and production build passed; existing shop, mission modal, shared-world, save, and wallet tests remain green. |
| 12 | **NOT RUN** | No browser capture/manual visual inspection was performed during this session; no before/after screenshots are included. |

## Remaining limitations

- Arena hit/defeat missions are currently marked unavailable by the API, and there is no runtime authoritative combat event path. Their display remains hidden until server definitions/events make them available; the fixture tests are not evidence of live combat.
- No real-browser screenshot/layout inspection was performed. JSDOM/CSS tests validate component contracts but cannot establish rendered pixel overlap at actual viewport sizes.
- The repository has no dedicated duckcoin image asset; the current HUD glyph is retained as a fallback.
- Shared-world progress/rewards retain their existing server-side limitations (including the current world/pickup persistence model); this HUD work does not change those contracts.