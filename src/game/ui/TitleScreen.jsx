import React, { useEffect, useState } from 'react';
import styled, { css, keyframes } from 'styled-components';
import { GameButton, GameInput } from '../styles';

const Overlay = styled.section`
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  overflow: auto;
  padding: 16px;
  background: radial-gradient(circle, ${({ theme }) => theme.colors.overlay}, #000);
  z-index: ${({ theme }) => theme.layers.title};
  text-align: center;
`;
const Title = styled.h1`
  font-size: clamp(28px, 6vw, 44px);
  letter-spacing: 8px;
  margin: 0 0 6px;
  text-shadow: 0 0 20px ${({ theme }) => theme.colors.cyan};
`;
const Subtitle = styled.p`
  color: ${({ theme }) => theme.colors.muted};
  letter-spacing: 2px;
  margin: 0 0 20px;
`;
const NameInput = styled(GameInput)`width: 210px; margin-bottom: 10px; max-width: 100%;`;
const RoomInput = styled(GameInput)`width: 170px; max-width: 100%;`;
const LobbyLabel = styled.div`color: #aaa; font-size: 12px; margin-top: 10px; letter-spacing: 2px;`;
const roomPulse = keyframes`
  0%, 100% { box-shadow: 0 0 4px #fd03; }
  50% { box-shadow: 0 0 9px #fd08; }
`;
const LobbyButtons = styled.div`display: flex; flex-wrap: nowrap; justify-content: flex-start; gap: 7px; width: 100%; max-width: 560px; overflow-x: auto;`;
const LobbyCard = styled.div`
  position: relative;
  display: grid;
  flex: 0 0 auto;
  grid-template-columns: max-content max-content;
  grid-template-rows: auto auto;
  gap: 3px;
  align-items: stretch;
  &:hover > div, &:focus-within > div, &[data-open='true'] > div { display: block; }
`;
const LobbyButton = styled(GameButton)`
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 13px;
  padding: 6px 9px;
  border-color: ${({ $occupied }) => ($occupied ? '#fd0a' : '#0ff')};
  animation: ${({ $occupied }) => ($occupied ? css`${roomPulse} 2.6s ease-in-out infinite` : 'none')};
  &:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
  @media (prefers-reduced-motion: reduce) { animation: none; }
`;
const RoomBadge = styled.span`font-size: 11px; color: ${({ $full, $occupied }) => ($full ? '#ff8a4c' : $occupied ? '#fd0' : '#a9bec6')};`;
const OnlineDot = styled.span`width: 7px; height: 7px; border-radius: 50%; background: #fd0; box-shadow: 0 0 6px #fd0;`;
const RoomInfoButton = styled.button`
  align-self: stretch;
  border: 1px solid #0ff8;
  border-radius: 4px;
  color: #0ff;
  background: #12122a;
  padding: 0 7px;
  font: 12px monospace;
  cursor: pointer;
  &:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
`;
const PresencePopover = styled.div`
  display: none;
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  z-index: 4;
  width: max-content;
  min-width: 205px;
  max-width: min(280px, 85vw);
  padding: 9px;
  text-align: left;
  color: #d6faff;
  background: #12122a;
  border: 1px solid #0ff;
  border-radius: 5px;
  box-shadow: 0 0 10px #0ff5;
  font: 12px/1.5 monospace;
`;
const PresenceHeading = styled.div`color: #fd0; margin-bottom: 5px;`;
const PlayerRow = styled.div`display: flex; align-items: center; gap: 6px; white-space: normal; overflow-wrap: anywhere;`;
const PlayerInfo = styled.div`display: flex; min-width: 0; flex: 1 1 auto; flex-direction: column;`;
const PlayerEquipment = styled.small`color: #94bac5; font-size: 9px;`;
const PlayerColor = styled.span`flex: 0 0 9px; width: 9px; height: 9px; background: ${({ $color }) => $color}; border: 1px solid #fff8;`;
const SceneBadge = styled.span`color: ${({ $scene }) => ($scene === 'run' ? '#fd0' : $scene === 'arena' ? '#ff7b9c' : '#0ff')}; font-size: 10px;`;
const ResetCountdown = styled.div`
  grid-column: 1 / -1;
  min-height: 16px;
  margin: 3px 1px 0;
  color: ${({ $urgent }) => ($urgent ? '#ff974d' : '#fd0')};
  font: 10px monospace;
`;
const Status = styled.p`color: ${({ theme }) => theme.colors.gold}; font-size: 12px; min-height: 16px;`;

function LobbyChoice({ index, room, disabled, onJoin, open, onToggle }) {
  var count = Number.isInteger(room && room.playerCount) ? room.playerCount : 0;
  var maxPlayers = Number.isInteger(room && room.maxPlayers) ? room.maxPlayers : 8;
  var players = Array.isArray(room && room.players) ? room.players.slice(0, 8) : [];
  var full = Boolean(room && room.isFull) || count >= maxPlayers;
  var occupied = count > 0;
  var sceneCounts = room && room.sceneCounts || {};
  var resetSeconds = room && room.resetAt ? Math.max(0, Math.ceil((Date.parse(room.resetAt) - room.clockNow) / 1000)) : 0;
  var resetMinutes = Math.floor(resetSeconds / 60);
  var resetRemainder = resetSeconds % 60;
  var sceneLabels = { lobby: 'LOBBY', run: 'RUN', arena: 'PVP' };

  function handleJoin() { if (onJoin && !full) onJoin(index); }
  return (
    <LobbyCard data-open={open}>
      <LobbyButton aria-label={`Join Lobby ${index}, ${count} of ${maxPlayers}${full ? ', full' : ''}`} $occupied={occupied} disabled={disabled || full} onClick={handleJoin}>
        {occupied && <OnlineDot aria-hidden="true" />}
        <span>Lobby {index}</span>
        <RoomBadge $occupied={occupied} $full={full}>{full ? '🔒 ' : ''}{count}/{maxPlayers}</RoomBadge>
      </LobbyButton>
      <RoomInfoButton type="button" aria-label={`${open ? 'Hide' : 'Show'} Lobby ${index} player details`} aria-expanded={Boolean(open)} disabled={disabled} onClick={() => onToggle(index)}>
        i
      </RoomInfoButton>
      <PresencePopover style={open ? { display: 'block' } : undefined} role="group" aria-label={`Lobby ${index} presence`}>
        <PresenceHeading>Lobby {index} · {count}/{maxPlayers}</PresenceHeading>
        <div>LOBBY {sceneCounts.lobby || 0} · RUN {sceneCounts.run || 0} · PVP {sceneCounts.arena || 0}</div>
        {players.map(player => {
          var color = typeof player.playerColor === 'string' && /^#[0-9a-f]{6}$/i.test(player.playerColor) ? player.playerColor : '#00ffff';
          var scene = sceneLabels[player.scene] ? player.scene : 'lobby';
          var displayName = typeof player.displayName === 'string' ? player.displayName : player.username;
          var equippedHatId = typeof player.equippedHatId === 'string' ? player.equippedHatId : 'none';
          var equippedWeaponId = typeof player.equippedWeaponId === 'string' ? player.equippedWeaponId : 'fist';
          return <PlayerRow key={player.id}>
            <PlayerColor $color={color} />
            <PlayerInfo><span>{displayName}</span><PlayerEquipment>HAT {equippedHatId} · WEAPON {equippedWeaponId}</PlayerEquipment></PlayerInfo>
            <SceneBadge $scene={scene}>{sceneLabels[scene]}</SceneBadge>
          </PlayerRow>;
        })}
        {!players.length && <div>No players online</div>}
      </PresencePopover>
      <ResetCountdown role={room && room.resetAt ? 'status' : undefined} $urgent={resetSeconds > 0 && resetSeconds < 10}>
        {resetSeconds > 0 ? `⏳ World resets in ${String(resetMinutes).padStart(2, '0')}:${String(resetRemainder).padStart(2, '0')}` : ''}
      </ResetCountdown>
    </LobbyCard>
  );
}

export default function TitleScreen({
  name = '', roomId = '', status = '', disabled = false,
  multiplayerAvailable = true,
  publicRooms = [], serverTime = '',
  onNameChange, onRoomIdChange, onSinglePlayer, onCreateRoom, onJoinRoom, onJoinLobby,
}) {
  const [openRoom, setOpenRoom] = useState(null);
  const [clockNow, setClockNow] = useState(Date.now());
  const [serverOffset, setServerOffset] = useState(0);

  useEffect(() => {
    var serverTimestamp = Date.parse(serverTime);
    if (Number.isFinite(serverTimestamp)) {
      var localTimestamp = Date.now();
      setClockNow(localTimestamp);
      setServerOffset(serverTimestamp - localTimestamp);
    }
  }, [serverTime]);

  useEffect(() => {
    if (!publicRooms.some(room => room && room.resetAt)) return undefined;
    var interval = window.setInterval(() => setClockNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [publicRooms]);

  function handleNameChange(event) { if (onNameChange) onNameChange(event.target.value); }
  function handleRoomChange(event) { if (onRoomIdChange) onRoomIdChange(event.target.value); }
  function handleSinglePlayer() { if (onSinglePlayer) onSinglePlayer(name); }
  function handleCreateRoom() { if (onCreateRoom) onCreateRoom(name); }
  function handleJoinRoom() { if (onJoinRoom) onJoinRoom(roomId.trim(), name); }

  return (
    <Overlay aria-label="Game title screen">
      <Title>BUBBLE RUNNER</Title>
      <Subtitle>DUCK LOBBY EDITION — ONLINE ROOMS</Subtitle>
      <NameInput aria-label="Your name" maxLength={12} placeholder="Your name" value={name} onChange={handleNameChange} disabled={disabled} />
      <GameButton onClick={handleSinglePlayer} disabled={disabled}>Single Player</GameButton>
      <GameButton $danger onClick={handleCreateRoom} disabled={disabled || !multiplayerAvailable}>Create Room</GameButton>
      <div>
        <RoomInput aria-label="Room ID" placeholder="Room ID" value={roomId} onChange={handleRoomChange} disabled={disabled || !multiplayerAvailable} />
        <GameButton $danger onClick={handleJoinRoom} disabled={disabled || !multiplayerAvailable || !roomId.trim()}>Join</GameButton>
      </div>
      <LobbyLabel>PUBLIC LOBBIES (8 PLAYERS MAX)</LobbyLabel>
      <LobbyButtons>{[1, 2, 3, 4, 5].map(index => {
        var room = publicRooms.find(item => item && item.id === `lobby-${index}`);
        var countdownRoom = room ? { ...room, clockNow: clockNow + serverOffset } : room;
        return <LobbyChoice key={index} index={index} room={countdownRoom} disabled={disabled || !multiplayerAvailable} open={openRoom === index} onToggle={roomIndex => setOpenRoom(current => (current === roomIndex ? null : roomIndex))} onJoin={onJoinLobby} />;
      })}</LobbyButtons>
      <Status role="status">{status}</Status>
    </Overlay>
  );
}