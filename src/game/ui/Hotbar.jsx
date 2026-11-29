import React from 'react';
import styled from 'styled-components';
import WeaponSlot from './WeaponSlot';

const Bar = styled.nav`
  position: absolute;
  bottom: 12px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  gap: 6px;
  z-index: ${({ theme }) => theme.layers.hud};
  max-width: calc(100% - 24px);
  overflow-x: auto;
  overscroll-behavior-x: contain;
  scrollbar-color: #00ffff66 transparent;
`;
export default function Hotbar({ items = [], activeId, onSelect, energyByWeapon = {} }) {
  return <Bar aria-label="Weapons" aria-description={`${items.length} owned weapons; scroll horizontally`}>{items.map((item, index) => <WeaponSlot key={item.id} item={item} index={index} active={item.id === activeId} onSelect={onSelect} energy={energyByWeapon[item.id]} />)}</Bar>;
}