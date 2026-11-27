const MISSION_LABELS = Object.freeze({
  dist: 'DISTANCE',
  orbs: 'ORBS',
  hits: 'HITS',
  pk: 'KILLS'
});

const EVENT_LABELS = Object.freeze({
  run_distance_m: 'DISTANCE',
  orb_collected: 'ORBS',
  arena_hit_confirmed: 'HITS',
  arena_player_defeated: 'KILLS'
});

const CATEGORY_KEYS_BY_EVENT = Object.freeze({
  run_distance_m: 'distance',
  orb_collected: 'orbs',
  arena_hit_confirmed: 'hits',
  arena_player_defeated: 'player_hunter'
});

export const MISSION_CATEGORY_LABELS = Object.freeze({
  distance: 'RUN COINS',
  orbs: 'ORB COLLECTOR',
  hits: 'ARENA FIGHTS',
  player_hunter: 'PLAYER HUNTS'
});

export function categoryKeyForEvent(eventType) {
  return CATEGORY_KEYS_BY_EVENT[eventType] || null;
}

export function formatDistance(meters) {
  const distance = Math.max(0, Math.floor(Number(meters) || 0));
  return distance < 1000 ? `${distance}m` : `${(distance / 1000).toFixed(3).replace('.', ',')}km`;
}

function safeCount(value) {
  const count = Number(value);
  return Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
}

function missionLabel(mission) {
  return MISSION_LABELS[mission.missionKey]
    || EVENT_LABELS[mission.eventType]
    || String(mission.missionKey || mission.title || 'MISSION').toUpperCase();
}

export function selectMissionRows(missionState = {}, scene = 'lobby', distanceMeters = 0) {
  const rows = [];
  if (scene === 'run') {
    const reward = missionState.distanceReward;
    const interval = safeCount(reward && reward.intervalMeters);
    const rewardCoins = safeCount(reward && reward.rewardCoins);
    if (interval > 0) {
      const distance = safeCount(distanceMeters);
      const segmentProgress = distance % interval;
      const nextTarget = (Math.floor(distance / interval) + 1) * interval;
      rows.push({
        key: 'distance-milestone',
        categoryKey: 'distance',
        label: `RUN COINS +${rewardCoins}`,
        targetLabel: formatDistance(nextTarget),
        progress: segmentProgress,
        target: interval,
        rewardCoins: rewardCoins,
        completed: false,
        ariaLabel: 'Distance coin milestone'
      });
    }
  }

  const completed = new Set(Array.isArray(missionState.recentlyCompleted) ? missionState.recentlyCompleted : []);
  const categories = Array.isArray(missionState.categories) ? missionState.categories : [];
  if (categories.length) {
    categories.forEach(category => {
      if (!category || !category.categoryKey) return;
      const categoryLabel = MISSION_CATEGORY_LABELS[category.categoryKey]
        || String(category.title || category.categoryKey).toUpperCase();
      const tiers = Array.isArray(category.tiers) ? category.tiers : [];
      const newlyCompleted = tiers
        .filter(tier => tier && tier.completed && completed.has(tier.missionKey))
        .sort((left, right) => safeCount(left.tier) - safeCount(right.tier));
      const current = tiers.find(tier => tier && tier.isCurrent);
      const visibleTiers = newlyCompleted.length
        ? newlyCompleted
        : current ? [current] : [];
      if (!visibleTiers.length) {
        const allComplete = safeCount(category.totalCount) > 0
          && safeCount(category.completedCount) >= safeCount(category.totalCount);
        rows.push({
          key: `category-${category.categoryKey}-${allComplete ? 'complete' : 'empty'}`,
          categoryKey: category.categoryKey,
          label: categoryLabel,
          placeholder: true,
          statusLabel: allComplete ? 'ALL COMPLETE' : category.available === true ? 'NO MISSION DATA' : 'UNAVAILABLE'
        });
        return;
      }
      visibleTiers.forEach(mission => {
        const target = safeCount(mission.targetValue);
        if (!target) return;
        const isCompleted = mission.completed === true && completed.has(mission.missionKey);
        const progress = isCompleted ? target : Math.min(safeCount(category.cumulativeProgress), target);
        const distance = category.eventType === 'run_distance_m';
        const romanTier = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][safeCount(mission.tier) - 1] || mission.tier;
        const label = `${category.categoryKey === 'distance'
          ? String(category.title || 'DISTANCE RUNNER').toUpperCase()
          : categoryLabel} ${romanTier}`;
        rows.push({
          key: mission.missionKey || category.categoryKey,
          categoryKey: category.categoryKey,
          label,
          progressLabel: distance
            ? `${formatDistance(progress)}/${formatDistance(target)}`
            : `${progress}/${target}`,
          progress: progress,
          target: target,
          rewardCoins: safeCount(isCompleted && mission.awardedCoins !== null ? mission.awardedCoins : mission.rewardCoins),
          completed: isCompleted,
          statusLabel: category.available === true && mission.available !== false ? '' : 'UNAVAILABLE',
          title: mission.title || label,
          tier: safeCount(mission.tier),
          ariaLabel: `${category.title || label} tier ${mission.tier} progress`
        });
      });
    });
    return rows;
  }

  const missions = Array.isArray(missionState.data) ? missionState.data : [];
  missions.forEach((mission, index) => {
    if (!mission || mission.available !== true) return;
    const target = safeCount(mission.targetValue);
    if (!target) return;
    const progressValue = safeCount(mission.progressValue);
    const isCompleted = completed.has(mission.missionKey);
    if (!progressValue && !isCompleted) return;
    const label = missionLabel(mission);
    const displayedProgress = isCompleted ? target : Math.min(progressValue, target);
    rows.push({
      key: mission.missionKey || `${mission.eventType || 'mission'}-${index}`,
      categoryKey: mission.categoryKey || categoryKeyForEvent(mission.eventType),
      label,
      progressLabel: mission.eventType === 'run_distance_m'
        ? `${formatDistance(displayedProgress)}/${formatDistance(target)}`
        : `${displayedProgress}/${target}`,
      progress: displayedProgress,
      target,
      rewardCoins: safeCount(mission.rewardCoins),
      completed: isCompleted,
      title: mission.title || label,
      ariaLabel: `${mission.title || label} progress`
    });
  });
  return rows;
}