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

export default function StationPanel({ station, coins = 0, inventory = [], equipment = {}, missions = {}, onBuy, onEquip, onClose, onRetryMissions }) {
  const [catalog, setCatalog] = useState({ target: null, status: 'loading', items: [], error: '' });
  const [attempt, setAttempt] = useState(0);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const target = station && station.a && station.a.target;

  useEffect(() => {
    setSelectedCategory(null);
  }, [target]);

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