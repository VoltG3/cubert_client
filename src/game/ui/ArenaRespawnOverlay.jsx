import React, { useEffect, useState } from 'react';
import styled from 'styled-components';

const Overlay = styled.aside`
  position: absolute;
  top: 50%;
  left: 50%;
  z-index: ${({ theme }) => theme.layers.toast};
  transform: translate(-50%, -50%);
  padding: 14px 20px;
  border: 1px solid rgba(255, 255, 255, .28);
  background: rgba(8, 12, 24, .86);
  color: #fff;
  font: 15px ${({ theme }) => theme.font};
  text-align: center;
  pointer-events: none;
  @media (max-width: 600px) { top: 50%; }
`;

export default function ArenaRespawnOverlay({ arenaState, serverTimeOffsetMs = 0 }) {
  const [now, setNow] = useState(Date.now());
  const defeated = Boolean(arenaState && !arenaState.alive && Number.isFinite(arenaState.respawnAt));
  const protectionUntil = arenaState && Number.isFinite(arenaState.spawnProtectionUntil) ? arenaState.spawnProtectionUntil : null;
  const protectionActive = Boolean(arenaState && arenaState.alive && protectionUntil > Date.now() + serverTimeOffsetMs);
  useEffect(() => {
    if (!defeated && !protectionActive) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(timer);
  }, [defeated, protectionActive, arenaState && arenaState.respawnAt, protectionUntil, serverTimeOffsetMs]);

  if (!arenaState) return null;
  const serverNow = now + (Number.isFinite(serverTimeOffsetMs) ? serverTimeOffsetMs : 0);
  if (defeated) {
    const remaining = Math.max(0, arenaState.respawnAt - serverNow);
    return <Overlay role="status" aria-live="polite">Knocked out · respawning in {(remaining / 1000).toFixed(1)}s</Overlay>;
  }
  const protectionRemaining = Math.max(0, Number(arenaState.spawnProtectionUntil) - serverNow);
  if (protectionRemaining <= 0) return null;
  return <Overlay role="status" aria-live="polite">Spawn protection · {(protectionRemaining / 1000).toFixed(1)}s</Overlay>;
}