# Phase 4 — Combat Actions and Mission Events

## Result

Implemented server-selected, server-damaged arena attacks. This phase is PARTIAL with respect to full movement authority because the existing game protocol does not simulate player movement on the server.

## Changes

- `arena:attack` accepts an action ID only; it ignores submitted target, weapon, range, and damage fields.
- The server re-reads persisted equipment/ownership, uses the room’s frozen weapon catalog, enforces cooldown/charge/spawn protection/rate limits, selects the nearest eligible target in facing direction and vertical tolerance, and applies catalog damage through `ArenaManager`.
- Server-generated event IDs/timestamps feed room-scoped effects. Replayed action IDs return cached results without duplicate damage, charge use, or mission progress.
- Confirmed hits and defeats invoke the existing transactional `missionService.applyVerifiedEvent` with `arena_hit_confirmed` and `arena_player_defeated`; no client-reported rewards are accepted.
- `game.test.js` verifies lobby rejection, spoofed fields ignored, damage/HP, energy persistence, hit/defeat mission event types, and replay idempotency.

## Combat limitation

Target selection uses the current server roster’s most recent position, but those positions are supplied by the existing client `player:update` stream. They are bounded to scene geometry and server scene transitions/spawns are validated, but movement acceleration, jump physics, and collision are not simulated server-side. A modified client can teleport within a scene’s bounds; therefore the damage/target rules are server-owned, but movement is not fully authoritative.

## Verification

- Full API suite: 31 passed, including the two-authenticated-socket attack integration.
- Full client suite: 124 passed.
- Manual two-browser combat test: NOT RUN.