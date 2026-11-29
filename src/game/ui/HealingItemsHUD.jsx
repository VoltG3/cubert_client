import React from 'react';
import styled from 'styled-components';

const Slots = styled.div`
  display: flex;
  flex: 0 0 auto;
  flex-flow: row nowrap;
  gap: 4px;
  width: max-content;
  max-width: 100%;
  overflow: visible;
  pointer-events: auto;
`;
const Slot = styled.button`
  position: relative;
  display: flex;
  flex: 0 0 30px;
  box-sizing: border-box;
  width: 30px;
  height: 34px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
  padding: 1px;
  border: 1px solid ${({ $selected }) => ($selected ? '#70ff9c' : '#1c6b75')};
  border-radius: 4px;
  outline: ${({ $selected }) => ($selected ? '2px solid #a6ffb5' : 'none')};
  outline-offset: ${({ $selected }) => ($selected ? '1px' : '0')};
  color: #eefafa;
  background: ${({ $selected }) => ($selected ? '#143d2b' : '#0b1821')};
  cursor: pointer;
  font: inherit;
  text-shadow: none;
  &:disabled { cursor: not-allowed; }
  &:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
`;
const Icon = styled.span`
  display: inline-flex;
  height: 18px;
  align-items: center;
  justify-content: center;
  color: #c9d0d5;
  font: 17px/1 serif;
  filter: ${({ $empty }) => ($empty ? 'grayscale(1)' : 'none')};
  opacity: ${({ $empty }) => ($empty ? .38 : 1)};
`;
const Quantity = styled.span`
  min-height: 10px;
  color: ${({ $empty }) => ($empty ? '#89949b' : '#fff')};
  font: 700 10px/10px monospace;
`;
const Reserve = styled.span`
  align-self: flex-start;
  color: #9fffb6;
  font: 10px/1.2 monospace;
  white-space: nowrap;
`;
const Tooltip = styled.span`
  position: absolute;
  z-index: 20;
  left: 50%;
  bottom: calc(100% + 5px);
  width: max-content;
  max-width: 190px;
  padding: 5px 7px;
  transform: translateX(-50%);
  border: 1px solid #48ced7;
  border-radius: 4px;
  color: #fff;
  background: #101923;
  font-size: 10px;
  line-height: 1.3;
  opacity: 0;
  pointer-events: none;
  transition: opacity 100ms ease-out;
  ${Slot}:hover &, ${Slot}:focus-visible & { opacity: 1; }
  @media (prefers-reduced-motion: reduce) { transition: none; }
`;
const FirstAidKit = styled.span`
  position: relative;
  box-sizing: border-box;
  width: 18px;
  height: 14px;
  border: 2px solid #e8f4ec;
  border-radius: 3px;
  background: #d7eee0;
  box-shadow: inset 0 0 0 1px #9fb6a5;
  &::before, &::after { content: ''; position: absolute; background: #d33; }
  &::before { width: 8px; height: 3px; left: 3px; top: 4px; }
  &::after { width: 3px; height: 8px; left: 5px; top: 1px; }
`;

function itemIcon(item) {
  if (item.iconKey === 'medkit') return <FirstAidKit aria-hidden="true" />;
  if (item.iconKey === 'apple') return '🍎';
  if (item.iconKey === 'chicken-leg') return '🍗';
  return '✚';
}

export default function HealingItemsHUD({ items = [], inventory = [], selectedItemKey = null, reserveHp = 0, onToggle = () => {} }) {
  const counts = new Map((Array.isArray(inventory) ? inventory : []).map(entry => [entry.itemKey, Number(entry.quantity) || 0]));
  const enabledItems = (Array.isArray(items) ? items : []).filter(item => item && item.isActive !== false);
  if (!enabledItems.length) return null;
  const activeReserve = Number.isFinite(Number(reserveHp)) ? Math.max(0, Number(reserveHp)) : 0;
  return (
    <div role="group" aria-label={`Healing items; active reserve ${activeReserve} HP`} data-game-ui-control>
      <Slots role="group" aria-label="Healing items">
        {enabledItems.map(item => {
          const quantity = counts.get(item.itemKey) || 0;
          const selected = selectedItemKey === item.itemKey;
          const toggleText = selected ? 'HP reserve is active. Click to deactivate it.' : 'Click to activate its HP reserve.';
          const label = `${item.name}, ${quantity} owned, heals ${item.healAmount} HP. ${toggleText}`;
          return (
            <Slot
              key={item.itemKey}
              type="button"
              disabled={quantity < 1 && !selected}
              aria-label={label}
              aria-pressed={selected}
              title={label}
              $selected={selected}
              onClick={() => onToggle(item.itemKey)}
            >
              <Icon aria-hidden="true" $empty={quantity < 1}>{itemIcon(item)}</Icon>
              <Quantity aria-hidden="true" $empty={quantity < 1}>{quantity}</Quantity>
              <Tooltip role="tooltip">{item.name} · +{item.healAmount} HP · {toggleText}</Tooltip>
            </Slot>
          );
        })}
      </Slots>
      <Reserve role="status" aria-label={`Active HP reserve: ${activeReserve} HP`}>Reserve +{activeReserve} HP</Reserve>
    </div>
  );
}