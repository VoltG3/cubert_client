import React from 'react';
import styled from 'styled-components';

const Slot = styled.button`
  width: 48px;
  height: 48px;
  flex: 0 0 48px;
  overflow: hidden;
  border: 2px solid ${({ $active }) => $active ? '#0ff' : '#fff4'};
  box-shadow: ${({ $active }) => $active ? '0 0 10px #0ff' : 'none'};
  background: #0008;
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
  border-radius: 6px;
  cursor: pointer;
  &:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
`;
const ChargeFill = styled.span`
  position: absolute;
  inset: auto 0 0;
  height: ${({ $percent }) => $percent}%;
  background: #32e878;
  opacity: .2;
  pointer-events: none;
`;
const SlotIndex = styled.span`position: absolute; z-index: 1; top: 1px; left: 4px; font-size: 10px; opacity: .7;`;
const Icon = styled.span`position: relative; z-index: 1; font-size: 24px;`;
const ChargeCount = styled.span`
  position: absolute;
  z-index: 1;
  right: 3px;
  bottom: 1px;
  font: 9px monospace;
  color: #c9ffd8;
  text-shadow: 0 1px 2px #000;
`;

export default function WeaponSlot({ item, index, active, onSelect, energy }) {
  function handleSelect() { if (onSelect) onSelect(item.id); }
  const hasEnergy = energy && Number.isFinite(energy.charges) && Number.isFinite(energy.maxCharges);
  const chargePercent = hasEnergy ? Math.max(0, Math.min(100, energy.charges / Math.max(1, energy.maxCharges) * 100)) : 0;
  const label = hasEnergy ? `${item.name}, ${energy.charges} of ${energy.maxCharges} charges` : item.name;
  return (
    <Slot type="button" title={label} aria-label={label} aria-keyshortcuts={index < 9 ? String(index + 1) : undefined} aria-pressed={active} $active={active} onClick={handleSelect}>
      <ChargeFill aria-hidden="true" $percent={chargePercent} />
      <SlotIndex aria-hidden="true">{index < 9 ? index + 1 : ''}</SlotIndex>
      <Icon aria-hidden="true">{item.icon}</Icon>
      {hasEnergy && <ChargeCount aria-hidden="true">{energy.charges}/{energy.maxCharges}</ChargeCount>}
    </Slot>
  );
}