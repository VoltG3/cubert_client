# Mission Category Completion Animations — Implementation Report

## Status

**Overall: PARTIAL.** The client implementation and automated verification are complete. Visual verification in a real browser was not performed, and Arena hit/player-defeat variants are verified with explicit fixtures only because live combat events are not available in the current game.

This report covers the category-specific animation follow-up to `HUD_DYNAMIC_MISSION_TRACKER_IMPLEMENTATION_REPORT.md`. Earlier project reports were preserved.

## Changed files

- `src/game/ui/RewardNotification.jsx` — shared notification panel, four category animations, milestone presentation, and unchanged ordinary pickup presentation.
- `src/game/ui/rewardQueue.js` — stable priority/category ordering and duplicate-ID filtering for queued notifications.
- `src/game/ui/HUD.jsx` — connects the existing HUD to the reward notification queue without replacing the existing toast pipeline.
- `src/game/ui/MissionTracker.jsx` and `src/game/ui/missionTracker.js` — fixed category slots, category-key selection, and in-slot completion text.
- `src/BubbleRunner.js` — builds notification items only from confirmed API results, plays existing audio on display, deduplicates effects, and discards late results after an account switch.
- `src/game/ui/RewardNotification.test.jsx`, `src/game/ui/rewardQueue.test.js`, `src/game/ui/GameUI.test.jsx`, and `src/BubbleRunner.test.js` — animation, queue, HUD-slot, replay, hydration, and lifecycle regressions.
- API `../cuberts_api/services/missionService.js` — adds authoritative completion display fields to the existing reward response.
- API `../cuberts_api/test/missions.test.js` — asserts response IDs and category/title/tier/target/reward metadata.

## Authoritative data and event contract

Completion notifications are created only from the non-duplicate response to the existing authenticated `POST /api/missions/events` request. The API derives the completion ID from the inserted `mission_reward_history.id`, and reads the category and display values from the same locked `mission_categories` / `mission_definitions` records used for the reward. The additive reward fields are `completionId` (a decimal ID string), `categoryKey`, `title`, `eventType`, `targetValue`, `tier`, `missionKey`, and `rewardCoins`; no endpoint or database schema was added or changed.

The exact category mapping used by the client is:

| Category key | Display name | Event key | Metric |
|---|---|---|---|
| `distance` | Distance Runner | `run_distance_m` | distance in meters |
| `orbs` | Orb Collector | `orb_collected` | collected orb count |
| `hits` | Arena Fighter | `arena_hit_confirmed` | confirmed hit count |
| `player_hunter` | Player Hunter | `arena_player_defeated` | confirmed player defeats |

Representative response reward entries below use **synthetic completion IDs**; values are the current mission-definition values, not client-side estimates:

```json
[
  { "completionId": "synthetic-history-3101", "missionKey": "dist", "categoryKey": "distance", "title": "Distance Runner", "eventType": "run_distance_m", "targetValue": 300, "tier": 1, "rewardCoins": 10 },
  { "completionId": "synthetic-history-3102", "missionKey": "orbs", "categoryKey": "orbs", "title": "Orb Collector", "eventType": "orb_collected", "targetValue": 15, "tier": 1, "rewardCoins": 10 },
  { "completionId": "synthetic-history-3103", "missionKey": "hits", "categoryKey": "hits", "title": "Arena Fighter", "eventType": "arena_hit_confirmed", "targetValue": 20, "tier": 1, "rewardCoins": 10 },
  { "completionId": "synthetic-history-3104", "missionKey": "pk", "categoryKey": "player_hunter", "title": "Player Hunter", "eventType": "arena_player_defeated", "targetValue": 1, "tier": 1, "rewardCoins": 10 }
]
```

The client uses these response fields for title, tier, target, category, completion identity, and awarded amount. It does not derive completion from HUD progress, add wallet balance, or issue rewards from animation callbacks. Historical `/api/missions` hydration is display state only and does not enqueue celebrations. Older responses without the additive fields use the response’s matching mission snapshot for display when available; reward amount still comes from the confirmed reward entry.

Run milestones remain a distinct notification kind sourced from `distanceRewardCoins`, `distanceMilestones`, and `distanceRewardTargetMeters`. They are not represented as a `distance` category mission. A confirmed ordinary orb pickup remains a separate `🦆 +1 duckcoin` notification and is only presented after the existing event response is accepted.

## Presentation, queue, and lifecycle

- Panel: centered in the game stage, `top: 10px`, `width: min(320px, calc(100vw - 24px))`, `min-height: 124px`, `rgba(7, 10, 25, .92)` background, 1px neon outline, 5px radius, and `pointer-events: none`; the inner content area has a 103px minimum height. It is absolutely positioned and causes no layout reflow.
- Every category uses the shared opacity/scale entrance (`360ms`, scale `.85 → 1.05 → 1`) and final `280ms` fade. The panel duration is `2500ms` for Distance Runner, `3000ms` for Orb Collector, `3000ms` for Arena Fighter, and `3500ms` for Player Hunter.
- Distance Runner uses `#00FFFF`, a short cyan track, and a small duck silhouette with fading trails; the completed target uses the shared HUD formatter. Orb Collector uses `#00FFBB` and five outlined decorative orbs moving inward. Arena Fighter uses `#FF8800` with pink accents, a diamond, and two local expanding rings. Player Hunter uses `#BB44FF` with pink accents, assembling particles, a crown, and a soft ring. Decorations are CSS/SVG-only and confined to the panel.
- The actual mission name, Roman-numeral tier, completed target, and actual gold (`#FFD700`) reward are readable text. Unknown category keys safely render `MISSION COMPLETE` with the supplied mission details.
- The visual target/reward reveal follows each category’s decorative sequence (distance track, orb convergence, hit rings, or crown/ring); the heading and mission identity appear on entry, and reduced-motion mode presents all details immediately.
- The queue orders mission completions before milestones and pickups, sorts simultaneous completions by the defined category order, preserves an active mission at the head, and rejects duplicate IDs. Completion effects use the stable server completion ID; an older API compatibility fallback uses the mission key plus completion sequence/revision. Initial hydration does not enqueue rewards.
- Existing `GameEngine.playSound` / `GameAudio` are reused: `win` for displayed mission/milestone notifications and `coin` for ordinary pickups. A displayed-ID set prevents duplicate sounds; the existing audio service honors mute and browser audio-unlock restrictions. The sound is never used to change wallet or mission state.
- The status panel uses `role="status"`, `aria-live="polite"`, and `aria-atomic="true"`. Under `prefers-reduced-motion`, movement, particles, and scale animation are removed; the readable panel remains with a gentle fade. Timers clear on replacement/unmount, notification state and sound IDs reset on account change, and late responses from the previous account are ignored.
- Four mission slots remain in fixed `distance`, `orbs`, `hits`, `player_hunter` order with a 25px minimum height. A completion replaces its slot’s progress text with the completion label/reward; other slots do not move. The overlay has no pointer interception.

Distance formatting uses `formatDistance` from `missionTracker.js`, with no locale grouping: `0 → 0m`, `201 → 201m`, `999 → 999m`, `1000 → 1,000km`, `1201 → 1,201km`, and `12540 → 12,540km`.

## Acceptance results

| # | Result | Evidence |
|---|---|---|
| 1 | PASS | `RewardNotification.test.jsx` and `test/missions.test.js` cover all four exact category keys and use the response’s actual title, tier, target, and reward fields. Distance targets use the shared formatter. |
| 2 | PASS | `RewardNotification.test.jsx` asserts the ordinary pickup remains `🦆 +1 duckcoin`. |
| 3 | PASS | Run milestone and mission use separate queue kinds, IDs, headings, and payload fields; unit and `BubbleRunner.test.js` coverage exercises both paths. |
| 4 | PASS | `rewardQueue.test.js` verifies deterministic category ordering, mission priority, active-completion preservation, and duplicate filtering. |
| 5 | PASS | API duplicate-event coverage, stable completion IDs, queue duplicate tests, reconnect coverage, and display-ID sound deduplication pass. |
| 6 | PASS | `BubbleRunner.test.js` verifies a completed historical mission in the initial snapshot produces no celebration or win sound. |
| 7 | PASS | `RewardNotification.test.jsx` verifies unknown categories use the generic mission panel without crashing. |
| 8 | PASS | Reduced-motion CSS and timer tests pass; existing `GameAudio.test.js` verifies mute behavior through the reused audio service. |
| 9 | PASS | `GameUI.test.jsx` checks all four slot identities/heights before, during, and after an overlay; component tests assert `pointer-events: none`. |
| 10 | NOT RUN | Timer cleanup, responsive width rules, and long-text CSS assertions are automated, but visual readability at real viewport sizes was not inspected in a browser. |
| 11 | PASS | Full client and API suites pass; existing mission, wallet, shop, and shared-world tests are included. |
| 12 | PASS | Full client tests and production build pass. Real-browser verification was not performed; see limitations below. |

## Commands and actual results

- `npm test -- --runInBand` — **PASS**, 12 suites and 102 tests passed; Jest emitted only the existing Node `punycode` deprecation warning.
- `npm run build` — **PASS**, Webpack `5.113.0` production compilation succeeded (`14898 ms`).
- API `npm test -- --test-concurrency=1` — **PASS**, 13 tests passed, 0 failed or skipped; includes MySQL-backed mission response assertions.
- Focused client command `npm test -- --runInBand src/game/ui/RewardNotification.test.jsx src/game/ui/rewardQueue.test.js src/game/ui/GameUI.test.jsx src/BubbleRunner.test.js` — **PASS**, 4 suites and 40 tests passed at that point; the final full client run also covers the subsequently added regressions.
- `git diff --check` — **PASS** in both `cuberts_client` and `cuberts_api`.

## Limitations and visual verification

- No browser session or screenshot capture was available, so no before/after screenshots are included and real viewport, header overlap, animation timing, and contrast were not visually confirmed.
- Arena hit and Player Hunter presentations are covered with explicit category/payload fixtures. The API currently marks combat mission categories unavailable, and no live combat source emits these events; the implementation does not fabricate runtime combat events.
- This change adds no database migration, table, reward endpoint, reward amount, or wallet behavior. Existing server authority remains the source for mission completion and balances.