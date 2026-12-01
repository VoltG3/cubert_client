import React, { useEffect, useState } from 'react';
import styled from 'styled-components';
import { apiFetch as fetch, createAuthenticatedEventSource } from '../../api/client';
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
const SoundControl = styled.div`position: relative; flex: 0 0 auto;`;
const HeaderButton = styled(GameButton)`
  box-sizing: border-box;
  flex: 0 0 ${({ $fixedWidth }) => $fixedWidth || 'auto'};
  width: ${({ $fixedWidth }) => $fixedWidth || 'auto'};
  min-width: ${({ $fixedWidth }) => $fixedWidth || '0'};
  max-width: ${({ $fixedWidth }) => $fixedWidth || 'none'};
  height: 30px;
  min-height: 30px;
  margin: 0;
  padding: 5px 9px;
  font-size: 11px;
  white-space: nowrap;
`;
const VolumeMenu = styled.div`
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 40;
  display: grid;
  gap: 9px;
  width: 210px;
  padding: 10px;
  border: 1px solid #00ffff88;
  border-radius: 4px;
  color: #f2ffff;
  background: #08111d;
  box-shadow: 0 5px 14px #000b;
  label { display: grid; grid-template-columns: 1fr auto; gap: 4px 8px; align-items: center; }
  input { grid-column: 1 / -1; width: 100%; accent-color: #00ffff; }
`;

export default function GameHeader({ user, onExpired, onLogout, roomId, playerCount = 0, onLeaveRoom, onLeaveScene, scene = 'lobby', isGameActive = false, multiplayerStatus = '', muted = false, onToggleSound, soundVolume = 1, musicVolume = 1, onAudioVolumeChange, weaponVisible = true, onToggleWeaponVisibility }) {
  const [users, setUsers] = useState(null);
  const [presenceStatus, setPresenceStatus] = useState('connecting');
  const [volumeOpen, setVolumeOpen] = useState(false);

  useEffect(() => {
    if (muted) setVolumeOpen(false);
  }, [muted]);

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
    const source = createAuthenticatedEventSource('/api/auth/presence');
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
        <SoundControl
          data-game-ui-control
          onMouseEnter={() => { if (!muted) setVolumeOpen(true); }}
          onMouseLeave={() => setVolumeOpen(false)}
          onFocus={() => { if (!muted) setVolumeOpen(true); }}
          onBlur={event => {
            if (!event.currentTarget.contains(event.relatedTarget)) setVolumeOpen(false);
          }}
        >
          <HeaderButton
            $fixedWidth="116px"
            aria-label={muted ? 'Turn sound on' : 'Mute sound'}
            aria-expanded={!muted && volumeOpen}
            aria-controls="game-audio-volume-controls"
            onClick={onToggleSound}
          >{muted ? '🔇 Sound off' : '🔊 Sound on'}</HeaderButton>
          {!muted && volumeOpen && <VolumeMenu id="game-audio-volume-controls" role="group" aria-label="Audio volume controls">
            <label>Sound effects <span>{Math.round(soundVolume * 100)}%</span>
              <input aria-label="Sound effects volume" type="range" min="0" max="100" step="1" value={Math.round(soundVolume * 100)} onChange={event => onAudioVolumeChange && onAudioVolumeChange('sound', Number(event.target.value) / 100)} />
            </label>
            <label>Music <span>{Math.round(musicVolume * 100)}%</span>
              <input aria-label="Music volume" type="range" min="0" max="100" step="1" value={Math.round(musicVolume * 100)} onChange={event => onAudioVolumeChange && onAudioVolumeChange('music', Number(event.target.value) / 100)} />
            </label>
          </VolumeMenu>}
        </SoundControl>
        {isGameActive && <HeaderButton $fixedWidth="132px" aria-label={weaponVisible ? 'Hide weapon' : 'Show weapon'} aria-pressed={weaponVisible} onClick={onToggleWeaponVisibility}>{weaponVisible ? '⚔️ Weapon on' : '⚔️ Weapon off'}</HeaderButton>}
        {isGameActive && (scene === 'arena' || scene === 'run'
          ? <HeaderButton onClick={onLeaveScene}>{scene === 'arena' ? 'Leave Arena' : 'Leave Bubble Run'}</HeaderButton>
          : <HeaderButton onClick={onLeaveRoom}>Leave room</HeaderButton>)}
        <HeaderButton $danger onClick={onLogout}>Log out</HeaderButton>
      </Actions>
    </HeaderBar>
  );
}