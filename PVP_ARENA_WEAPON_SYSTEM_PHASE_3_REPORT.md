# Phase 3 — Server-Owned Weapon Energy

## Result

Implemented per-user, per-weapon server charges with sequential recovery, cooldowns, durable persistence, UI feedback, and full refill on server respawn.

## Changes

- `../cuberts_api/game/weaponEnergyManager.js` maintains charge queues and attack cooldown timestamps; switching equipment does not reset them.
- `../cuberts_api/migrations/014-pvp-weapon-configuration.sql` adds the behavior settings and `weapon_energy_state` tables. Charge state is loaded on room join, saved before confirmed attack effects, and refilled/persisted when a life respawns.
- World snapshots carry their own immutable behavior settings, so active rooms keep the values they loaded while new rooms can use updated configuration.
- `src/game/ui/WeaponEnergyHUD.jsx`, `src/game/ui/WeaponSlot.jsx`, `src/game/ui/Hotbar.jsx`, and `src/game/ui/HUD.jsx` show server-time recharge progress, charge totals, full/empty states, and a fixed-height bar.

## Starting settings

- Fists: `10` charges / `3000 ms` recharge.
- Sword: `3` / `5000 ms`.
- Katana: `2` / `8000 ms`.
- Ray Gun: `1` / `14000 ms`.
- Random Cannon (legacy ID `dagger`): `1` / `30000 ms`.
- Other per-weapon charge/recharge/effect/activation defaults are explicitly provisional and stored in `weapon_behavior_settings`.

## Verification

- `weaponEnergyManager.test.js` covers defaults, sequential replenishment, cooldowns, invalid settings, persistence hydration, switching without refill, and respawn refill.
- `game.test.js` verifies a confirmed hit consumes a charge, persists it in `weapon_energy_state`, and ignores client-supplied damage/weapon fields.
- Full API suite: 31 passed. Full client suite: 124 passed.

## Notes

- `weapon_energy_state` had 0 rows before a player attack, as expected; the API integration writes a charge row inside a rollback-protected test transaction.