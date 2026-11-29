export function amount(value) {
  return Number.isFinite(Number(value)) ? Number(value).toLocaleString() : '0';
}

export function duration(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remainder = total % 60;
  return hours ? `${hours}h ${minutes}m` : minutes ? `${minutes}m ${remainder}s` : `${remainder}s`;
}

export const STATISTIC_METRICS = [
  { key: 'totalRunDistanceM', label: 'Total run distance', description: 'The total distance recorded by the server across all Bubble Run sessions.', value: stats => `${amount(stats.totalRunDistanceM)} m` },
  { key: 'earnedDuckcoins', label: 'Earned Duckcoins', description: 'Duckcoins earned from server-confirmed game rewards.', value: stats => amount(stats.earnedDuckcoins) },
  { key: 'collectedOrbs', label: 'Collected orbs', description: 'World orbs successfully collected and confirmed by the server.', value: stats => amount(stats.collectedOrbs) },
  { key: 'confirmedArenaHits', label: 'Confirmed Arena hits', description: 'Arena hits accepted by the game server.', value: stats => amount(stats.confirmedArenaHits) },
  { key: 'frags', label: 'Frags / deaths', description: 'Player eliminations credited to you, followed by times you were eliminated.', value: stats => `${amount(stats.frags)} / ${amount(stats.deaths)}` },
  { key: 'kdRatio', label: 'K/D ratio', description: 'Your player eliminations divided by deaths; when you have no deaths, the ratio equals your elimination count.', value: stats => amount(stats.kdRatio) },
  { key: 'runAttempts', label: 'Run attempts', description: 'Bubble Run sessions started and recorded by the server.', value: stats => amount(stats.runAttempts) },
  { key: 'bestRunDistanceM', label: 'Best single run', description: 'The greatest server-recorded distance completed in one Bubble Run session.', value: stats => `${amount(stats.bestRunDistanceM)} m` },
  { key: 'longestRunSurvivalMs', label: 'Longest run survival', description: 'Your longest recorded Bubble Run survival time.', value: stats => duration(Number(stats.longestRunSurvivalMs) / 1000) },
  { key: 'totalActiveSeconds', label: 'Total active playtime', description: 'Total playtime measured from server-tracked active game sessions.', value: stats => duration(stats.totalActiveSeconds) },
  { key: 'longestActiveSessionSeconds', label: 'Longest active session', description: 'The longest continuous active game session recorded by the server.', value: stats => duration(stats.longestActiveSessionSeconds) },
  { key: 'coinsSpent', label: 'Duckcoins spent', description: 'Duckcoins spent on server-confirmed purchases.', value: stats => amount(stats.coinsSpent) },
  { key: 'coinsSent', label: 'Duckcoins sent', description: 'Duckcoins transferred to other players.', value: stats => amount(stats.coinsSent) },
  { key: 'coinsReceived', label: 'Duckcoins received', description: 'Duckcoins received from other players.', value: stats => amount(stats.coinsReceived) }
];