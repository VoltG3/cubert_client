import React, { useEffect, useState } from 'react';
import styled, { css, keyframes } from 'styled-components';
import { apiFetch as fetch } from '../../api/client';
import GameModal, { ModalCard, ModalGrid } from './GameModal';
import { GameButton } from '../styles';

const TITLES = { hats: 'Hat Shop', accessories: 'Accessories', items: 'Items Shop', wps: 'Weapon Shop', ms: 'Missions' };
const CATALOG_ENDPOINTS = { hat: '/api/catalog/hats', accessory: '/api/catalog/accessories', healing: '/api/catalog/healing-items', weapon: '/api/catalog/weapons' };
const HAT_ICONS = { none: '🦆', cap: '🧢', party: '🎉', top: '🎩', cow: '🤠', halo: '😇', prop: '🚁', wiz: '🧙', viking: '🪖', crown: '👑' };
const HEALING_ICONS = { apple: '🍎', 'chicken-leg': '🍗' };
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
const HealingAmount = styled.strong`
  display: block;
  color: #8dffa0;
  margin: 4px 0;
`;
const HealingShopCard = styled(ModalCard)`
  display: flex;
  min-height: 202px;
  box-sizing: border-box;
  flex-direction: column;
  align-items: center;
  > strong { min-height: 28px; display: flex; align-items: center; }
`;
const HealingBuyButton = styled(GameButton)`
  box-sizing: border-box;
  width: 100%;
  min-height: 34px;
  margin: auto 0 0;
  padding: 6px 4px;
  font-size: 11px;
  letter-spacing: .02em;
  white-space: nowrap;
`;
const HealingIcon = styled.span`
  display: inline-flex;
  width: 32px;
  height: 32px;
  align-items: center;
  justify-content: center;
  font-size: 24px;
  filter: none;
  opacity: 1;
`;
const FirstAidKit = styled.span`
  position: relative;
  display: inline-block;
  width: 24px;
  height: 19px;
  border: 2px solid #e8f4ec;
  border-radius: 3px;
  background: #d7eee0;
  box-shadow: inset 0 0 0 1px #9fb6a5;
  &::before, &::after { content: ''; position: absolute; background: #e33; }
  &::before { width: 12px; height: 3px; left: 4px; top: 7px; }
  &::after { width: 3px; height: 12px; left: 8px; top: 3px; }
`;
const missionPulse = keyframes`
  0%, 100% { box-shadow: 0 0 0 #fd06; }
  50% { box-shadow: 0 0 18px #fd0a; }
`;
const MissionList = styled(ModalGrid)`
  grid-template-columns: 1fr;
  max-height: min(58vh, 560px);
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 2px;
`;
const MissionCategoryNav = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 8px;
`;
const MissionCategoryButton = styled.button`
  flex: 1 1 145px;
  min-width: 0;
  padding: 7px 8px;
  border: 1px solid ${({ $selected }) => ($selected ? '#00ffff' : '#0ff6')};
  border-radius: 5px;
  color: ${({ theme }) => theme.colors.white};
  background: ${({ $selected }) => ($selected ? '#07323b' : '#101923')};
  font: 11px ${({ theme }) => theme.font};
  text-align: left;
  cursor: pointer;
  &:hover, &:focus-visible { border-color: #00ffff; outline: 1px solid #00ffff66; }
`;
const MissionViewHeading = styled.h3`
  margin: 4px 0 8px;
  color: #00ffff;
  font: 12px monospace;
  letter-spacing: .08em;
`;
const MissionBack = styled(GameButton)`
  margin: 0 0 8px;
  padding: 5px 8px;
  font-size: 11px;
`;
const MissionCardFrame = styled(ModalCard)`
  display: grid;
  position: relative;
  overflow: hidden;
  gap: 7px;
  text-align: left;
  border-color: ${({ $available, $completed, $locked }) => ($completed ? '#58a875' : $locked || !$available ? '#687080' : '#0ff8')};
  background: ${({ $completed, theme }) => ($completed ? '#10241d' : theme.colors.card)};
  opacity: ${({ $completed, $locked }) => ($completed || $locked ? .88 : 1)};
  ${({ $pulse }) => $pulse && css`animation: ${missionPulse} 700ms ease-out;`}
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
  background: ${({ $available, $completed }) => ($completed || !$available ? '#687080' : 'linear-gradient(90deg, #00aab6, #00ffff)')};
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
const CompleteStamp = styled.strong`
  position: absolute;
  z-index: 2;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%) rotate(-18deg);
  border: 2px solid #72df8a;
  padding: 3px 12px;
  color: #8be59d;
  background: #10241dcc;
  font-size: 19px;
  letter-spacing: .12em;
  opacity: .48;
  pointer-events: none;
`;
const MissionCardContent = styled.div`
  position: relative;
  z-index: 1;
`;

function itemIsOwned(inventory, id, price) {
  return price === 0 || inventory.some(item => (typeof item === 'string' ? item : item && item.id) === id);
}

function ShopCard({ item, kind, icon, coins, inventory, healingInventory, equipped, onBuy, onEquip }) {
  const ownedQuantity = kind === 'healing'
    ? (Array.isArray(healingInventory) ? healingInventory.find(entry => entry && entry.itemKey === item.id)?.quantity : 0) || 0
    : itemIsOwned(inventory, item.id, item.p) ? 1 : 0;
  const owned = ownedQuantity > 0;
  const selected = equipped === item.id;
  const canBuy = coins >= item.p;
  const Card = kind === 'healing' ? HealingShopCard : ModalCard;
  function handleAction() {
    if (kind === 'healing') {
      if (canBuy) onBuy(kind, item);
      return;
    }
    if (!owned) onBuy(kind, item);
    else onEquip(kind, item.id);
  }
  return (
    <Card key={item.id} data-healing-item={kind === 'healing' ? item.id : undefined}>
      {kind === 'healing' ? (
        <HealingIcon role="img" aria-label={`${item.n} icon`}>
          {item.iconKey === 'medkit' ? <FirstAidKit aria-hidden="true" /> : icon || '✚'}
        </HealingIcon>
      ) : kind === 'hat' || kind === 'accessory' ? (
        <HatPreview aria-label={`${item.n} preview`}>
          <span aria-hidden="true">🦆</span>
          {kind === 'hat' && item.id !== 'none' && <PreviewHat aria-hidden="true">{icon}</PreviewHat>}
        </HatPreview>
      ) : <div aria-hidden="true" style={{ fontSize: 28 }}>{icon}</div>}
      <strong>{item.n}</strong>
      {kind === 'healing' && <HealingAmount>+{item.healAmount} HP</HealingAmount>}
      {kind === 'weapon' && <WeaponDamage>{item.d} DMG</WeaponDamage>}
      <p>{item.p ? `${item.p} duckcoins` : 'Free starter item'}</p>
      {kind === 'healing' && <span aria-label={`${ownedQuantity} owned`}>Owned: {ownedQuantity}</span>}
      {kind === 'healing' ? (
        <HealingBuyButton type="button" disabled={!canBuy} onClick={handleAction}>BUY · {item.p}</HealingBuyButton>
      ) : (
        <GameButton type="button" disabled={selected || (!owned && !canBuy)} onClick={handleAction}>
          {selected ? 'Equipped' : owned ? 'Equip' : `Buy · ${item.p}`}
        </GameButton>
      )}
    </Card>
  );
}

const ROMAN_TIERS = Object.freeze(['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']);

function romanTier(tier) {
  return ROMAN_TIERS[Number(tier) - 1] || String(tier);
}

function MissionCard({ mission, category, recentlyCompleted = [] }) {
  const target = Math.max(1, Number(mission.targetValue) || 1);
  const completed = Boolean(mission.completed);
  const locked = Boolean(mission.locked);
  const value = completed ? target : locked ? 0 : Math.max(0, Math.min(target, Number(category.cumulativeProgress) || 0));
  const available = Boolean(mission.available);
  const distance = mission.eventType === 'run_distance_m';
  const progressText = `${value}/${target}${distance ? ' m' : ''}`;
  const percentage = Math.round((value / target) * 100);
  const legacyRewardUnknown = completed && mission.provenance === 'legacy_progress';
  const reward = completed && mission.awardedCoins !== null && mission.awardedCoins !== undefined
    ? Number(mission.awardedCoins)
    : Number(mission.rewardCoins) || 0;
  const rewardLabel = legacyRewardUnknown ? 'Prior reward unknown' : `+${reward} duckcoins`;
  const statusText = legacyRewardUnknown ? 'Completed from saved progress · prior award amount unknown'
    : completed ? `Completed · +${reward} duckcoins`
    : locked ? `Locked · complete tier ${romanTier(category.currentTier)} first`
      : !available ? 'Unavailable · authoritative gameplay support is not implemented'
        : mission.status === 'pending' ? 'Ready for next verified event'
          : 'In progress';
  return (
    <MissionCardFrame key={mission.missionKey} $available={available} $completed={completed} $locked={locked} $pulse={completed && recentlyCompleted.includes(mission.missionKey)}>
      {completed && <CompleteStamp aria-hidden="true">COMPLETE</CompleteStamp>}
      <MissionCardContent>
        <MissionHeading>
          <strong>Tier {romanTier(mission.tier)} · {mission.title}</strong>
          <MissionReward>{rewardLabel}</MissionReward>
        </MissionHeading>
        <MissionDescription>{mission.description}</MissionDescription>
        <MissionTrack role="progressbar" aria-label={`${mission.title} tier ${romanTier(mission.tier)} progress`} aria-valuemin="0" aria-valuemax={target} aria-valuenow={value} aria-valuetext={`${progressText}; ${statusText}`}>
          <MissionFill $available={available && !locked} $completed={completed} $percentage={percentage} />
        </MissionTrack>
        <MissionFooter>
          <span>{completed || available ? progressText : 'Arena combat unavailable'}</span>
          <span>{statusText}</span>
        </MissionFooter>
      </MissionCardContent>
    </MissionCardFrame>
  );
}

export default function StationPanel({ station, coins = 0, inventory = [], healingInventory = [], equipment = {}, missions = {}, onBuy, onEquip, onClose, onRetryMissions }) {
  const [catalog, setCatalog] = useState({ target: null, status: 'loading', items: [], error: '' });
  const [attempt, setAttempt] = useState(0);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const target = station && station.a && station.a.target;

  useEffect(() => {
    setSelectedCategory(null);
  }, [target]);

  useEffect(() => {
    if (!['hats', 'accessories', 'items', 'wps'].includes(target)) return undefined;
    const controller = new AbortController();
    const itemType = target === 'hats' ? 'hat' : target === 'accessories' ? 'accessory' : target === 'items' ? 'healing' : 'weapon';
    const catalogKey = `${target}:${itemType}`;
    setCatalog({ target: catalogKey, status: 'loading', items: [], error: '' });
    fetch(CATALOG_ENDPOINTS[itemType], { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error(`Failed to load ${itemType} catalog.`);
        return response.json();
      })
      .then(result => {
        if (!result || !Array.isArray(result.data)) throw new Error(`Invalid ${itemType} catalog response.`);
        const items = result.data.map(item => itemType === 'hat' ? {
          id: item.hatKey,
          n: item.name,
          p: Number(item.price),
          renderKey: item.renderKey
        } : itemType === 'accessory' ? {
          id: item.accessoryKey,
          n: item.name,
          p: Number(item.price),
          renderKey: item.renderKey
        } : itemType === 'healing' ? {
          id: item.itemKey,
          n: item.name,
          p: Number(item.price),
          healAmount: Number(item.healAmount),
          iconKey: item.iconKey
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
        setCatalog({ target: catalogKey, status: 'loaded', items: items, error: '' });
      })
      .catch(error => {
        if (error.name === 'AbortError') return;
        setCatalog({ target: catalogKey, status: 'error', items: [], error: error.message || `Failed to load ${itemType} catalog.` });
      });
    return () => controller.abort();
  }, [target, attempt]);

  if (!TITLES[target]) return null;

  const itemType = target === 'hats' ? 'hat' : target === 'accessories' ? 'accessory' : target === 'items' ? 'healing' : 'weapon';
  const catalogMatches = catalog.target === `${target}:${itemType}`;
  const catalogStatus = catalogMatches ? catalog.status : 'loading';
  const items = catalogMatches ? catalog.items : [];
  const missionCategories = Array.isArray(missions.categories) ? missions.categories : [];
  const selected = missionCategories.find(category => category.categoryKey === selectedCategory);

  function selectMissionCategory(categoryKey) {
    setSelectedCategory(current => current === categoryKey ? null : categoryKey);
  }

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
          {!missions.loading && !missions.error && missionCategories.length === 0 && <p role="status">No missions are available.</p>}
          {missionCategories.length > 0 && (
            <>
              <MissionCategoryNav aria-label="Mission categories">
                {missionCategories.map(category => (
                  <MissionCategoryButton
                    key={category.categoryKey}
                    type="button"
                    $selected={selectedCategory === category.categoryKey}
                    aria-pressed={selectedCategory === category.categoryKey}
                    onClick={() => selectMissionCategory(category.categoryKey)}
                  >
                    <strong>{category.title}</strong><br />
                    <span>{category.completedCount}/{category.totalCount} complete</span>
                  </MissionCategoryButton>
                ))}
              </MissionCategoryNav>
              {selected ? (
                <>
                  <MissionBack type="button" onClick={() => setSelectedCategory(null)}>Back to active missions</MissionBack>
                  <MissionList role="region" aria-label={`${selected.title} mission tiers`}>
                    {selected.tiers.map(mission => <MissionCard key={mission.missionKey} mission={mission} category={selected} recentlyCompleted={missions.recentlyCompleted || []} />)}
                  </MissionList>
                </>
              ) : (
                <>
                  <MissionViewHeading>ACTIVE MISSIONS</MissionViewHeading>
                  <MissionList role="region" aria-label="Active missions">
                    {missionCategories.map(category => {
                      const mission = category.tiers.find(tier => tier.isCurrent);
                      if (!mission) return <p key={category.categoryKey} role="status">{category.title}: All missions complete</p>;
                      return <MissionCard key={mission.missionKey} mission={mission} category={category} recentlyCompleted={missions.recentlyCompleted || []} />;
                    })}
                  </MissionList>
                </>
              )}
            </>
          )}
        </>
      ) : (
        <>
          <p>Duckcoins: {coins}</p>
          {catalogStatus === 'loading' && <p role="status">Loading {itemType} catalog…</p>}
          {catalogStatus === 'error' && (
            <>
              <p role="alert">{catalog.error}</p>
              <GameButton onClick={() => setAttempt(value => value + 1)}>Retry</GameButton>
            </>
          )}
          {catalogStatus === 'loaded' && items.length === 0 && <p role="status">No {itemType}s available.</p>}
          {catalogStatus === 'loaded' && items.length > 0 && (
            <ModalGrid>
              {items.map(item => (
                <ShopCard
                  key={item.id}
                  item={item}
                  kind={itemType}
                  icon={itemType === 'hat' ? HAT_ICONS[item.renderKey] : itemType === 'healing' ? HEALING_ICONS[item.iconKey] : item.i}
                  coins={coins}
                  inventory={inventory}
                  healingInventory={healingInventory}
                  equipped={equipment[itemType]}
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