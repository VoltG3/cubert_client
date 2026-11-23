import React from 'react';
import styled from 'styled-components';
import GameModal, { ModalCard, ModalGrid } from './GameModal';
import { GameButton } from '../styles';
import { HATS } from '../data/hats';
import { WP } from '../data/weapons';
import { MS } from '../data/missions';

const TITLES = { hats: 'Hat Shop', wps: 'Weapon Shop', ms: 'Missions' };
const HAT_ICONS = { none: '🦆', cap: '🧢', party: '🎉', top: '🎩', cow: '🤠', halo: '😇', prop: '🚁', wiz: '🧙', viking: '🪖', crown: '👑' };
const MISSION_PROGRESS = { dist: 'Distance', orbs: 'Orbs' };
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
      <p>{item.p ? `${item.p} duckcoins` : 'Free starter item'}</p>
      <GameButton disabled={selected || (!owned && !canBuy)} onClick={handleAction}>
        {selected ? 'Equipped' : owned ? 'Equip' : `Buy · ${item.p}`}
      </GameButton>
    </ModalCard>
  );
}

function MissionCard({ mission, progress = {}, completed }) {
  const available = Object.prototype.hasOwnProperty.call(MISSION_PROGRESS, mission.k);
  const value = mission.k === 'dist' ? Math.min(mission.n, Number(progress.dist) || 0) : Math.min(mission.n, Number(progress.orbs) || 0);
  return (
    <ModalCard key={mission.k}>
      <strong>{mission.t.replace('%n', mission.n)}</strong>
      <p>{available ? `${MISSION_PROGRESS[mission.k]}: ${value}/${mission.n}` : 'Unavailable: multiplayer combat is not implemented.'}</p>
      <p>Reward: {mission.r} duckcoins</p>
      <span>{completed ? 'Completed' : available ? 'In progress' : 'Unavailable'}</span>
    </ModalCard>
  );
}

export default function StationPanel({ station, coins = 0, inventory = [], equipment = {}, missions = {}, onBuy, onEquip, onClose }) {
  const target = station && station.a && station.a.target;
  if (!TITLES[target]) return null;

  const isHatShop = target === 'hats';
  const items = isHatShop ? HATS : WP;
  const completed = new Set(Array.isArray(missions.completed) ? missions.completed : []);
  const progress = missions.progress && typeof missions.progress === 'object' ? missions.progress : {};

  return (
    <GameModal open title={TITLES[target]} onClose={onClose}>
      {target === 'ms' ? (
        <ModalGrid>
          {MS.map(mission => <MissionCard key={mission.k} mission={mission} progress={progress} completed={completed.has(mission.k)} />)}
        </ModalGrid>
      ) : (
        <>
          <p>Duckcoins: {coins}</p>
          <ModalGrid>
            {items.map(item => (
              <ShopCard
                key={item.id}
                item={item}
                kind={isHatShop ? 'hat' : 'weapon'}
                icon={isHatShop ? HAT_ICONS[item.id] : item.i}
                coins={coins}
                inventory={inventory}
                equipped={equipment[isHatShop ? 'hat' : 'weapon']}
                onBuy={onBuy}
                onEquip={onEquip}
              />
            ))}
          </ModalGrid>
        </>
      )}
    </GameModal>
  );
}