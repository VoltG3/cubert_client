# Bubble Runner Migration

## Stage 1: HTML Inventory

The original prototype is kept in `src/game/BubbleRunner.html` as a reference;
it is not an executable production React game engine.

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
5. Progress persistence and multiplayer — `player_progress` table, coin,
   inventory, equipment, and mission progress loading/saving; authenticated
   Socket.IO rooms and player positions; rooms can hold up to eight players.

The game is not yet a complete migration of the prototype. The left-aligned
Canvas HUD shows duckcoins, health, scene/room status, and manual save; the sound
toggle is in the game header. Synthesized Web Audio effects cover jumping,
collecting orbs, taking damage, shop actions, mission rewards, and saving; a
looping background melody and effects unlock after a user gesture, and `M` or
the header button toggles mute. Hat and weapon shop stations open catalogs; hat
cards preview the duck wearing each hat, hat purchases equip immediately, and
equipment choices persist in `player_inventory` and `player_equpement`. The
Canvas draws the local duck's equipped hat and weapon icon below the ground line;
star points are scattered across the scene and bubbles rise in background lanes.
Distance and orb missions track progress and grant their configured coin
rewards. Hit and player-defeat missions are explicitly unavailable because
arena combat is not implemented; the arena is currently a solo practice scene.
Chat, combat sounds, and full obstacle/progression balancing also remain
incomplete. The existing `brduck`
storage is not read or modified. Multiplayer transports player positions and
room presence, but physics and coin totals are still controlled by the client
and are not protected against cheating. Rooms are stored in process memory;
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
shows the account, presence, room player count, and sign-out action. The progress
API loads and saves coins, inventory, equipment, and mission state. `GameEngine`
dispatches E-key station interactions: shop and mission stations open
`StationPanel`, while arena and Bubble Run stations switch scenes. Shop actions
update the authenticated progress API; supported run/orb mission milestones
update progress and reward coins. `GameHeader` offers a leave action for both
single-player and multiplayer games, returning to the title screen after saving
progress; only an actual multiplayer room sends `room:leave`. The header occupies
its own row above the Canvas stage so it does not cover the HUD. Position updates
use world X and distance above ground for Y; remote players are interpolated
between Socket.IO snapshots, with immediate snapping on scene changes. This keeps
vertical alignment consistent across different viewport heights, while
horizontal camera framing remains local to each player.

## Commands and Verification

From the `cubert_api` directory: `npm run db:migrate` and `npm test`. From the
`cubert_client` directory: `npm test -- --runInBand` and `npm run build`. The
API's 3 integration tests and the client's 6 suites (39 tests) pass. The
production build succeeds with a 218 KiB main JavaScript bundle and a separate
35 KiB lazy-loaded dashboard bundle. The Socket.IO room flow was tested in a
Node integration test; two real browsers were not tested manually.

## Multiplayer Limitations and Follow-up Work

The API authenticates Socket.IO with the existing session cookie, assigns player
identity, limits rooms to eight players, and validates position format and
update rate. Position Y is measured from the ground line, not the sender's
viewport origin. However, game physics, purchases, and coin gains are calculated on
the client; this is not a server-authoritative anti-cheat solution. Arena
combat, combat-based mission progress, and chat still need implementation.
Production deployment must provide a WebSocket reverse proxy for
`/api/socket.io` and HTTPS.