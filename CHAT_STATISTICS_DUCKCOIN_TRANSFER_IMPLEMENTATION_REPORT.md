# Chat, Statistics & Duckcoin Transfer Implementation Report

## Scope and implementation status

Implemented the six planned phases for Player Chat, Player Statistics, and Duckcoin Transfer. No weapon, weapon-animation, combat-damage, or map-generation changes were made. The application source and database schema are updated; however, the currently reachable application processes have not been restarted and still return `404` for the new routes, so live runtime activation remains pending a safe API redeploy/restart.

## Phase 1 — Player feature panels

- Added right-side `Chat`, `Statistics`, and `Duckcoin Transfer` controls with mutually exclusive panels, unread badges, keyboard focus, Escape dismissal, focus restoration, mobile sizing, and reduced-motion handling.
- Marked panel controls so game keyboard shortcuts do not consume their input.
- Added `InactivityOverlay` for the server warning, countdown, `Continue Playing`, and sign-out action.
- Connected the panels and account-scoped notifications to `BubbleRunner.js`.

## Phase 2 — Player Chat

- Added authenticated global/private history APIs with participant-only private reads, cursor pagination, read cursors, unread counts, online-player lookup, blocking, muting, and message reports.
- Added authenticated Socket.IO `chat:send`, account-room private delivery, global delivery, idempotent client message IDs, 500-character plain-text messages, 8-per-10-second per-account send limiting, and aggregated socket presence.
- Added persisted drafts and pending message IDs in tab `sessionStorage`; opening visible messages updates read state, while older pages remain available.
- Added an administrator-only pending-report queue and review endpoint under `/api/admin/chat`.
- Incoming private-message alerts use the existing built-in `click` sound and suppress alerts for muted senders; historical messages are not replayed as notifications.

## Phase 3 — Player Statistics and session tracking

- Added authenticated `/api/statistics` and the statistics panel, including zero-death K/D handling (`K/D = frags` when deaths are zero).
- Added transaction-coupled metrics for accepted run attempts, verified run distance/orbs/rewards, confirmed Arena hits/frags/deaths, and purchases. Added end reasons and best-run/survival calculation.
- Added account-level game-session tracking across sockets, 15-second database checkpoints, a 15-second reconnect grace period, a warning at five minutes, and server-enforced logout at ten minutes without accepted activity.
- Accepted activity is limited to game entry, whitelisted non-repeat input events (`W`, `Space`, arrows, `A/D`, `E`, and `Q`), accepted scene changes, successful chat, orb collection, and accepted Arena attacks; passive socket heartbeat is not treated as user activity.
- Added `scripts/reconcilePlayerStatistics.js`. It refuses to run while game/run sessions are active and recomputes only verifiable source-backed fields; it deliberately leaves `coins_spent` unchanged.

## Phase 4 — Duckcoin Transfer

- Added authenticated transfer create/list/unread/read/accept/decline APIs and the transfer panel with recipient selection (including offline players), available balance, pending offers, and status history.
- A pending offer reserves funds in the sender wallet. Accept credits the recipient; decline or expiry refunds the sender. Sender/recipient user rows and wallet rows are locked in deterministic order, transfer status changes are conditional, and ledger uniqueness/idempotency prevent duplicate credits or refunds.
- Added a durable wallet ledger, incoming-offer read state, a configurable 1–30 day expiry (`DUCKCOIN_TRANSFER_EXPIRY_DAYS`, default 7), and an expiry worker that reconciles overdue offers on startup and once per minute.
- Wallet changes and transfer notifications are sent only to the involved account rooms; the HUD balance is synchronized across that account’s open clients.

## Phase 5 — Database migration and data reconciliation

- Added additive migration `cuberts_api/migrations/017-chat-statistics-transfers.sql`: `end_reason` on run sessions; chat messages/read state, blocks, mutes, reports; player statistics and game sessions; Duckcoin transfers, notifications, and ledger.
- Added a guarded migration-runner check so a partial rerun does not attempt to add `mission_run_sessions.end_reason` twice.
- Migration `017-chat-statistics-transfers.sql` was applied to MySQL `8.0.43`, database `cubert`, at `2026-11-27T17:26:31Z`; `npm run db:migrate` was run again successfully without reapplying the migration.
- The initial backfill used mission reward history, run-session distances, orb receipts, and Arena receipts. A later reconciliation found four completed runs created by the still-running pre-update API after the migration; the reconciliation script was run to include those verified records.
- Verified current DB snapshot: 3 users, 3 progress rows, 3 wallets, 28 owned-item rows, and current wallet-balance aggregate `967124`. Reconciled statistics: 86 run attempts, 37,197 m total run distance, 5,537 earned Duckcoins, and 271 orbs. Arena hits/frags/deaths currently reconcile to zero from the available receipts.
- Chat, report, transfer, ledger, notification, and new game-session tables were empty at verification; no live message or transfer scenario has been recorded.
- Database snapshots created after migration: `/tmp/junie-session-261126-175829-n9ta/cubert_after_017.sql` and `/tmp/junie-session-261126-175829-n9ta/cubert_after_017_reconciled.sql`.

## Phase 6 — Verification and regression checks

- API suite: `42/42` tests passed, including chat authorization/isolation/idempotency, multi-socket presence, fixed-clock warning/logout/reconnect behavior, and transfer reserve/accept/decline/expiry cases.
- Client suite: `138/138` tests passed, including panel accessibility/keyboard handling, chat plain-text submission and draft persistence behavior, statistics formatting, transfer read/accept UI, and `W` jump activity reporting.
- Client production build: `npm run build` completed successfully with webpack.
- Database migration rerun: successful and idempotent; statistics reconciliation completed successfully with no active run/game sessions.
- Live checks against ports `3000` and `3001` returned `404` for `/api/chat/unread`, `/api/statistics`, and `/api/transfers/unread`. These processes are still serving an older API build; they were not forcibly restarted to avoid disrupting existing sessions. Two-player browser testing was therefore not run.

## Changed files

### Client

- `src/BubbleRunner.js`
- `src/game/core/GameEngine.js`
- `src/game/core/GameEngine.test.js`
- `src/game/ui/GameChat.jsx`
- `src/game/ui/PersistentGameChat.jsx`
- `src/game/ui/PlayerFeaturePanels.jsx`
- `src/game/ui/PlayerStatisticsPanel.jsx`
- `src/game/ui/DuckcoinTransferPanel.jsx`
- `src/game/ui/InactivityOverlay.jsx`
- `src/game/ui/index.js`
- `src/game/ui/GameUI.test.jsx`

### API

- `app.js`
- `game/socket.js`
- `routes/auth.js`
- `routes/chat.js`
- `routes/statistics.js`
- `routes/transfers.js`
- `routes/adminChat.js`
- `routes/game.js`
- `routes/missions.js`
- `services/chatPresence.js`
- `services/chatService.js`
- `services/gameSessionService.js`
- `services/duckcoinTransferService.js`
- `services/missionService.js`
- `migrations/017-chat-statistics-transfers.sql`
- `scripts/migrate.js`
- `scripts/reconcilePlayerStatistics.js`
- `test/chat.test.js`
- `test/gameSessionService.test.js`
- `test/duckcoinTransfer.test.js`
- `test/game.test.js`
- `package.json`

## Remaining limitations and recovery notes

- A pre-`017` database dump was not created before applying the migration. The two available dumps are **post-migration** snapshots and must not be described as pre-migration rollback points. The migration is additive and did not update wallet balances, inventory, mission progress, or existing player-progress rows; the reconciliation script only updates source-verifiable statistics. Keep the new tables in place if rolling back application code. A full rollback to pre-`017` requires an operator-provided pre-migration backup.
- Historical `coins_spent` cannot be reconstructed reliably because purchases before this feature have no complete purchase ledger; that field starts tracking from the new purchase transaction. Historical survival time is only included where run-session timestamps exist. Historical deaths without victim receipts cannot be inferred and remain zero.
- The code uses in-process Socket.IO presence and session counters; one active API process is assumed. The server still accepts client-reported movement coordinates, so input activity is rate-limited/validated but is not a server-simulated proof of physical movement.
- Deploy/restart the API safely before expecting the new endpoints, notification worker, session inactivity enforcement, and new socket events to work on the live ports. Verify with two authenticated browser sessions after deployment.