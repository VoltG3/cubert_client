import React from 'react';
import styled from 'styled-components';
import { GameButton } from '../styles';

const HudArea = styled.section`
  position: absolute;
  top: 12px;
  left: 12px;
  z-index: ${({ theme }) => theme.layers.hud};
  pointer-events: none;
  text-shadow: 0 0 5px ${({ theme }) => theme.colors.cyan};
  font-size: 14px;
`;
const Coins = styled.div`font-size: 22px; color: #fd0; text-shadow: 0 0 8px #fa0;`;
const Bar = styled.div`width: 210px; height: 14px; border: 1px solid #fff6; background: #fff1; margin: 4px 0;`;
const Health = styled.div`
  height: 100%;
  width: ${({ $percent }) => $percent}%;
  background: linear-gradient(90deg, #f05, #0f8);
  transition: width .15s;
`;
const Progress = styled.div`opacity: .8;`;
const Room = styled.div`font-size: 11px;`;
const SaveButton = styled(GameButton)`pointer-events: auto; margin: 6px 0 0; padding: 4px 12px; font-size: 12px;`;
const Hint = styled.div`
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: ${({ theme }) => theme.layers.hud};
  font-size: 11px;
  opacity: .55;
  text-align: right;
  pointer-events: none;
  @media (max-width: 600px) { top: 105px; max-width: 45%; }
`;
const Toast = styled.div`
  position: absolute;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  z-index: ${({ theme }) => theme.layers.toast};
  font-size: 18px;
  color: #fd0;
  text-shadow: 0 0 10px #fa0;
  pointer-events: none;
  text-align: center;
`;

export default function HUD({ coins = 0, health = 100, maxHealth = 100, progress, room, toast, onSave, saveStatus = '', showSave = true, showHints = true, controls = 'WASD/Arrows move · Space jump · E interact · Click/J attack · 1-9 weapon · T chat · Q lobby · M mute' }) {
  const maximum = Number.isFinite(maxHealth) && maxHealth > 0 ? maxHealth : 0;
  const current = Number.isFinite(health) ? Math.max(0, health) : 0;
  const percent = maximum ? Math.min(100, current / maximum * 100) : 0;
  return (
    <>
      <HudArea aria-label="Game HUD">
        <Coins>🦆 {coins}</Coins>
        <Bar role="progressbar" aria-label="Health" aria-valuemin={0} aria-valuemax={maximum} aria-valuenow={Math.min(current, maximum)}>
          <Health $percent={percent} />
        </Bar>
        <div>HP {Math.ceil(current)}/{maximum}</div>
        {progress && <Progress>{progress}</Progress>}
        {room && <Room>{room}</Room>}
        {showSave && (
          <div>
            <SaveButton onClick={onSave}>{saveStatus || '💾 Save'}</SaveButton>
          </div>
        )}
      </HudArea>
      {showHints && <Hint>{controls}</Hint>}
      {toast && <Toast role="status">{toast}</Toast>}
    </>
  );
}