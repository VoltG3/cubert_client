import React from 'react';
import styled from 'styled-components';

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
const Slot = styled.button`
  width: 48px;
  height: 48px;
  flex: 0 0 48px;
  border: 2px solid ${({ $active }) => $active ? '#0ff' : '#fff4'};
  box-shadow: ${({ $active }) => $active ? '0 0 10px #0ff' : 'none'};
  background: #0008;
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24px;
  position: relative;
  border-radius: 6px;
  cursor: pointer;
`;
const Number = styled.span`position: absolute; top: 1px; left: 4px; font-size: 10px; opacity: .7;`;

function WeaponSlot({ item, index, active, onSelect }) {
  function handleSelect() { if (onSelect) onSelect(item.id); }
  return (
    <Slot type="button" title={item.name} aria-label={item.name} aria-pressed={active} $active={active} onClick={handleSelect}>
      <Number>{index + 1}</Number>{item.icon}
    </Slot>
  );
}

export default function Hotbar({ items = [], activeId, onSelect }) {
  return <Bar aria-label="Weapons">{items.map((item, index) => <WeaponSlot key={item.id} item={item} index={index} active={item.id === activeId} onSelect={onSelect} />)}</Bar>;
}