const CATEGORY_ORDER = Object.freeze({ distance: 0, orbs: 1, hits: 2, player_hunter: 3 });
const PRIORITY = Object.freeze({ mission: 0, milestone: 1, pickup: 2 });

function compareNotifications(left, right) {
  return (PRIORITY[left.kind] ?? 3) - (PRIORITY[right.kind] ?? 3)
    || (CATEGORY_ORDER[left.categoryKey] ?? 4) - (CATEGORY_ORDER[right.categoryKey] ?? 4)
    || left.queueOrder - right.queueOrder;
}

export function mergeRewardNotifications(current = [], incoming = []) {
  const knownIds = new Set(current.map(notification => notification.id));
  const additions = incoming.filter(notification => {
    if (!notification || !notification.id || knownIds.has(notification.id)) return false;
    knownIds.add(notification.id);
    return true;
  });
  if (!additions.length) return current;

  const merged = [...current, ...additions];
  if (current[0] && current[0].kind === 'mission') {
    return [current[0], ...merged.slice(1).sort(compareNotifications)];
  }
  return merged.sort(compareNotifications);
}