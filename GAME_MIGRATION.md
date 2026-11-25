# Bubble Runner Migration

## Stage 1: HTML Inventory

The compact prototype snapshot is kept in `src/game/BubbleRunner.html`; the
authoritative original used for this parity stage is
`/home/l470/Downloads/cuberts/Bubble.Runner_.Duck.Lobby.9.html`. Neither is an
executable production React game engine.

- Screens: title menu, five public rooms, and a private room; the `lobby`,
  `arena`, and `run` scenes; canvas and camera.
- Game systems: movement, jumping, platforms, weapons, collisions, health,
  opponents, projectiles, particles, run obstacles, and orbs.
- User interface: HUD, weapon bar, shops, missions, notifications, chat,
  commands, save button, and control hints.
- Audio: Web Audio synthesized effects, background melody, and mute control.
- Data: `HATS`, `WP` (prices multiplied by 8), `MS`, `MAPD`, `ST`;
  `brduck` stores coins, inventory, equipped items, and mission progress.
- Events: resize, keyboard, mouse/pointer, input focus, and `beforeunload`;
  the canvas loop uses `requestAnimationFrame`. Timers include saving every
  3 seconds, state updates every 50 ms, animation every 300 ms, restoring chat
  visibility every 500 ms, and temporary notification, audio, and reconnect timers.
- Multiplayer: PeerJS 1.5.2 from a CDN, WebRTC, public IDs `brduck-pub-1`
  through `brduck-pub-5`; messages `st`, `chat`, `pj`, `hit`, `kill`, `left`,
  and `full`. The host forwards messages; rooms hold up to eight players.

Risks: the original public `/admin` code is not authorization, client-side
balances and PvP are not secure, and WebRTC connections require signaling/TURN
availability. Global source listeners, timers, and DOM manipulations must be
migrated with cleanup that follows the React lifecycle; existing `brduck` data
must not be silently overwritten.

## Migration Stages

1. Inventory — completed previously.
2. React and `styled-components` UI skeleton — provides the title screen,
   canvas element, HUD, chat, and modal.
3. Data extraction — original catalogs, maps, and stations in separate modules
   without changing the game balance.
4. Game engine foundation — Canvas loop, fixed-step movement, double jump,
   `lobby`/`arena`/`run` scenes, platforms, and a simple Bubble Run.
5. Progress persistence and multiplayer — legacy `player_progress` for
   equipment, separate server wallet/owned items and mission progress;
   authenticated Socket.IO rooms and player positions; rooms can hold up to
   eight players.

The game is not yet a complete migration of the prototype. The left-aligned
Canvas HUD shows duckcoins, health, scene/room status, and manual save; the sound
toggle is in the game header. Synthesized Web Audio effects cover jumping,
collecting orbs, taking damage, shop actions, mission rewards, and saving; a
looping background melody and effects unlock after a user gesture, and `M` or
the header button toggles mute. Hat and weapon shop stations open catalogs; hat
cards preview the duck wearing each hat, hat purchases equip immediately, and
server-owned items are recorded in `player_owned_items`; equipped choices are
saved in `player_equpement`.
Canvas draws the local duck's equipped hat and weapon icon beside the player;
star points are scattered across the scene and bubbles rise in background lanes.
Distance and orb missions load from MySQL and update through authenticated,
sequenced run-session events. The API checks monotonic distance against session
time (50 m/s ceiling above the current fixed-step engine's 48 m/s maximum), records
event/pickup receipts, and awards one-time cumulative mission tiers and recurring distance coins
transactionally. Hit and player-defeat missions remain visible
but unavailable because arena combat is not implemented; client requests
cannot submit arena progress.
Chat, combat sounds, and full obstacle/progression balancing also remain
incomplete. The existing `brduck`
storage is not read or modified. Multiplayer transports player positions and
room presence, but movement and orb-collision simulation are still controlled
by the client; session/rate plausibility checks are not a full anti-cheat
simulation. Rooms are stored in process memory;
logout and clean disconnects remove rooms and update `multiplayer_sessions`.
An unexpected API restart can leave a stale room entry in the database. RAF,
keyboard listeners, SSE, and Socket.IO connections are cleaned up on logout or
unmount.

## Existing Modules and Data Flow

```text
src/
├── App.js, Dashboard.js, BubbleRunner.js
└── game/
    ├── BubbleRunner.html                  # original reference
    ├── core/GameEngine.js                  # Canvas loop, movement, collisions, scenes
    ├── core/GameEquipment.js               # Hat and weapon icons
    ├── core/GameAudio.js                   # User-gesture Web Audio effects, music, and mute
    ├── data/
    │   ├── hats.js, weapons.js, missions.js, maps.js, stations.js
    │   └── data.fixture.js, data.test.js
    ├── styles/
    │   ├── GlobalStyles.js, theme.js, shared.js, index.js
    └── ui/
        ├── GameScope.jsx, GameCanvas.jsx, GameHeader.jsx, TitleScreen.jsx
        ├── HUD.jsx, Hotbar.jsx, GameChat.jsx, GameModal.jsx, StationPanel.jsx
        ├── index.js
        └── GameUI.test.jsx
```

`App` verifies the session and mounts `Dashboard` only after server
confirmation; `Dashboard` opens a unified `BubbleRunner` game view. `GameHeader`
shows the account, presence, room player count, and sign-out action. The
authenticated progress API returns the server wallet and verified owned items;
the client can save only equipment already owned. `GameEngine` dispatches E-key
station interactions: shop and mission stations open `StationPanel`, while
arena and Bubble Run stations switch scenes. Shop purchases debit the server
wallet transactionally, and run/orb events update server mission progress.
`GameHeader` offers a leave action for both
single-player and multiplayer games, returning to the title screen after saving
progress; only an actual multiplayer room sends `room:leave`. The header occupies
its own row above the Canvas stage so it does not cover the HUD. Position updates
use world X and distance above ground for Y; remote players are interpolated
between Socket.IO snapshots, with immediate snapping on scene changes. This keeps
vertical alignment consistent across different viewport heights, while
horizontal camera framing remains local to each player.

## Commands and Verification

From the `cubert_api` directory: `npm run db:migrate`, `npm run db:seed`, and
`npm test`. The API's 7 test cases pass, including live MySQL mission, wallet,
purchase, catalog, profile, and Socket.IO integration checks. From the
`cubert_client` directory: `npm test -- --runInBand` and `npm run build`; 8
suites/55 tests pass and the production build succeeds with a 218 KiB main
JavaScript bundle. Re-running migrations produced no duplicate rows. Two real
browsers and screenshots were not tested manually.

## Multiplayer Limitations and Follow-up Work

The API authenticates Socket.IO with the existing session cookie, assigns player
identity, limits rooms to eight players, and validates position format and
update rate. Position Y is measured from the ground line, not the sender's
viewport origin. Purchases, wallet balances, and mission rewards are now
server-managed; the legacy coin/inventory JSON is retained but is not trusted.
Bubble Run still reports client-simulated movement and collisions, so the
time/distance checks, session sequence, and idempotent receipts reduce replay
and implausible events but cannot prove every movement or orb pickup without a
server simulation. Arena combat, combat-based mission progress, and chat still
need implementation.
Production deployment must provide a WebSocket reverse proxy for
`/api/socket.io` and HTTPS.

## Catalog, Purchase, and Mission Trust Boundary

Weapon and hat listings come from the API catalog. `POST /api/game/purchase`
checks active catalog price, wallet balance, and item ownership in a database
transaction; `player_owned_items` is authoritative, and equipment updates are
restricted to owned catalog items. `PUT /api/game/progress` rejects client
balances, inventory, and mission progress.

Existing `player_progress.coins` and `player_inventory` values are preserved as
legacy data but are not imported as trusted state: the live legacy coin sum was
441, while the three authenticated server wallets started at zero. Existing
equipment is sanitized to starter items until the user obtains server-recorded
ownership. This deliberately avoids trusting client-controlled historical
values; a separate verified compensation/import policy would be required to
redeem them.

Weapon rows also identify their intended synthesized attack sound, but
`GameEngine` has no weapon attack path to trigger those sounds. The mapping is
catalog metadata only; combat audio is not implemented.

## Prototype Parity Audit and Rendering Follow-up

`PROTOTYPE_PARITY_AUDIT.md` records current client behavior and live `cubert`
table counts. The authoritative `Bubble.Runner_.Duck.Lobby.9.html` was found at
`/home/l470/Downloads/cuberts/`; it confirms the static map coordinates and
defines weighted Bubble Run patterns that differ from the checked-in compact
snapshot's 50/50 two-spike generator. Those weights are stored as inactive
configuration, and the active generator remains unchanged pending owner
confirmation.

`GameEngine` renders local and remote bodies as glowing 20×20 squares with 4×4
eyes, preserves the current longer beak, adds a bounded fading cyan movement
trail and invulnerability blinking, and places the local weapon beside the duck.
The authenticated profile API persists validated player colors; Socket.IO reads
the account color on each room connection and sends it to remote renderers.

## Database Catalog, Profile, and Mission Migration

The API now has versioned, reversible catalog/profile/sound migrations and
separate idempotent seed files. New tables catalog the 26 requested game object
keys, nine categories, three levels, static lobby/arena placements, eight
inactive original run-generation patterns, and player colors. The existing
`sounds` table contains all 13 exact prototype SFX recipes plus a separate
background music sequence; the three existing weapon sound records were
canonicalized in place without changing their referenced IDs. Read-only catalog
routes expose objects, levels/placements, generation patterns, sounds, and music;
profile reads/updates use only the authenticated account ID.

Migrations `006-missions.sql` and `007-server-wallet.sql` add four mission
definitions, per-player progress, run sessions, unique event/pickup receipts,
reward history, a server wallet, and a separate owned-item ledger. The existing
legacy coin/inventory JSON remains untouched; three wallets were initialized
with zero rather than importing unverified values. The `cubert-before-missions.sql`
backup (40,742 bytes) was created before these migrations. `StationPanel` renders
database missions with progress bars, unavailable PvP states, and a retry path.

`GameCatalogService` and `AudioCatalogService` cache server results and return
explicit fallback errors; startup UI reports catalog loading/fallback state,
and the audio engine continues using its original local synthesis if the API is
unavailable. The verified table names, exact row counts, migration/seed command
results, and backup path are recorded in `PROTOTYPE_PARITY_AUDIT.md`. Weighted
patterns remain inactive and no run-distribution, combat, hazard, or chat
runtime behavior was activated by the schema migration. The run service limits
session starts, enforces event ordering and elapsed-distance bounds, and stores
idempotency receipts; it cannot validate the client physics itself. PvP mission
progress is only exposed through the internal server-confirmed service and is
not reachable through the client event route.

## Mission category progression

Migrations `008` and `009` introduce four categories with ten cumulative,
non-repeatable tiers apiece. The existing first-tier IDs, reward history, wallets,
and legacy progress rows are retained. Historical cumulative totals use the
larger of the old completion count and reward-history count, multiplied by the
old first threshold, plus the old remainder; receipts are not counted again.
First-tier completions backed by reward history preserve the actual historical
award; a legacy completion without history is marked `legacy_progress` with an
unknown past reward, without crediting the wallet. Higher reached tiers remain
pending until the next verified event for that category. Each reward, completion,
receipt and wallet credit is committed in one transaction.

The authenticated missions response includes categories, tiers and cumulative
progress; its retained flat `data` array now contains tier definitions, so
clients assuming four repeatable missions need updating. Bubble Run's separate
recurring 300 m/10 coin reward and orb coin remain unchanged. Combat categories
remain unavailable until authoritative gameplay events exist. The pre-migration
backup is `/tmp/junie-session-261123-194412-3ldi/cubert-before-mission-categories.sql`
(SHA-256 `9bd7d3d435f4b73b5617c57a84fbf485699913e0351c4b641340f4e267687318`);
the scratch directory is temporary and the backup should be retained separately.