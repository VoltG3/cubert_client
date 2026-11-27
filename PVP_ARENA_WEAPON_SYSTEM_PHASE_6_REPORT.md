# Phase 6 — Database, Catalog, and CMS Readiness

## Result

Implemented versioned map/weapon configuration, safe admin read/write APIs, durable energy state, and database-backed catalog/sound mappings. CMS UI itself remains out of scope.

## Schema and seed changes

- `012-pvp-arena-spawns.sql` and `013-arena-spawn-correction.sql` add/repair the arena placements.
- `014-pvp-weapon-configuration.sql` adds `arena_settings`, `weapon_behavior_settings`, `weapon_visual_settings`, and `weapon_energy_state`; updates the seven display-name/icon mappings in place; and seeds 21 unique sound recipes.
- `015-weapon-sound-remap.sql` remaps only known shared legacy sound keys to the new per-weapon sounds.
- Seeds `001-game-catalog.sql`, `002-sound-catalog.sql`, and `003-world-catalog.sql` are recorded as applied. The rerun is idempotent.

## Settings access

- Authenticated reads: `GET /api/game/arena-settings` and `GET /api/game/weapon-settings`.
- Catalog read: `GET /api/catalog/weapons` returns behavior, visual, and sound mapping fields.
- Admin-only reads/writes: `/api/admin/settings/arena` and `/api/admin/settings/weapons/:weaponKey`; these validate numeric ranges, supported visual keys, and bounded audio recipes. Regular users receive `403` for admin routes.
- Arena settings include `configurationVersion` in each loaded world snapshot. Existing rooms retain the frozen configuration; new rooms load current settings.

## Database verification

- Migration history contains versions `001` through `015`; `npm run db:migrate` exits 0.
- Seed history contains `001-game-catalog.sql`, `002-sound-catalog.sql`, and `003-world-catalog.sql`; `npm run db:seed` exits 0.
- Counts after the commands: 21 active weapons, 21 behavior rows, 21 visual rows, 21 distinct sound mappings, 8 PvP spawn placements, 0 weapon links to legacy shared sound keys, and 0 persisted energy rows before live attacks.

## Limitations

- Admin configuration is API-ready; no CMS editing interface was added, as requested.
- Active rooms retain their loaded world snapshot. Client audio recipes are loaded at game start and update for a client only on its next game/client load.