import React from 'react';
import styled from 'styled-components';
import { formatDistance, selectMissionRows } from './missionTracker';

const Tracker = styled.div`
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
  pointer-events: auto;
`;
const MissionRow = styled.div`
  min-width: 0;
  color: #d7eff2;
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

export default function MissionTracker({ scene = 'lobby', distanceMeters = 0, missionState = {} }) {
  const rows = selectMissionRows(missionState, scene, distanceMeters);
  if (!rows.length) return null;
  return (
    <Tracker role="group" aria-label="Mission tracker">
      {rows.map(row => (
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
              <>
                <Reward>{row.label} <Coin aria-hidden="true">🦆</Coin> AT {row.targetLabel}</Reward>
              </>
            ) : (
              <>
                <span>{row.label}{row.completed ? ' · COMPLETE' : ''} {row.progressLabel}</span>
                <Reward>· +{row.rewardCoins} <Coin aria-hidden="true">🦆</Coin></Reward>
              </>
            )}
          </MissionText>
        </MissionRow>
      ))}
    </Tracker>
  );
}