# Prototype Parity Audit

**Audit date:** 2026-11-23  
**Scope:** Current `cubert_client`, `cubert_api`, and the live MySQL `cubert` schema, compared with `/home/l470/Downloads/cuberts/Bubble.Runner_.Duck.Lobby.9.html` and the object/sound inventory in `Cubert_Implement_Database_Migrations_JetBrains_AI.md`.

## Evidence and limitations

- The authoritative prototype was found at `/home/l470/Downloads/cuberts/Bubble.Runner_.Duck.Lobby.9.html` and inspected directly. `src/game/BubbleRunner.html` is a compact, older snapshot; its 50/50 run generator differs from the original's weighted 18/12/12/10/10/14/12/12 pattern table.
- Current client behavior was checked in `src/game/core/GameEngine.js`, `src/game/core/GameEquipment.js`, `src/game/core/GameAudio.js`, `src/game/services/`, and `src/game/data/`. Current API and database state were checked in `cubert_api/routes/`, `cubert_api/migrations/`, and the live MySQL `information_schema`.
- Status describes the current implementation after catalog/profile integration: `Present` means supported, `Changed` means supported with a documented difference or only partial parity, `Catalogued / runtime pending` means stored in DB/API but not implemented by the React runtime, `Missing` means no corresponding implementation was found, and `Unknown` means the available evidence cannot establish parity.

The original and checked-in HTML agree on the static lobby/arena platforms and station coordinates, but differ in run generation: the original `gen()` selects small red 18%, tall orange 12%, wide red 12%, falling purple 10%, gray saw 10%, stairs 14%, elevated platform 12%, and triple platforms 12%. The React game and compact checked-in snapshot currently generate only low/tall spikes with a 50/50 choice. These eight weighted patterns are seeded as inactive configuration; the live generator is not changed pending owner confirmation.

## Database and catalog findings

The live database is `cubert` (MySQL 8.0.43). Existing `weapons` and `hats` tables remain the source of their catalog data; the existing three weapon-sound rows were renamed in place to the canonical `swing`, `shoot`, and `big` keys so weapon foreign-key IDs remain unchanged. The `sounds` table now contains all 13 prototype effect recipes, and catalog reads expose those recipes plus the separate background music sequence.

New schema includes nine object categories, 26 object definitions, three levels,
27 static placements, eight inactive generation patterns, and a
`player_profiles` row for each existing account. Mission migrations add four
definitions, per-player progress, run sessions, idempotent event receipts and
reward history. Migration `007` adds a separate server wallet and owned-item
ledger; legacy balances/inventories are preserved but not imported as trusted.
`schema_migrations` and `seed_runs` record applied migration/seed filenames.
Missing combat, hazard, and collectible mechanics remain runtime follow-up work.

### Live MySQL evidence (2026-11-23)

The verified pre-change counts were `users=3`, `player_progress=3`, `weapons=21`, `hats=10`, and `sounds=3`. After migrations `006` and `007`, the live schema has 21 tables and 143 rows:

| Table | Rows |
|---|---:|
| `game_levels` | 3 |
| `game_object_definitions` | 26 |
| `generation_patterns` | 8 |
| `hats` | 10 |
| `level_object_placements` | 27 |
| `mission_definitions` | 4 |
| `mission_event_receipts` | 0 |
| `mission_reward_history` | 0 |
| `mission_run_sessions` | 0 |
| `music_sequences` | 1 |
| `object_categories` | 9 |
| `player_mission_progress` | 0 |
| `player_owned_items` | 0 |
| `player_profiles` | 3 |
| `player_progress` | 3 |
| `player_wallets` | 3 |
| `schema_migrations` | 7 |
| `seed_runs` | 2 |
| `sounds` | 13 |
| `users` | 3 |
| `weapons` | 21 |

The new three `player_wallets` rows total 0; existing `player_progress.coins`
remain unchanged with a legacy sum of 441, and all three legacy inventory JSON
values were retained. No legacy balances or inventory were imported into the
trusted wallet/ownership ledger. Player mission, run, event, reward, and owned
item rows are currently 0 because the live accounts have not completed a mission
or purchase. The added nullable sound columns are `recipe_json JSON` and
`duration_ms INT`. All 13 active sound rows have a non-null recipe; their keys
are `big`, `buy`, `chat`, `click`, `coin`, `err`, `hit`, `hurt`, `jump`, `kill`,
`shoot`, `swing`, and `win`. All 21 weapons retain a non-null sound foreign key.
All 26 requested object keys exist. The Bubble Run patterns sum to 100 and
`active=0`; independent orb spawn chance is stored as `0.55` in the run level
settings. Lobby/arena placements are 14/13.

Migrations `003`–`005` have matching `.down.sql` files; migrations
`006-missions.sql` and `007-server-wallet.sql` intentionally have no automatic
down scripts because dropping them would destroy mission rewards, wallet
balances, or item ownership. Seeds are `001-game-catalog.sql` and
`002-sound-catalog.sql`. Before the initial catalog migration, a verified
`mysqldump --single-transaction --no-tablespaces --routines --triggers`
completed with exit code 0; backup:
`/tmp/junie-session-261123-194412-3ldi/cubert-before-db-migrations.sql`
(12,176 bytes). Before the mission/wallet migrations, a second verified backup
was created at `/tmp/junie-session-261123-194412-3ldi/cubert-before-missions.sql`
(40,742 bytes). The initial SQL seed parser issue and its regression test are
documented in the previous migration notes. `npm run db:migrate` was run twice
after `006` and `007`; both runs completed without duplicate rows. To fully
reverse mission/wallet data, restore the pre-mission backup; do not drop those
tables without an explicit data-retention decision.

Live HTTP checks returned 200 for weapons (21), hats (10), sounds (13), objects
(9 categories/26 definitions), levels (lobby 14 placements, arena 13, run 0),
and generation patterns (8, all inactive); unauthenticated profile and mission
reads returned 401. API integration tests exercised authenticated mission
reads, distance/orb events, replay and duplicate-pickup protection, wallet
rewards, purchase transactions, and server-only arena progress.

## Object and behavior parity

| Prototype type | Status | Current implementation and evidence |
|---|---|---|
| `player_duck` | Changed | `GameEngine.drawPlayer` and `drawRemotePlayers` render 20×20 squares and 4×4 eyes; the React renderer preserves its longer triangular beak although the original square-duck renderer has none. Local and remote body colors now come from the authenticated persisted profile, with cyan/magenta fallbacks; local weapon and hat overlays remain. The React renderer still does not display remote hats/weapons. |
| `player_trail` | Present | `GameEngine.update` retains at most 10 fading samples while moving/jumping; `drawPlayer` draws cyan 20×20 afterimages and expired samples are removed. This phase does not add remote-player trail data. |
| `platform_solid_block` | Present | `data/maps.js` defines solid staircase blocks; `drawPlatforms` renders blue blocks with cyan top edges and collision uses these definitions. |
| `platform_thin` | Changed | Original static platforms are stored as placements with source `t`, width, and 12px height; source `t` is height above the ground baseline, stored in placement properties while `y` remains null. Original gold-orb reward/60-frame respawn metadata is stored, but React does not yet spawn those orbs. |
| `stairs_up` | Changed | Static lobby/arena steps are stored as placements; original Bubble Run stair patterns are catalogued but inactive. React run generation does not create stairs. |
| `stairs_down` | Changed | Static descending steps are stored as placements; original Bubble Run stair patterns are catalogued but inactive. |
| `hazard_spike_small_red` | Present | Run spikes are 24px wide, 18px high, red `#f05`, and deal 25 damage. |
| `hazard_spike_tall_orange` | Present | Tall spikes are 24×44, `#f90`, and deal 30 damage. The existing 50/50 choice between 18px and 44px obstacles is preserved; it is not the prototype's weighted 18%/12% distribution. |
| `hazard_spike_wide_red` | Catalogued / runtime pending | Definition records original 120×18 geometry, 12px peak spacing, and 25 damage; React does not generate or render it. |
| `hazard_spike_elevated_red` | Catalogued / runtime pending | Definition and inactive pattern preserve 24×18 geometry, 48/72 height options, and the original 50% spike chance; React does not implement it. |
| `hazard_falling_purple` | Catalogued / runtime pending | Definition and inactive pattern preserve 20×26 size, purple `#c4f`, -60 initial Y, 260px trigger distance, 0.5 gravity, and 25 damage; React does not implement it. |
| `hazard_saw_gray` | Catalogued / runtime pending | Definition and inactive pattern preserve 28×28 size, `#bbb`, -3.5 horizontal movement, and 30 damage; React does not implement it. |
| `orb_cyan` | Present | Bubble Run creates cyan radius-8 orbs; collection adds one coin and increments orb progress. Height is fixed after spawn rather than oscillating. |
| `orb_gold_platform` | Catalogued / runtime pending | Definitions/placement metadata preserve +2 coins and 60-frame respawn; React does not yet spawn the platform orbs. |
| `enemy_bot_red` | Catalogued / runtime pending | Definition preserves original 40 HP, chase/jump values, and 8 contact damage; React has no bot or `/spawn` implementation. |
| `projectile_normal` | Catalogued / runtime pending | Definition records the original radius 4 and 80-frame lifetime; React has no weapon attack/projectile simulation. |
| `projectile_big` | Catalogued / runtime pending | Definition records the original radius 9 and 80-frame lifetime; React has no weapon attack/projectile simulation. |
| `particle_burst` | Catalogued / runtime pending | Definition records 3px particles, ±4 velocity range, and 0.03 life decay; React has no burst simulation. |
| `station_hat_shop` | Present | `data/stations.js` defines the lobby station at x=350; E interaction opens the reusable shop modal. |
| `station_weapon_shop` | Present | The station is at x=800 and opens the weapon shop. |
| `station_missions` | Present | The station is at x=1250 and opens the mission panel. |
| `station_arena` | Present | The station is at x=1750 and enters the arena scene; multiplayer combat is not implemented. |
| `station_bubble_run` | Present | The station is at x=2100 and enters the Bubble Run scene. |
| `background_stars` | Changed | React uses 70 stars and 0.05 parallax; catalog JSON preserves the original 50 stars and 0.1 parallax values. |
| `background_bubbles` | Present | 18 animated outlined bubbles use the 0.4 camera parallax factor. |
| `ground_line` | Present | The ground is at viewport height minus 60; its line is cyan outside the arena and pink in the arena. |
| `hat_*` | Changed | The 10 original IDs/prices are in the database catalog. Rendering is by emoji in `GameEquipment`, not the original per-hat procedural geometry/animations. |
| `weapon_*` | Changed | The 21 original IDs, final prices, combat parameters, and default sound mappings are catalogued; the shop shows API data. Weapon attack mechanics are not implemented. |
| `mission_*` | Changed | Four repeatable definitions and persistent progress/reward records are stored in MySQL. Run-distance/orb events are sequence-checked and credited transactionally; arena hit/kill objectives stay unavailable until server-authoritative combat exists. |

Static scene data remains in `src/game/data/maps.js`. The authoritative original HTML and React maps agree on the lobby placements at x=450/1420/1600 and the arena platforms; the audit records the original vertical `t` convention rather than replacing the current layout. Run generation currently creates only the two narrow spike heights and cyan orbs, with the current 50/50 distribution intentionally unchanged.

## Synthesized sound parity

The authoritative HTML defines all 13 SFX recipes in `SFX` (`/home/l470/Downloads/cuberts/Bubble.Runner_.Duck.Lobby.9.html:63–71`). All are seeded as machine-readable JSON and returned by `/api/catalog/sounds`; `AudioCatalogService` caches and loads them into `GameAudio`, which retains the prior local synth as fallback. Attack/chat effects are available as recipes but remain untriggered where the React combat/chat feature is not implemented.

| Sound | Status | Current implementation |
|---|---|---|
| `jump` | Present | 300 Hz square, 0.15 s, gain 0.07, sweep to 700 Hz. |
| `swing` | Recipe present | 0.12 s noise at gain 0.12; attack trigger awaits combat. |
| `shoot` | Recipe present | 900 Hz sawtooth, 0.18 s, gain 0.06, sweep to 150 Hz; trigger awaits combat. |
| `big` | Recipe present | 200 Hz sawtooth, 0.35 s, gain 0.1, sweep to 40 Hz; trigger awaits combat. |
| `hurt` | Present | 180 Hz sawtooth sweep (0.2 s, gain 0.1, to 60 Hz) plus 0.10 s noise at gain 0.1. |
| `coin` | Present | 880 Hz square (0.08 s, gain 0.06) then 1320 Hz after 70 ms (0.12 s, gain 0.06). |
| `kill` | Recipe present | 500 Hz triangle, 0.2 s, gain 0.1, sweep to 100 Hz; bot defeat trigger awaits combat. |
| `buy` | Present | 523/659/784 Hz squares, 0.12 s each, gain 0.06, 70 ms offsets. |
| `win` | Present | 523/659/784/1047 Hz triangles, 0.18 s each, gain 0.09, 110 ms offsets. |
| `click` | Present | 600 Hz square, 0.05 s, gain 0.04. |
| `chat` | Recipe present | 1000 Hz sine, 0.06 s, gain 0.06; chat UI is pending. |
| `err` | Present | 150 Hz square, 0.2 s, gain 0.06; `error` is retained as a backward-compatible alias. |
| `hit` | Recipe present | 0.08 s noise at gain 0.1 plus 250 Hz square, 0.08 s, gain 0.05; hit trigger awaits combat. |
| Background music | Present | Eight-note sequence `[110,165,220,165,131,196,262,196]`, 300 ms interval, 350 ms triangle notes at gain 0.035; arena multiplies pitch by 1.2 and adds a 55 Hz square bass every fourth note. |

The original default grouping remains linked through the existing `weapons.attack_sound_id` foreign keys: melee weapons map to `swing`, big ranged weapons to `big`, and other ranged weapons to `shoot`. All 21 links were verified non-null; current React combat does not invoke them.

## Player color and persistence

`player_profiles.player_color` stores validated `#RRGGBB` values under the authenticated `users.id`; the profile API ignores client-supplied user IDs. The socket join path reloads the profile color for the account on every connection and broadcasts it to remote renderers. Tests cover validation, unauthorized reads, save/relogin persistence, and socket reconnect; no color-picker UI was added.

## Manual verification checklist

1. Start a game and inspect the local duck at several positions: square body, cyan glow, 4×4 eye, unchanged long beak, hat/name, and weapon next to the duck rather than near the ground.
2. Move and jump in Bubble Run: confirm the cyan 20×20 trail follows movement, fades, never exceeds 10 samples, and disappears when stationary/expired.
3. Trigger damage and observe alternating visibility during invulnerability.
4. Compare a low red 18px spike with a tall orange `#f90` 44px spike; verify the health bar loses 25 and 30 respectively.
5. Compare lobby/arena platforms and stations with the authoritative original; inspect the stored `sourceT`/ground-line coordinate convention. Verify generation patterns remain inactive and the live run distribution remains unchanged.
6. Exercise shop/mission stations, jump, pickup, purchase, mute, and scene transitions; verify mission progress/rewards, retry behavior, server wallet balance, and owned-item updates. Confirm that legacy `player_progress.coins` and inventory remain unchanged and are not exposed as trusted balances/items. Combat triggers and chat remain unimplemented.

API tests: 7/7 passed, covering catalog serialization, profile ownership,
Socket.IO isolation, SQL splitting, missions, run-event replay protection,
concurrent reward processing, and the trusted wallet/purchase boundary. Client
tests: 8 suites/55 tests passed; the production build succeeded with a 218 KiB
main JavaScript bundle. Browser screenshots, authenticated admin/CMS editing,
server-side physics simulation, hazard/combat restoration, chat, and direct
visual comparison remain follow-up work.