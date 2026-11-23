import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import styled from 'styled-components';
import GameEngine from './game/core/GameEngine';
import GameScope from './game/ui/GameScope';
import GameCanvas from './game/ui/GameCanvas';
import HUD from './game/ui/HUD';
import TitleScreen from './game/ui/TitleScreen';
import GameHeader from './game/ui/GameHeader';
import StationPanel from './game/ui/StationPanel';
import Hotbar from './game/ui/Hotbar';
import { MS } from './game/data/missions';
import { WP } from './game/data/weapons';

const DEFAULT_PLAYER_DATA = {
  inventory: [],
  equipment: { weapon: 'fist', hat: 'none' },
  missions: { progress: { dist: 0, orbs: 0 }, completed: [] }
};

function parseStoredJson(value, fallback) {
  if (typeof value === 'string') {
    try { return JSON.parse(value); } catch { return fallback; }
  }
  return value === undefined || value === null ? fallback : value;
}

function normalizePlayerData(progress) {
  const inventory = parseStoredJson(progress.player_inventory, []);
  const equipment = parseStoredJson(progress.player_equpement, {});
  const missions = parseStoredJson(progress.player_missions, {});
  const missionProgress = missions.progress && typeof missions.progress === 'object' ? missions.progress : {};
  return {
    inventory: Array.isArray(inventory) ? inventory : [],
    equipment: equipment && typeof equipment === 'object' && !Array.isArray(equipment)
      ? { ...DEFAULT_PLAYER_DATA.equipment, ...equipment }
      : { ...DEFAULT_PLAYER_DATA.equipment },
    missions: {
      ...missions,
      progress: { ...DEFAULT_PLAYER_DATA.missions.progress, ...missionProgress },
      completed: Array.isArray(missions.completed) ? missions.completed : []
    }
  };
}

function inventoryHas(inventory, id) {
  return inventory.some(item => (typeof item === 'string' ? item : item && item.id) === id);
}

const ProgressNotice = styled.p`
  position: absolute;
  top: 54px;
  left: 12px;
  z-index: 31;
  color: #ff8a8a;
  font: 12px monospace;
`;

const GameStage = styled.main`
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  width: 100%;
  overflow: hidden;
`;

export default function BubbleRunner({ user, onExpired, onLogout }) {
  const [name, setName] = useState(user.username.slice(0, 12));
  const [roomId, setRoomId] = useState('');
  const [started, setStarted] = useState(false);
  const [game, setGame] = useState(null);
  const [players, setPlayers] = useState([]);
  const [socketConnected, setSocketConnected] = useState(false);
  const [networkStatus, setNetworkStatus] = useState('Connecting to multiplayer…');
  const [progressLoaded, setProgressLoaded] = useState(false);
  const [progressError, setProgressError] = useState('');
  const [playerData, setPlayerData] = useState(DEFAULT_PLAYER_DATA);
  const [activeStation, setActiveStation] = useState(null);
  const [saveStatus, setSaveStatus] = useState('');
  const canvasRef = useRef(null);
  const engineRef = useRef(null);
  const socketRef = useRef(null);
  const roomRef = useRef('');
  const playerDataRef = useRef(DEFAULT_PLAYER_DATA);
  const latestGameRef = useRef(null);
  const progressQueueRef = useRef(Promise.resolve());
  const gameUpdateRef = useRef(() => {});

  const saveProgress = useCallback(data => {
    const payload = typeof data === 'number' ? { coins: data } : data;
    const task = progressQueueRef.current.catch(() => {}).then(async () => {
      const response = await fetch('/api/game/progress', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (response.status === 401) {
        onExpired();
        return false;
      }
      if (!response.ok) throw new Error('Failed to save game progress.');
      setProgressError('');
      return true;
    }).catch(error => {
      setProgressError(error.message || 'Failed to save game progress.');
      return false;
    });
    progressQueueRef.current = task;
    return task;
  }, [onExpired]);

  const handleGameUpdate = useCallback(snapshot => {
    latestGameRef.current = snapshot;
    const currentData = playerDataRef.current;
    const progress = currentData.missions.progress;
    const nextProgress = {
      ...progress,
      dist: snapshot.scene === 'run' ? Math.max(Number(progress.dist) || 0, snapshot.distance || 0) : progress.dist,
      orbs: Math.max(Number(progress.orbs) || 0, snapshot.orbsCollected || 0)
    };
    const completed = new Set(currentData.missions.completed);
    let reward = 0;
    MS.forEach(mission => {
      if ((mission.k === 'dist' && nextProgress.dist >= mission.n) || (mission.k === 'orbs' && nextProgress.orbs >= mission.n)) {
        if (!completed.has(mission.k)) {
          completed.add(mission.k);
          reward += mission.r;
        }
      }
    });
    const missionsChanged = nextProgress.dist !== progress.dist || nextProgress.orbs !== progress.orbs || completed.size !== currentData.missions.completed.length;
    if (missionsChanged) {
      const nextData = {
        ...currentData,
        missions: { ...currentData.missions, progress: nextProgress, completed: Array.from(completed) }
      };
      playerDataRef.current = nextData;
      setPlayerData(nextData);
    }
    setGame(snapshot);
    if (reward > 0 && engineRef.current) engineRef.current.playSound('win');
    if (reward > 0 && engineRef.current) engineRef.current.setCoins(engineRef.current.coins + reward);
  }, []);
  gameUpdateRef.current = handleGameUpdate;

  function updatePlayerData(nextData, extra = {}) {
    playerDataRef.current = nextData;
    setPlayerData(nextData);
    if (engineRef.current) engineRef.current.setEquipment(nextData.equipment);
    const payload = {
      player_inventory: nextData.inventory,
      player_equpement: nextData.equipment,
      player_missions: nextData.missions,
      ...extra
    };
    saveProgress(payload);
  }

  const applyPlayers = useCallback((room, nextPlayers) => {
    roomRef.current = room;
    setRoomId(room);
    setPlayers(nextPlayers);
    if (engineRef.current) {
      engineRef.current.setRemotePlayers(nextPlayers.filter(player => String(player.id) !== String(user.id)));
    }
  }, [user.id]);

  useEffect(() => {
    const engine = new GameEngine(canvasRef.current, {
      onChange: snapshot => gameUpdateRef.current(snapshot),
      onStationInteract: station => {
        engineRef.current.setInputBlocked(true);
        setActiveStation(station);
      }
    });
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/game/progress', { cache: 'no-store' }).then(async response => {
      if (response.status === 401) {
        onExpired();
        return null;
      }
      if (!response.ok) throw new Error('Failed to load game progress.');
      return response.json();
    }).then(progress => {
      if (!active || !progress) return;
      const coins = Number(progress.coins);
      if (engineRef.current) engineRef.current.setCoins(Number.isSafeInteger(coins) && coins >= 0 ? coins : 0);
      const nextData = normalizePlayerData(progress);
      playerDataRef.current = nextData;
      setPlayerData(nextData);
      if (engineRef.current) engineRef.current.setEquipment(nextData.equipment);
      if (engineRef.current) engineRef.current.setOrbsCollected(Number(nextData.missions.progress.orbs) || 0);
      setProgressLoaded(true);
    }).catch(error => {
      if (active) setProgressError(error.message || 'Failed to load game progress.');
    });
    return () => { active = false; };
  }, [onExpired, user.id]);

  useEffect(() => {
    const socket = io({ path: '/api/socket.io' });
    socketRef.current = socket;
    function onConnect() {
      setSocketConnected(true);
      setNetworkStatus('Multiplayer connected');
      if (roomRef.current) {
        socket.emit('room:join', { roomId: roomRef.current }, response => {
          if (response && !response.error) applyPlayers(response.roomId, response.players || []);
        });
      }
    }
    function onDisconnect() {
      setSocketConnected(false);
      setNetworkStatus('Multiplayer connection lost');
      setPlayers([]);
      if (engineRef.current) engineRef.current.setRemotePlayers([]);
    }
    function onConnectError() {
      setSocketConnected(false);
      setNetworkStatus('Multiplayer unavailable');
    }
    function onRoomPlayers(snapshot) {
      if (!snapshot || typeof snapshot.roomId !== 'string' || !Array.isArray(snapshot.players)) return;
      applyPlayers(snapshot.roomId, snapshot.players);
    }
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);
    socket.on('room:players', onRoomPlayers);
    return () => {
      socket.emit('room:leave');
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onConnectError);
      socket.off('room:players', onRoomPlayers);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [applyPlayers]);

  useEffect(() => {
    if (!roomId || !started || !socketConnected) return undefined;
    const interval = window.setInterval(() => {
      if (socketRef.current && engineRef.current) socketRef.current.emit('player:update', engineRef.current.getNetworkState());
    }, 50);
    return () => window.clearInterval(interval);
  }, [roomId, socketConnected, started]);

  useEffect(() => {
    if (!progressLoaded || !started) return undefined;
    const interval = window.setInterval(() => {
      const currentData = playerDataRef.current;
      const coins = engineRef.current ? engineRef.current.coins : latestGameRef.current ? latestGameRef.current.coins : 0;
      saveProgress({
        coins,
        player_inventory: currentData.inventory,
        player_equpement: currentData.equipment,
        player_missions: currentData.missions
      });
    }, 3000);
    return () => window.clearInterval(interval);
  }, [progressLoaded, saveProgress, started]);

  function startSinglePlayer(playerName) {
    engineRef.current.start('lobby', playerName);
    setStarted(true);
  }

  function enterRoom(event, payload) {
    const socket = socketRef.current;
    if (!socket || !socket.connected) {
      setNetworkStatus('Multiplayer unavailable');
      return;
    }
    setNetworkStatus('Joining room…');
    socket.emit(event, payload, response => {
      if (!response || response.error) {
        setNetworkStatus(response && response.error ? response.error : 'Failed to join room.');
        return;
      }
      applyPlayers(response.roomId, response.players || []);
      engineRef.current.start('lobby', user.username);
      setStarted(true);
      setNetworkStatus('Room connected');
    });
  }

  function createRoom() {
    enterRoom('room:create', {});
  }

  function joinRoom(id) {
    enterRoom('room:join', { roomId: id });
  }

  function joinLobby(index) {
    joinRoom(`lobby-${index}`);
  }

  function closeStation() {
    setActiveStation(null);
    if (engineRef.current) engineRef.current.setInputBlocked(false);
  }

  function buyItem(kind, item) {
    const engine = engineRef.current;
    const balance = engine ? engine.coins : game ? game.coins : 0;
    const currentData = playerDataRef.current;
    if (inventoryHas(currentData.inventory, item.id) || item.p <= 0 || balance < item.p) return;
    const equipment = kind === 'hat' ? { ...currentData.equipment, hat: item.id } : currentData.equipment;
    const nextData = { ...currentData, inventory: [...currentData.inventory, item.id], equipment };
    if (engine) engine.setCoins(balance - item.p);
    if (engine) engine.playSound('buy');
    updatePlayerData(nextData, { coins: balance - item.p });
  }

  function equipItem(kind, id) {
    const currentData = playerDataRef.current;
    if (!inventoryHas(currentData.inventory, id) && id !== 'fist' && id !== 'none') return;
    const equipment = { ...currentData.equipment, [kind]: id };
    if (engineRef.current) engineRef.current.playSound('click');
    updatePlayerData({ ...currentData, equipment });
  }

  async function saveNow() {
    const currentData = playerDataRef.current;
    const coins = engineRef.current ? engineRef.current.coins : game ? game.coins : 0;
    setSaveStatus('Saving…');
    const saved = await saveProgress({
      coins,
      player_inventory: currentData.inventory,
      player_equpement: currentData.equipment,
      player_missions: currentData.missions
    });
    setSaveStatus(saved ? '✓ Saved' : 'Save failed');
    if (saved && engineRef.current) {
      engineRef.current.playSound('win');
      engineRef.current.showToast(`Progress saved · 🦆 ${coins}`);
    }
  }

  function toggleSound() {
    if (engineRef.current) engineRef.current.toggleSound();
  }

  async function leaveRoom() {
    if (!roomRef.current && !started) return;
    const hadRoom = Boolean(roomRef.current);
    const socket = socketRef.current;
    const coins = engineRef.current ? engineRef.current.coins : game ? game.coins : 0;
    if (engineRef.current) engineRef.current.stop();
    if (engineRef.current) engineRef.current.setInputBlocked(false);
    setActiveStation(null);
    applyPlayers('', []);
    setNetworkStatus('Saving game progress…');
    const currentData = playerDataRef.current;
    await saveProgress({
      coins,
      player_inventory: currentData.inventory,
      player_equpement: currentData.equipment,
      player_missions: currentData.missions
    });
    if (hadRoom && socket && socket.connected) {
      await new Promise(resolve => {
        const timeout = window.setTimeout(resolve, 2000);
        socket.emit('room:leave', () => {
          window.clearTimeout(timeout);
          resolve();
        });
      });
    }
    setStarted(false);
    setNetworkStatus(socket && socket.connected ? 'Multiplayer connected' : 'Multiplayer unavailable');
  }

  function resizeCanvas({ width, height }) {
    if (engineRef.current) engineRef.current.resize(width, height);
  }

  return (
    <GameScope>
      <GameHeader
        user={user}
        onExpired={onExpired}
        onLogout={onLogout}
        roomId={roomId}
        playerCount={players.length}
        onLeaveRoom={leaveRoom}
        isGameActive={started}
        multiplayerStatus={networkStatus}
        muted={game ? game.muted : false}
        onToggleSound={toggleSound}
      />
      <GameStage>
        <GameCanvas ref={canvasRef} onResize={resizeCanvas} />
        {progressError && <ProgressNotice role="alert">{progressError}</ProgressNotice>}
        {started ? (
          <>
            <HUD
              coins={game ? game.coins : 0}
              health={game ? game.health : 100}
              maxHealth={game ? game.maxHealth : 100}
              saveStatus={saveStatus}
              onSave={saveNow}
              progress={game ? `${game.sceneLabel}${game.distance ? ` · ${game.distance} m` : ''}` : 'Duck Lobby'}
              room={roomId ? `Room ${roomId} · ${players.length}/8` : game && game.scene === 'arena' ? 'Solo training · no other players' : ''}
              toast={game ? game.toast : ''}
              controls="A/D or ←/→ move · Space jump · E interact · Q lobby · M sound"
            />
            <Hotbar
              items={WP.filter(item => item.id === 'fist' || inventoryHas(playerData.inventory, item.id)).map(item => ({ id: item.id, name: item.n, icon: item.i }))}
              activeId={playerData.equipment.weapon}
              onSelect={id => equipItem('weapon', id)}
            />
            <StationPanel
              station={activeStation}
              coins={game ? game.coins : 0}
              inventory={playerData.inventory}
              equipment={playerData.equipment}
              missions={playerData.missions}
              onBuy={buyItem}
              onEquip={equipItem}
              onClose={closeStation}
            />
          </>
        ) : (
          <TitleScreen
            name={name}
            roomId={roomId}
            onNameChange={setName}
            onRoomIdChange={setRoomId}
            onSinglePlayer={startSinglePlayer}
            status={progressError || networkStatus}
            disabled={!progressLoaded}
            multiplayerAvailable={socketConnected && progressLoaded}
            onCreateRoom={createRoom}
            onJoinRoom={joinRoom}
            onJoinLobby={joinLobby}
          />
        )}
      </GameStage>
    </GameScope>
  );
}