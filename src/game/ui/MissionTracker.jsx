import React from 'react';
import styled from 'styled-components';
import { formatDistance, MISSION_CATEGORY_LABELS, selectMissionRows } from './missionTracker';

const Tracker = styled.div`
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
  pointer-events: none;
`;
const MissionRow = styled.div`
  min-width: 0;
  min-height: 25px;
  color: #d7eff2;
`;
const MissionSlot = styled.div`
  min-height: 25px;
`;
const Track = styled.div`
  height: 4px;
  overflow: hidden;
  border-radius: 999px;
  background: #10232b;
  box-shadow: inset 0 0 0 1px #23414a;
`;
const Fill = styled.div`
  width: ${({ $progress, $target }) => `${$target ? Math.min(100, $progress / $target * 100) : 0}%`};
  height: 100%;
  border-radius: inherit;
  background: ${({ $completed, theme }) => ($completed ? `linear-gradient(90deg, #72df8a, ${theme.colors.gold})` : theme.colors.cyan)};
  transition: width 180ms ease-out;
  @media (prefers-reduced-motion: reduce) { transition: none; }
`;
const MissionText = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 4px;
  padding-top: 2px;
  color: #c9e6e9;
  font-size: 10px;
  line-height: 1.3;
  overflow-wrap: anywhere;
`;
const Reward = styled.span`
  color: ${({ theme }) => theme.colors.gold};
  white-space: nowrap;
`;
const Coin = styled.span`color: ${({ theme }) => theme.colors.gold};`;
const CategoryStatus = styled.span`
  color: #8c9ca8;
  font-size: 9px;
  text-transform: uppercase;
`;

export default function MissionTracker({ scene = 'lobby', distanceMeters = 0, missionState = {} }) {
  const rows = selectMissionRows(missionState, scene, distanceMeters);
  const milestone = rows.find(row => row.key === 'distance-milestone');
  const categories = ['distance', 'orbs', 'hits', 'player_hunter'];
  const categoryRows = categories.map(categoryKey => rows.filter(row => row.categoryKey === categoryKey && row.key !== 'distance-milestone'));
  const standardKeys = new Set(categories);
  const otherRows = rows.filter(row => row.key !== 'distance-milestone' && !standardKeys.has(row.categoryKey));

  function renderRow(row) {
    if (row.placeholder) {
      return (
        <MissionRow key={row.key}>
          <MissionText>
            <span>{row.label}</span>
            <CategoryStatus>{row.statusLabel}</CategoryStatus>
          </MissionText>
        </MissionRow>
      );
    }
    return (
      <MissionRow key={row.key}>
        <Track
          role="progressbar"
          aria-label={row.ariaLabel}
          aria-valuemin={0}
          aria-valuemax={row.target}
          aria-valuenow={row.progress}
          aria-valuetext={row.key === 'distance-milestone'
            ? `${row.completed ? 'Reward confirmed' : `${formatDistance(row.progress)} of ${formatDistance(row.target)}`} toward ${row.targetLabel}`
            : `${row.progressLabel} ${row.completed ? 'completed' : 'complete'}`}
        >
          <Fill $progress={row.progress} $target={row.target} $completed={row.completed} />
        </Track>
        <MissionText>
          {row.key === 'distance-milestone' ? (
            <Reward>{row.label} <Coin aria-hidden="true">🦆</Coin> AT {row.targetLabel}</Reward>
          ) : row.completed ? (
            <>
              <span>{row.label} · COMPLETE</span>
              <Reward>· +{row.rewardCoins} <Coin aria-hidden="true">🦆</Coin></Reward>
            </>
          ) : (
            <>
              <span>{row.label} {row.progressLabel}</span>
              <Reward>· +{row.rewardCoins} <Coin aria-hidden="true">🦆</Coin></Reward>
            </>
          )}
          {row.statusLabel && <CategoryStatus>{row.statusLabel}</CategoryStatus>}
        </MissionText>
      </MissionRow>
    );
  }

  return (
    <Tracker role="group" aria-label="Mission tracker">
      {categoryRows.map((rowsInSlot, index) => {
        const categoryKey = categories[index];
        const hasMilestone = categoryKey === 'distance' && milestone;
        const emptyStatus = 'NO MISSION DATA';
        return (
          <MissionSlot key={categoryKey} data-mission-slot={categoryKey}>
            {hasMilestone && renderRow(milestone)}
            {rowsInSlot.length
              ? rowsInSlot.map(renderRow)
              : !hasMilestone && renderRow({
                key: `category-${categoryKey}-empty`,
                label: MISSION_CATEGORY_LABELS[categoryKey],
                placeholder: true,
                statusLabel: emptyStatus
              })}
          </MissionSlot>
        );
      })}
      {otherRows.map(renderRow)}
    </Tracker>
  );
}