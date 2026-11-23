import React from 'react';
import styled from 'styled-components';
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
const LobbyButtons = styled.div`display: flex; flex-wrap: wrap; justify-content: center;`;
const LobbyButton = styled(GameButton)`font-size: 13px; padding: 6px 14px;`;
const Status = styled.p`color: ${({ theme }) => theme.colors.gold}; font-size: 12px; min-height: 16px;`;

function LobbyChoice({ index, disabled, onJoin }) {
  function handleClick() { if (onJoin) onJoin(index); }
  return <LobbyButton disabled={disabled} onClick={handleClick}>Lobby {index}</LobbyButton>;
}

export default function TitleScreen({
  name = '', roomId = '', status = '', disabled = false,
  multiplayerAvailable = true,
  onNameChange, onRoomIdChange, onSinglePlayer, onCreateRoom, onJoinRoom, onJoinLobby,
}) {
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
      <LobbyButtons>{[1, 2, 3, 4, 5].map(index => <LobbyChoice key={index} index={index} disabled={disabled || !multiplayerAvailable} onJoin={onJoinLobby} />)}</LobbyButtons>
      <Status role="status">{status}</Status>
    </Overlay>
  );
}