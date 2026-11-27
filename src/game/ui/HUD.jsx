import React from 'react';
import styled from 'styled-components';
import { GameButton } from '../styles';
import MissionTracker from './MissionTracker';
import { formatDistance } from './missionTracker';
import RewardNotification from './RewardNotification';
import WeaponEnergyHUD from './WeaponEnergyHUD';

const HudArea = styled.section`
  position: absolute;
  top: 10px;
  left: 10px;
  z-index: ${({ theme }) => theme.layers.hud};
  display: flex;
  flex-direction: column;
  gap: 5px;
  width: min(232px, calc(100vw - 20px));
  max-height: calc(100% - 82px);
  overflow-y: auto;
  overscroll-behavior: contain;
  pointer-events: none;
  color: ${({ theme }) => theme.colors.white};
  font: 12px ${({ theme }) => theme.font};
  text-shadow: 0 0 3px #00ffff55;
`;
const WalletRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
`;
const Coins = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  color: ${({ theme }) => theme.colors.gold};
  font-size: 19px;
  font-weight: 700;
  line-height: 1.15;
  text-shadow: 0 0 5px #ffcf3866;
`;
const CoinIcon = styled.span`flex: 0 0 auto; font-size: 17px;`;
const CoinBalance = styled.span`min-width: 0; overflow-wrap: anywhere;`;
const Bar = styled.div`
  box-sizing: border-box;
  width: 100%;
  height: 8px;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, .33);
  background: #111827;
`;
const Health = styled.div`
  height: 100%;
  width: ${({ $percent }) => $percent}%;
  background: linear-gradient(90deg, ${({ theme }) => theme.colors.pink}, #0f8);
  transition: width 150ms ease-out;
  @media (prefers-reduced-motion: reduce) { transition: none; }
`;
const HealthRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  min-height: 15px;
  white-space: nowrap;
`;
const Distance = styled.span`color: #b6faff;`;
const SaveButton = styled(GameButton)`
  flex: 0 0 auto;
  pointer-events: auto;
  margin: 0;
  padding: 4px 9px;
  font-size: 11px;
  white-space: nowrap;
`;
const Hint = styled.div`
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: ${({ theme }) => theme.layers.hud};
  font-size: 11px;
  opacity: .55;
  text-align: right;
  pointer-events: none;
  @media (max-width: 600px) { top: auto; right: 10px; bottom: 72px; max-width: 45%; }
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

export default function HUD({ coins = 0, health = 100, maxHealth = 100, scene = 'lobby', distanceMeters = 0, missions, weapon, weaponEnergy, serverTimeOffsetMs = 0, toast, rewardNotification, onRewardNotificationDismiss, onRewardNotificationDisplayed, onSave, saveStatus = '', showSave = true, showHints = true, controls = 'WASD/Arrows move · Space jump · E interact · Click/J attack · 1-9 weapon · T chat · Q lobby · M mute' }) {
  const maximum = Number.isFinite(maxHealth) && maxHealth > 0 ? maxHealth : 0;
  const current = Number.isFinite(health) ? Math.max(0, health) : 0;
  const percent = maximum ? Math.min(100, current / maximum * 100) : 0;
  const balance = typeof coins === 'string' && /^\d+$/.test(coins.trim())
    ? coins.trim()
    : Number.isSafeInteger(Number(coins)) && Number(coins) >= 0 ? String(Number(coins)) : '0';
  return (
    <>
      <HudArea aria-label="Game HUD">
        <WalletRow>
          <Coins aria-label={`${balance} duckcoins`}><CoinIcon aria-hidden="true">🦆</CoinIcon><CoinBalance>{balance}</CoinBalance></Coins>
          {showSave && <SaveButton type="button" onClick={onSave}>{saveStatus || 'SAVE'}</SaveButton>}
        </WalletRow>
        <Bar role="progressbar" aria-label="Health" aria-valuemin={0} aria-valuemax={maximum} aria-valuenow={Math.min(current, maximum)}>
          <Health $percent={percent} />
        </Bar>
        <HealthRow>
          <span>HP {Math.ceil(current)}/{maximum}</span>
          {scene === 'run' && <Distance>{formatDistance(distanceMeters)}</Distance>}
        </HealthRow>
        <MissionTracker scene={scene} distanceMeters={distanceMeters} missionState={missions} />
        <WeaponEnergyHUD weapon={weapon} weaponEnergy={weaponEnergy} serverTimeOffsetMs={serverTimeOffsetMs} />
      </HudArea>
      {showHints && <Hint>{controls}</Hint>}
      {toast && !rewardNotification && <Toast role="status">{toast}</Toast>}
      <RewardNotification
        notification={rewardNotification}
        onDismiss={onRewardNotificationDismiss}
        onDisplayed={onRewardNotificationDisplayed}
      />
    </>
  );
}