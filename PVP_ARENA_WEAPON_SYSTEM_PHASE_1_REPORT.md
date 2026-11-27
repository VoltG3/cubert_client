# Phase 1 — Persisted Player Appearance

## Result

Implemented authoritative appearance hydration and same-scene presence updates without changing existing player progress or ownership records.

## Changes

- `../cuberts_api/game/socket.js` reads the persisted profile color, equipment JSON, and `player_owned_items` on room join and `player:appearance:refresh`. The refresh event ignores client-provided appearance fields.
- Unowned or malformed equipped IDs fall back to `none`/`fist`; profile colors are validated as six-digit hex and default to cyan without rewriting existing profile rows.
- `../cuberts_api/game/roomRegistry.js` includes display name, color, hat, and weapon in room/directory snapshots.
- `src/BubbleRunner.js` applies the authoritative local roster member and requests a server refresh after a successful equipment save.
- `src/game/core/GameEngine.js` and `src/game/core/GameEquipment.js` render equipped hats/weapons for local and remote ducks while preserving the existing duck body/beak and validated colors.
- Public room snapshots contain only presence/appearance fields; private email or profile data is not exposed.

## Verification

- Full API suite: `npm test` — 31 passed, including distinct persisted colors/equipment, ownership validation, equipment refresh, and reconnect hydration.
- Full client suite: `npm test -- --runInBand` — 124 passed, including local/remote equipment and appearance rendering.

## Notes

- No `player_progress`, ownership, wallet, or profile schema changes were required.