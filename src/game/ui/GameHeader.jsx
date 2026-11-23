import React, { useEffect, useState } from 'react';
import styled from 'styled-components';
import { GameButton } from '../styles';

const HeaderBar = styled.header`
  position: relative;
  z-index: 30;
  flex: 0 0 auto;
  min-height: 54px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 14px;
  color: ${({ theme }) => theme.colors.text};
  background: rgba(5, 5, 16, .9);
  border-bottom: 1px solid ${({ theme }) => theme.colors.cyan};
  box-shadow: 0 0 14px #00ffff33;
  font: 12px monospace;
  @media (max-width: 720px) { flex-wrap: wrap; padding: 8px; }
`;
const Brand = styled.div`
  display: flex;
  flex-direction: column;
  min-width: max-content;
  strong { color: ${({ theme }) => theme.colors.cyan}; font-size: 15px; letter-spacing: 2px; }
  span { color: ${({ theme }) => theme.colors.muted}; margin-top: 3px; }
`;
const Presence = styled.div`
  min-width: 120px;
  text-align: center;
  color: ${({ theme }) => theme.colors.muted};
  p { margin: 3px; }
  [data-connected='true'] { color: #43e89b; }
`;
const RoomInfo = styled.div`color: ${({ theme }) => theme.colors.gold}; min-width: max-content;`;
const Actions = styled.div`display: flex; gap: 6px; align-items: center;`;
const HeaderButton = styled(GameButton)`margin: 0; padding: 5px 9px; font-size: 11px;`;

export default function GameHeader({ user, onExpired, onLogout, roomId, playerCount = 0, onLeaveRoom, onLeaveScene, scene = 'lobby', isGameActive = false, multiplayerStatus = '', muted = false, onToggleSound }) {
  const [users, setUsers] = useState(null);
  const [presenceStatus, setPresenceStatus] = useState('connecting');

  useEffect(() => {
    let active = true;
    async function checkSession() {
      try {
        const response = await fetch('/api/auth/me', { cache: 'no-store' });
        if (active && response.status === 401) onExpired();
      } catch {
        // A temporary connection failure does not invalidate the session.
      }
    }
    setUsers(null);
    setPresenceStatus('connecting');
    const source = new EventSource('/api/auth/presence');
    source.onopen = () => { if (active) setPresenceStatus('connected'); };
    source.onmessage = event => {
      try {
        const data = JSON.parse(event.data);
        if (active && data && Array.isArray(data.users)) setUsers(data.users);
      } catch {
        // Ignore malformed events and wait for the next snapshot.
      }
    };
    source.onerror = () => {
      if (active) {
        setUsers(null);
        setPresenceStatus('disconnected');
      }
      checkSession();
    };
    window.addEventListener('focus', checkSession);
    return () => {
      active = false;
      window.removeEventListener('focus', checkSession);
      source.onopen = null;
      source.onmessage = null;
      source.onerror = null;
      source.close();
    };
  }, [user.id, onExpired]);

  const others = users && users.filter(other => String(other.id) !== String(user.id));
  return (
    <HeaderBar aria-label="Bubble Runner header">
      <Brand><strong>BUBBLE RUNNER</strong><span>{user.username} · {user.role}</span></Brand>
      <Presence aria-label="User presence">
        <p data-connected={presenceStatus === 'connected'}>{presenceStatus === 'connected' ? 'Connected' : presenceStatus === 'connecting' ? 'Connecting' : 'Disconnected'}</p>
        {presenceStatus === 'connected' && (others === null ? <p>Waiting for the user list.</p> : others.length ? (
          <p>Online: {others.map(other => other.username).join(', ')}</p>
        ) : <p>No other users are online.</p>)}
      </Presence>
      <RoomInfo>{roomId ? `Room ${roomId} · ${playerCount}/8` : multiplayerStatus}</RoomInfo>
      <Actions>
        <HeaderButton aria-label={muted ? 'Turn sound on' : 'Mute sound'} onClick={onToggleSound}>{muted ? '🔇 Sound off' : '🔊 Sound on'}</HeaderButton>
        {isGameActive && (scene === 'arena' || scene === 'run'
          ? <HeaderButton onClick={onLeaveScene}>{scene === 'arena' ? 'Leave Arena' : 'Leave Bubble Run'}</HeaderButton>
          : <HeaderButton onClick={onLeaveRoom}>Leave room</HeaderButton>)}
        <HeaderButton $danger onClick={onLogout}>Log out</HeaderButton>
      </Actions>
    </HeaderBar>
  );
}