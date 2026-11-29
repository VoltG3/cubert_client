import React, { useEffect, useRef, useState } from 'react';
import styled, { keyframes } from 'styled-components';
import { GameButton } from '../styles';
import MissionTracker from './MissionTracker';
import { formatDistance } from './missionTracker';
import RewardNotification from './RewardNotification';
import WeaponEnergyHUD from './WeaponEnergyHUD';
import HealingItemsHUD from './HealingItemsHUD';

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
const healPlusTravel = keyframes`
  0% { opacity: 0; transform: translateX(0) scale(.8); }
  18% { opacity: 1; }
  82% { opacity: .9; }
  100% { opacity: 0; transform: translateX(112px) scale(1.05); }
`;
const reservePlusTravel = keyframes`
  from { left: 0%; opacity: 0; }
  12% { opacity: 1; }
  88% { opacity: .9; }
  to { left: 100%; opacity: 0; }
`;
const Bar = styled.div`
  position: relative;
  box-sizing: border-box;
  width: 100%;
  height: 8px;
  overflow: hidden;
  isolation: isolate;
  border: 1px solid rgba(255, 255, 255, .33);
  background: #111827;
`;
const Health = styled.div`
  position: relative;
  z-index: 0;
  height: 100%;
  width: ${({ $percent }) => $percent}%;
  background: linear-gradient(90deg, ${({ theme }) => theme.colors.pink}, #0f8);
  transition: width 750ms ease-out;
  @media (prefers-reduced-motion: reduce) { transition: none; }
`;
const HealPlus = styled.span`
  position: absolute;
  z-index: 1;
  top: 0;
  left: ${({ $start }) => $start}%;
  color: #eaffee;
  font: 800 7px/6px monospace;
  text-shadow: 0 0 3px #30ff78;
  pointer-events: none;
  animation: ${healPlusTravel} 800ms ease-out ${({ $delay }) => $delay}ms both;
  @media (prefers-reduced-motion: reduce) { animation: none; opacity: .8; }
`;
const ReservePlus = styled.span`
  position: absolute;
  z-index: 2;
  top: 0;
  left: 0;
  color: ${({ $index }) => ($index % 2 ? '#f5fff7' : '#45ff78')};
  font: 800 7px/6px monospace;
  text-shadow: 0 0 3px #30ff78;
  pointer-events: none;
  animation: ${reservePlusTravel} 1500ms linear ${({ $index }) => $index * -250}ms infinite;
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

export default function HUD({ coins = 0, health = 100, maxHealth = 100, reserveHp = 0, scene = 'lobby', distanceMeters = 0, missions, weapon, weaponEnergy, healingItems = [], healingInventory = [], selectedHealingItemKey = null, onToggleAutoHeal = () => {}, healingEvent = null, healingEvents = [], serverTimeOffsetMs = 0, toast, rewardNotification, onRewardNotificationDismiss, onRewardNotificationDisplayed, onSave, saveStatus = '', showSave = true, showHints = true, controls = 'WASD/Arrows move · Space jump · E interact · Click/J attack · 1-9 weapon · T chat · Q lobby · M sound' }) {
  const [visibleHealingEvents, setVisibleHealingEvents] = useState([]);
  const healingEventIds = useRef(new Set());
  const healingTimers = useRef(new Map());
  const healingSequence = useRef(0);
  const incomingHealingEvents = (Array.isArray(healingEvents) ? healingEvents : []).concat(healingEvent ? [healingEvent] : [])
    .filter(event => event && event.scene === scene && typeof event.eventId === 'string');
  const healingEventsKey = incomingHealingEvents.map(event => event.eventId).join('|');

  useEffect(() => {
    healingTimers.current.forEach(timer => window.clearTimeout(timer));
    healingTimers.current.clear();
    healingEventIds.current.clear();
    setVisibleHealingEvents([]);
  }, [scene]);

  useEffect(() => {
    incomingHealingEvents.forEach(confirmedEvent => {
      if (healingEventIds.current.has(confirmedEvent.eventId)) return;
      healingEventIds.current.add(confirmedEvent.eventId);
      if (healingEventIds.current.size > 64) healingEventIds.current.delete(healingEventIds.current.values().next().value);
      const sequence = healingSequence.current++;
      const animation = { eventId: confirmedEvent.eventId, offset: sequence % 3, delay: sequence % 3 * 70 };
      setVisibleHealingEvents(current => current.concat(animation));
      const timer = window.setTimeout(() => {
        healingTimers.current.delete(confirmedEvent.eventId);
        setVisibleHealingEvents(current => current.filter(event => event.eventId !== confirmedEvent.eventId));
      }, 850 + animation.delay);
      healingTimers.current.set(confirmedEvent.eventId, timer);
    });
  }, [healingEventsKey, scene]);

  useEffect(() => () => {
    healingTimers.current.forEach(timer => window.clearTimeout(timer));
    healingTimers.current.clear();
  }, []);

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
        <Bar role="progressbar" aria-label="Health" aria-valuemin={0} aria-valuemax={maximum} aria-valuenow={Math.min(current, maximum)} data-reserve-active={Number(reserveHp) > 0 ? 'true' : 'false'}>
          <Health $percent={percent} />
          {Number(reserveHp) > 0 && (
            <span aria-hidden="true">
              {Array.from({ length: 6 }, (_, index) => <ReservePlus key={index} data-reserve-plus $index={index}>+</ReservePlus>)}
            </span>
          )}
          {visibleHealingEvents.length > 0 && (
            <span aria-hidden="true">
              {visibleHealingEvents.map(event => [0, 1, 2].map(index => (
                <HealPlus key={`${event.eventId}-${index}`} data-healing-plus $start={6 + index * 10 + event.offset * 2} $delay={event.delay}>+</HealPlus>
              )))}
            </span>
          )}
        </Bar>
        <HealthRow>
          <span>HP {Math.ceil(current)}/{maximum}</span>
          {scene === 'run' && <Distance>{formatDistance(distanceMeters)}</Distance>}
        </HealthRow>
        <MissionTracker scene={scene} distanceMeters={distanceMeters} missionState={missions} />
        <WeaponEnergyHUD weapon={weapon} weaponEnergy={weaponEnergy} serverTimeOffsetMs={serverTimeOffsetMs} />
        <HealingItemsHUD items={healingItems} inventory={healingInventory} selectedItemKey={selectedHealingItemKey} reserveHp={reserveHp} onToggle={onToggleAutoHeal} />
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