# Mission Categories and Progression

## Status

**PARTIAL** — cumulative category tiers, server transactions and client presentation are implemented and tested. Real-browser visual verification was not performed, and Arena combat remains unavailable.

## Files

- API: `migrations/008-mission-categories.sql`, `migrations/009-legacy-progress-completions.sql`, `scripts/migrate.js`, `services/missionService.js`, `test/missions.test.js`.
- Client: `src/game/ui/StationPanel.jsx`, `src/game/ui/missionTracker.js`, `src/game/ui/MissionTracker.jsx`, `src/game/ui/GameUI.test.jsx`, `src/game/ui/missionTracker.test.js`, `src/BubbleRunner.js`, `src/BubbleRunner.test.js`.
- Documentation: `GAME_MIGRATION.md`, `HUD_DYNAMIC_MISSION_TRACKER_IMPLEMENTATION_REPORT.md`, this report. Existing uncommitted multiplayer and HUD changes were retained.

## Data and contracts

Four active categories each contain ten non-repeatable cumulative tiers: Distance Runner, Orb Collector, Arena Fighter, and Player Hunter. Mission definitions and thresholds are stored in MySQL. The existing authenticated `GET /api/missions` and existing event responses expose `categories` and retain `data` as a flat tier list; this is a semantic change for older clients expecting exactly four repeatable missions. There is no separate display reward endpoint.

Run distance and orb events use existing run-session or shared-world verification and receipt identities; Arena events are accepted only from the trusted server service, not the public event route. Each accepted event locks the wallet and category progress and atomically records unique tier completions, reward history, and wallet credit. One event can complete several tiers. Replayed events do not re-award them. Independent recurring 300 m/10 coin and per-orb coin awards are retained; neither is a mission tier.

The original first-tier definition IDs and historical reward rows are retained. Historical cumulative progress derives from the greater of legacy completion count and reward-history count, multiplied by the legacy first threshold, plus the old remainder; event receipts are not added a second time. Proven historical first-tier completions retain their actual award. A `legacy_progress` completion with no history is marked completed without crediting coins and shown with an unknown historic reward. Other reached tiers are awarded only on the next verified event in that category. Wallets and old progress rows are not rewritten during migration.

The modal provides an active-tier overview and category buttons with ten tier cards, completion stamps, locked/unavailable states and accessible progress. HUD shows the server-backed active tiers and briefly displays all confirmed completions; it uses separate per-run milestone information and does not invent Arena progress. Reduced-motion styling is retained.

## Verification

- `node scripts/migrate.js` — migrations `008` and `009` applied; subsequent reruns complete without adding duplicates. Live category query: 4 categories, 10 tiers each. At inspection: 3 wallets (sum `3339`), 47 history rows, 5 `legacy_history` and 9 `verified_event` completion rows; values may change with gameplay.
- Backup before migration: `/tmp/junie-session-261123-194412-3ldi/cubert-before-mission-categories.sql`, SHA-256 `9bd7d3d435f4b73b5617c57a84fbf485699913e0351c4b641340f4e267687318`. This temporary directory is not durable backup storage.
- API `npm test -- --test-concurrency=1`: **PASS**, 13 tests; test output also included `Room session cleanup error: Pool is closed` during shutdown. Mission tests cover threshold crossings, replay, concurrent events, multiple tiers, rollback and legacy migration.
- Client `npm test -- --runInBand`: **PASS**, 10 suites, 89 tests. Targeted integration/UI/selector tests: **PASS**, 3 suites, 42 tests. Node reported a `punycode` deprecation warning.
- Client `npm run build`: **PASS**. `git diff --check` in both repositories: **PASS**.
- Browser screenshots, real multiplayer visual verification and real Arena combat: **NOT RUN**; Arena runtime events are not implemented. Shared-world pickup proximity relies on client-reported position, and in-memory world state does not survive server restart.