import React, { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';

const Picker = styled.div`
  position: relative;
  display: ${({ $hidden }) => $hidden ? 'none' : 'block'};
  color: #f2ffff;
`;
const Trigger = styled.button`
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 7px;
  border: 1px solid #00ffff88;
  border-radius: 3px;
  color: #fff;
  background: #101a28;
  font: inherit;
  text-align: left;
  cursor: pointer;
  &:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
  &:disabled { opacity: .6; cursor: wait; }
`;
const Status = styled.span`
  flex: 0 0 auto;
  color: ${({ $online }) => $online ? '#43e89b' : '#bdc9d2'};
  font-size: 11px;
`;
const Menu = styled.div`
  position: absolute;
  top: calc(100% + 3px);
  left: 0;
  right: 0;
  z-index: 20;
  max-height: 190px;
  overflow: auto;
  border: 1px solid #00ffff88;
  border-radius: 3px;
  background: #08111d;
  box-shadow: 0 5px 14px #000b;
`;
const Option = styled.button`
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 7px;
  border: 0;
  border-bottom: 1px solid #ffffff1a;
  color: #fff;
  background: ${({ $selected }) => $selected ? '#16434a' : 'transparent'};
  font: inherit;
  text-align: left;
  cursor: pointer;
  &:hover, &:focus-visible { outline: none; background: #16434a; }
`;
const Empty = styled.div`padding: 7px; color: #bdc9d2; font-size: 11px;`;

export default function PlayerPicker({
  label,
  players = [],
  selectedId = '',
  onChange,
  socket,
  active = true,
  disabled = false,
  hidden = false,
  onReconnect
}) {
  const [open, setOpen] = useState(false);
  const [presenceRevision, setPresenceRevision] = useState(0);
  const [focusedIndex, setFocusedIndex] = useState(0);
  const presenceOverrides = useRef(new Map());
  const presenceSnapshot = useRef(null);
  const optionRefs = useRef([]);
  const triggerRef = useRef(null);
  const onReconnectRef = useRef(onReconnect);
  onReconnectRef.current = onReconnect;

  useEffect(() => {
    if (!socket || !active) return undefined;
    function onPresence(event) {
      if (!event || event.userId === undefined) return;
      presenceOverrides.current.set(String(event.userId), Boolean(event.online));
      setPresenceRevision(value => value + 1);
    }
    function onPresenceSnapshot(snapshot) {
      if (!snapshot || !Array.isArray(snapshot.userIds)) return;
      presenceSnapshot.current = new Set(snapshot.userIds.map(String));
      presenceOverrides.current.clear();
      setPresenceRevision(value => value + 1);
    }
    function onConnect() {
      if (onReconnectRef.current) onReconnectRef.current();
    }
    socket.on('chat:presence', onPresence);
    socket.on('chat:presence:snapshot', onPresenceSnapshot);
    socket.on('connect', onConnect);
    return () => {
      socket.off('chat:presence', onPresence);
      socket.off('chat:presence:snapshot', onPresenceSnapshot);
      socket.off('connect', onConnect);
    };
  }, [socket, active]);

  const orderedPlayers = players.map(player => {
    const userId = String(player.userId);
    const online = presenceOverrides.current.has(userId)
      ? presenceOverrides.current.get(userId)
      : presenceSnapshot.current
        ? presenceSnapshot.current.has(userId)
        : Boolean(player.online);
    return { ...player, online };
  }).sort((first, second) => Number(second.online) - Number(first.online) ||
    String(first.displayName).localeCompare(String(second.displayName)));
  const selected = orderedPlayers.find(player => String(player.userId) === String(selectedId));

  useEffect(() => {
    if (open && optionRefs.current[focusedIndex]) optionRefs.current[focusedIndex].focus();
  }, [open, focusedIndex, orderedPlayers.length, presenceRevision]);

  function choosePlayer(player) {
    if (onChange) onChange(String(player.userId));
    setOpen(false);
    if (triggerRef.current) triggerRef.current.focus();
  }

  function handleTriggerKeyDown(event) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    setFocusedIndex(event.key === 'ArrowUp' ? Math.max(0, orderedPlayers.length - 1) : 0);
    setOpen(true);
  }

  function handleOptionKeyDown(event, index) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      const next = event.key === 'Home' ? 0
        : event.key === 'End' ? orderedPlayers.length - 1
          : Math.max(0, Math.min(orderedPlayers.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1)));
      setFocusedIndex(next);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      if (triggerRef.current) triggerRef.current.focus();
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (orderedPlayers[index]) choosePlayer(orderedPlayers[index]);
    }
  }

  return (
    <Picker $hidden={hidden} hidden={hidden}>
      <Trigger
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-options`}
        disabled={disabled}
        onClick={() => setOpen(value => !value)}
        onKeyDown={handleTriggerKeyDown}
      >
        <span>{selected ? selected.displayName : 'Choose player…'}</span>
        {selected && <Status $online={selected.online}>{selected.online ? 'online' : 'offline'}</Status>}
      </Trigger>
      {open && !disabled && <Menu id={`${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-options`} role="listbox" aria-label={`${label} options`}>
        {orderedPlayers.length ? orderedPlayers.map((player, index) => {
          const isSelected = String(player.userId) === String(selectedId);
          return <Option
            key={player.userId}
            ref={element => { optionRefs.current[index] = element; }}
            type="button"
            role="option"
            aria-label={`${player.displayName} ${player.online ? 'online' : 'offline'}`}
            aria-selected={isSelected}
            $selected={isSelected}
            onClick={() => choosePlayer(player)}
            onKeyDown={event => handleOptionKeyDown(event, index)}
          >
            <span>{player.displayName}</span>
            <Status $online={player.online}>{player.online ? 'online' : 'offline'}</Status>
          </Option>;
        }) : <Empty role="option" aria-selected="false">No players available</Empty>}
      </Menu>}
    </Picker>
  );
}