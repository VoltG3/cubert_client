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
      const feedback = missionState.distanceMilestoneFeedback;
      const hasFeedback = feedback && safeCount(feedback.targetMeters) > 0 && safeCount(feedback.rewardCoins) > 0;
      const segmentProgress = distance % interval;
      const nextTarget = (Math.floor(distance / interval) + 1) * interval;
      rows.push({
        key: 'distance-milestone',
        label: `RUN COINS +${hasFeedback ? safeCount(feedback.rewardCoins) : rewardCoins}`,
        targetLabel: formatDistance(hasFeedback ? feedback.targetMeters : nextTarget),
        progress: hasFeedback ? interval : segmentProgress,
        target: interval,
        rewardCoins: hasFeedback ? safeCount(feedback.rewardCoins) : rewardCoins,
        completed: Boolean(hasFeedback),
        milestoneCount: hasFeedback ? safeCount(feedback.milestones) : 0,
        ariaLabel: 'Distance coin milestone'
      });
    }
  }

  const completed = new Set(Array.isArray(missionState.recentlyCompleted) ? missionState.recentlyCompleted : []);
  const categories = Array.isArray(missionState.categories) ? missionState.categories : [];
  if (categories.length) {
    categories.forEach(category => {
      if (!category || category.available !== true) return;
      if (category.eventType === 'run_distance_m' && scene !== 'run') return;
      const tiers = Array.isArray(category.tiers) ? category.tiers : [];
      const newlyCompleted = tiers
        .filter(tier => tier && tier.completed && completed.has(tier.missionKey))
        .sort((left, right) => safeCount(left.tier) - safeCount(right.tier));
      const current = tiers.find(tier => tier && tier.isCurrent);
      const visibleTiers = newlyCompleted.length ? newlyCompleted : current && safeCount(category.cumulativeProgress) > 0 ? [current] : [];
      visibleTiers.forEach(mission => {
        const target = safeCount(mission.targetValue);
        if (!target) return;
        const isCompleted = mission.completed === true && completed.has(mission.missionKey);
        const progress = isCompleted ? target : Math.min(safeCount(category.cumulativeProgress), target);
        const distance = category.eventType === 'run_distance_m';
        const romanTier = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][safeCount(mission.tier) - 1] || mission.tier;
        const label = `${String(category.title || category.categoryKey || 'MISSION').toUpperCase()} ${romanTier}`;
        rows.push({
          key: mission.missionKey || category.categoryKey,
          label,
          progressLabel: distance
            ? `${formatDistance(progress)}/${formatDistance(target)}`
            : `${progress}/${target}`,
          progress: progress,
          target: target,
          rewardCoins: safeCount(isCompleted && mission.awardedCoins !== null ? mission.awardedCoins : mission.rewardCoins),
          completed: isCompleted,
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