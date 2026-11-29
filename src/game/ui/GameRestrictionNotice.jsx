import React, { useEffect, useState } from 'react';
import styled from 'styled-components';

const Notice = styled.div`
  position: absolute;
  top: 64px;
  left: 50%;
  z-index: 35;
  max-width: min(620px, calc(100% - 32px));
  transform: translateX(-50%);
  padding: 9px 12px;
  border: 1px solid ${({ $active }) => $active ? '#ffcf38' : '#43e89b'};
  border-radius: 4px;
  color: #fff;
  background: #10131eeF;
  box-shadow: 0 0 12px #0009;
  font: 12px monospace;
  text-align: center;
  pointer-events: none;
`;

function countdown(milliseconds) {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}

export default function GameRestrictionNotice({ restriction, onExpire }) {
  const [now, setNow] = useState(Date.now());
  const expiresAt = restriction && new Date(restriction.expiresAt).getTime();
  const active = restriction && restriction.status === 'active' && Number.isFinite(expiresAt) && expiresAt > now;

  useEffect(() => {
    if (!active) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [active, expiresAt]);

  useEffect(() => {
    if (!active && restriction && restriction.status === 'active' && Number.isFinite(expiresAt) && expiresAt <= now && onExpire) onExpire();
  }, [active, expiresAt, now, onExpire, restriction]);

  if (!restriction) return null;
  if (active) return <Notice role="alert" $active>You cannot play until this temporary restriction ends. Time remaining: {countdown(expiresAt - now)}. Chat remains available.</Notice>;
  if (restriction.status === 'released') return <Notice role="status">Your game restriction was lifted. You can play again. Chat remains available.</Notice>;
  if (restriction.status === 'expired' || restriction.status === 'active') return <Notice role="status">Your game restriction has ended. You can play again. Chat remains available.</Notice>;
  return null;
}