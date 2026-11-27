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
  max-width: 100%;
  overflow-x: auto;
`;
export default function Hotbar({ items = [], activeId, onSelect, energyByWeapon = {} }) {
  return <Bar aria-label="Weapons">{items.map((item, index) => <WeaponSlot key={item.id} item={item} index={index} active={item.id === activeId} onSelect={onSelect} energy={energyByWeapon[item.id]} />)}</Bar>;
}