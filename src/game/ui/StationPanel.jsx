import React, { useEffect, useState } from 'react';
import styled, { css, keyframes } from 'styled-components';
import GameModal, { ModalCard, ModalGrid } from './GameModal';
import { GameButton } from '../styles';

const TITLES = { hats: 'Hat Shop', wps: 'Weapon Shop', ms: 'Missions' };
const CATALOG_ENDPOINTS = { hats: '/api/catalog/hats', wps: '/api/catalog/weapons' };
const HAT_ICONS = { none: '🦆', cap: '🧢', party: '🎉', top: '🎩', cow: '🤠', halo: '😇', prop: '🚁', wiz: '🧙', viking: '🪖', crown: '👑' };
const HatPreview = styled.div`
  position: relative;
  display: inline-flex;
  width: 58px;
  height: 48px;
  align-items: flex-end;
  justify-content: center;
  font-size: 30px;
  margin-bottom: 4px;
`;
const PreviewHat = styled.span`
  position: absolute;
  top: -3px;
  left: 50%;
  transform: translateX(-50%);
  font-size: 20px;
`;
const WeaponDamage = styled.strong`
  display: block;
  color: #ffd700;
  margin: 4px 0;
`;
const CatalogNotice = styled.p`
  color: #fd0;
  font-size: 11px;
`;
const missionPulse = keyframes`
  0%, 100% { box-shadow: 0 0 0 #fd06; }
  50% { box-shadow: 0 0 18px #fd0a; }
`;
const MissionList = styled(ModalGrid)`
  grid-template-columns: 1fr;
  max-height: 65vh;
  overflow: auto;
  padding: 2px;
`;
const MissionCardFrame = styled(ModalCard)`
  display: grid;
  gap: 7px;
  text-align: left;
  border-color: ${({ $available }) => ($available ? '#0ff8' : '#687080')};
  ${({ $completed }) => $completed && css`animation: ${missionPulse} 700ms ease-out;`}
  @media (prefers-reduced-motion: reduce) { animation: none; }
`;
const MissionHeading = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px;
`;
const MissionReward = styled.strong`
  color: #ffd700;
  white-space: nowrap;
`;
const MissionDescription = styled.p`
  margin: 0;
  color: #c6d1de;
`;
const MissionTrack = styled.div`
  height: 8px;
  overflow: hidden;
  border: 1px solid #33515b;
  border-radius: 999px;
  background: #101923;
`;
const MissionFill = styled.div`
  width: ${({ $percentage }) => `${$percentage}%`};
  height: 100%;
  background: ${({ $available }) => ($available ? 'linear-gradient(90deg, #00aab6, #00ffff)' : '#687080')};
  transition: width 180ms ease-out;
  @media (prefers-reduced-motion: reduce) { transition: none; }
`;
const MissionFooter = styled.div`
  display: flex;
  justify-content: space-between;
  gap: 8px;
  color: #a9bac7;
  font-size: 11px;
`;

function itemIsOwned(inventory, id, price) {
  return price === 0 || inventory.some(item => (typeof item === 'string' ? item : item && item.id) === id);
}

function ShopCard({ item, kind, icon, coins, inventory, equipped, onBuy, onEquip }) {
  const owned = itemIsOwned(inventory, item.id, item.p);
  const selected = equipped === item.id;
  const canBuy = coins >= item.p;
  function handleAction() {
    if (!owned) onBuy(kind, item);
    else onEquip(kind, item.id);
  }
  return (
    <ModalCard key={item.id}>
      {kind === 'hat' ? (
        <HatPreview aria-label={`${item.n} preview`}>
          <span aria-hidden="true">🦆</span>
          {item.id !== 'none' && <PreviewHat aria-hidden="true">{icon}</PreviewHat>}
        </HatPreview>
      ) : <div aria-hidden="true" style={{ fontSize: 28 }}>{icon}</div>}
      <strong>{item.n}</strong>
      {kind === 'weapon' && <WeaponDamage>{item.d} DMG</WeaponDamage>}
      <p>{item.p ? `${item.p} duckcoins` : 'Free starter item'}</p>
      <GameButton disabled={selected || (!owned && !canBuy)} onClick={handleAction}>
        {selected ? 'Equipped' : owned ? 'Equip' : `Buy · ${item.p}`}
      </GameButton>
    </ModalCard>
  );
}

function MissionCard({ mission, completed }) {
  const target = Math.max(1, Number(mission.targetValue) || 1);
  const value = Math.max(0, Math.min(target, Number(mission.progressValue) || 0));
  const available = Boolean(mission.available);
  const distance = mission.eventType === 'run_distance_m';
  const progressText = `${value}/${target}${distance ? ' m' : ''}`;
  const percentage = Math.round((value / target) * 100);
  return (
    <MissionCardFrame key={mission.missionKey} $available={available} $completed={completed}>
      <MissionHeading>
        <strong>{mission.title}</strong>
        <MissionReward>+{mission.rewardCoins} duckcoins</MissionReward>
      </MissionHeading>
      <MissionDescription>{mission.description}</MissionDescription>
      <MissionTrack role="progressbar" aria-label={`${mission.title} progress`} aria-valuemin="0" aria-valuemax={target} aria-valuenow={value}>
        <MissionFill $available={available} $percentage={percentage} />
      </MissionTrack>
      <MissionFooter>
        <span>{available ? progressText : 'Arena combat unavailable'}</span>
        <span>{completed ? 'Completed' : available ? 'In progress' : 'Unavailable'}</span>
      </MissionFooter>
    </MissionCardFrame>
  );
}

export default function StationPanel({ station, coins = 0, inventory = [], equipment = {}, missions = {}, onBuy, onEquip, onClose, onRetryMissions }) {
  const [catalog, setCatalog] = useState({ target: null, status: 'loading', items: [], error: '' });
  const [attempt, setAttempt] = useState(0);
  const target = station && station.a && station.a.target;

  useEffect(() => {
    if (target !== 'hats' && target !== 'wps') return undefined;
    const controller = new AbortController();
    const itemType = target === 'hats' ? 'hat' : 'weapon';
    setCatalog({ target, status: 'loading', items: [], error: '' });
    fetch(CATALOG_ENDPOINTS[target], { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error(`Failed to load ${itemType} catalog.`);
        return response.json();
      })
      .then(result => {
        if (!result || !Array.isArray(result.data)) throw new Error(`Invalid ${itemType} catalog response.`);
        const items = result.data.map(item => target === 'hats' ? {
          id: item.hatKey,
          n: item.name,
          p: Number(item.price),
          renderKey: item.renderKey
        } : {
          id: item.weaponKey,
          n: item.name,
          i: item.icon,
          p: Number(item.price),
          t: item.weaponType === 'melee' ? 'm' : 'r',
          d: Number(item.damage),
          r: item.attackRange === null ? null : Number(item.attackRange),
          cd: Number(item.cooldownTicks),
          sp: item.projectileSpeed === null ? null : Number(item.projectileSpeed),
          n2: Number(item.projectileCount) > 1 ? Number(item.projectileCount) : undefined,
          col: item.projectileColor,
          big: item.isBigProjectile ? 1 : 0,
          attackSound: item.attackSound
        });
        setCatalog({ target, status: 'loaded', items: items, error: '' });
      })
      .catch(error => {
        if (error.name === 'AbortError') return;
        setCatalog({ target, status: 'error', items: [], error: error.message || `Failed to load ${itemType} catalog.` });
      });
    return () => controller.abort();
  }, [target, attempt]);

  if (!TITLES[target]) return null;

  const isHatShop = target === 'hats';
  const catalogMatches = catalog.target === target;
  const catalogStatus = catalogMatches ? catalog.status : 'loading';
  const items = catalogMatches ? catalog.items : [];
  const missionItems = Array.isArray(missions.data) ? missions.data : [];

  return (
    <GameModal open title={TITLES[target]} onClose={onClose}>
      {target === 'ms' ? (
        <>
          {missions.loading && <p role="status">Loading missions…</p>}
          {missions.error && (
            <>
              <p role="alert">{missions.error}</p>
              <GameButton onClick={onRetryMissions}>Retry missions</GameButton>
            </>
          )}
          {!missions.loading && !missions.error && missionItems.length === 0 && <p role="status">No missions are available.</p>}
          {missionItems.length > 0 && <MissionList>{missionItems.map(mission => (
            <MissionCard key={mission.missionKey} mission={mission} completed={missions.recentlyCompleted && missions.recentlyCompleted.includes(mission.missionKey)} />
          ))}</MissionList>}
        </>
      ) : (
        <>
          <p>Duckcoins: {coins}</p>
          <CatalogNotice>Purchases are server-validated; run rewards use bounded client events.</CatalogNotice>
          {catalogStatus === 'loading' && <p role="status">Loading {isHatShop ? 'hat' : 'weapon'} catalog…</p>}
          {catalogStatus === 'error' && (
            <>
              <p role="alert">{catalog.error}</p>
              <GameButton onClick={() => setAttempt(value => value + 1)}>Retry</GameButton>
            </>
          )}
          {catalogStatus === 'loaded' && items.length === 0 && <p role="status">No {isHatShop ? 'hats' : 'weapons'} available.</p>}
          {catalogStatus === 'loaded' && items.length > 0 && (
            <ModalGrid>
              {items.map(item => (
                <ShopCard
                  key={item.id}
                  item={item}
                  kind={isHatShop ? 'hat' : 'weapon'}
                  icon={isHatShop ? HAT_ICONS[item.renderKey] : item.i}
                  coins={coins}
                  inventory={inventory}
                  equipped={equipment[isHatShop ? 'hat' : 'weapon']}
                  onBuy={onBuy}
                  onEquip={onEquip}
                />
              ))}
            </ModalGrid>
          )}
        </>
      )}
    </GameModal>
  );
}