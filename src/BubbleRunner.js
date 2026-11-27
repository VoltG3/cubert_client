import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import styled from 'styled-components';
import GameEngine from './game/core/GameEngine';
import { loadGameCatalog } from './game/services/GameCatalogService';
import { loadAudioCatalog } from './game/services/AudioCatalogService';
import WorldChunkService from './game/services/WorldChunkService';
import GameScope from './game/ui/GameScope';
import GameCanvas from './game/ui/GameCanvas';
import ArenaRespawnOverlay from './game/ui/ArenaRespawnOverlay';
import HUD from './game/ui/HUD';
import TitleScreen from './game/ui/TitleScreen';
import GameHeader from './game/ui/GameHeader';
import StationPanel from './game/ui/StationPanel';
import Hotbar from './game/ui/Hotbar';
import { mergeRewardNotifications } from './game/ui/rewardQueue';
import { categoryKeyForEvent } from './game/ui/missionTracker';

const DEFAULT_PLAYER_DATA = {
  inventory: [],
  equipment: { weapon: 'fist', hat: 'none' },
  missions: { progress: { dist: 0, orbs: 0 }, completed: [] }
};
const DEFAULT_MISSION_STATE = { data: [], balance: 0, loading: true, error: '', recentlyCompleted: [] };

function createEventId() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, character => {
    const random = Math.random() * 16 | 0;
    return (character === 'x' ? random : (random & 0x3 | 0x8)).toString(16);
  });
}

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
  top: 12px;
  right: 12px;
  z-index: 31;
  max-width: calc(100% - 270px);
  color: #ff8a8a;
  font: 12px monospace;
  text-align: right;
  @media (max-width: 600px) {
    top: auto;
    bottom: 72px;
    max-width: 45%;
  }
`;

const GameStage = styled.main`
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  width: 100%;
  overflow: hidden;
`;

export default function BubbleRunner({ user, onExpired, onLogout }) {
  const currentUserIdRef = useRef(user.id);
  currentUserIdRef.current = user.id;
  const [name, setName] = useState(user.username.slice(0, 12));
  const [roomId, setRoomId] = useState('');
  const [started, setStarted] = useState(false);
  const [game, setGame] = useState(null);
  const [players, setPlayers] = useState([]);
  const [publicRooms, setPublicRooms] = useState([]);
  const [directoryServerTime, setDirectoryServerTime] = useState('');
  const [socketConnected, setSocketConnected] = useState(false);
  const [networkStatus, setNetworkStatus] = useState('Connecting to multiplayer…');
  const [progressLoaded, setProgressLoaded] = useState(false);
  const [progressError, setProgressError] = useState('');
  const [playerData, setPlayerData] = useState(DEFAULT_PLAYER_DATA);
  const [missionState, setMissionState] = useState(DEFAULT_MISSION_STATE);
  const [rewardNotifications, setRewardNotifications] = useState([]);
  const [missionError, setMissionError] = useState('');
  const [weaponCatalog, setWeaponCatalog] = useState([]);
  const [weaponEnergy, setWeaponEnergy] = useState(null);
  const [catalogStatus, setCatalogStatus] = useState({ loading: false, error: '' });
  const [activeStation, setActiveStation] = useState(null);
  const [saveStatus, setSaveStatus] = useState('');
  const canvasRef = useRef(null);
  const engineRef = useRef(null);
  const socketRef = useRef(null);
  const worldChunkServiceRef = useRef(null);
  const orbSyncErrorRef = useRef(null);
  const roomRef = useRef('');
  const serverTimeOffsetRef = useRef(0);
  const playerDataRef = useRef(DEFAULT_PLAYER_DATA);
  const latestGameRef = useRef(null);
  const progressQueueRef = useRef(Promise.resolve());
  const gameUpdateRef = useRef(() => {});
  const missionResultRef = useRef(() => {});
  const orbCollectionRef = useRef(() => {});
  const missionDrainRef = useRef(() => {});
  const missionQueueRef = useRef([]);
  const missionDrainingRef = useRef(false);
  const missionPulseTimerRef = useRef(null);
  const missionRefreshRequestRef = useRef(0);
  const missionMutationVersionRef = useRef(0);
  const missionRevisionRef = useRef(-1);
  const rewardEffectTokensRef = useRef(new Set());
  const rewardNotificationSequenceRef = useRef(0);
  const playedRewardIdsRef = useRef(new Set());
  const runSessionRef = useRef(null);
  const gameSceneRef = useRef('lobby');
  const latestRunDistanceRef = useRef(0);
  const onExpiredRef = useRef(onExpired);
  onExpiredRef.current = onExpired;
  const missionQueueStorageKey = `cubert-mission-events-${user.id}`;

  function enqueueRewardNotifications(notifications) {
    if (!notifications.length) return;
    const queuedNotifications = notifications.map(item => ({
      ...item,
      queueOrder: rewardNotificationSequenceRef.current++
    }));
    setRewardNotifications(current => mergeRewardNotifications(current, queuedNotifications));
  }

  const dismissRewardNotification = useCallback(id => {
    setRewardNotifications(current => current.filter(item => item.id !== id));
  }, []);

  const playRewardNotificationSound = useCallback(notification => {
    if (!notification || playedRewardIdsRef.current.has(notification.id)) return;
    playedRewardIdsRef.current.add(notification.id);
    if (playedRewardIdsRef.current.size > 512) {
      playedRewardIdsRef.current = new Set(Array.from(playedRewardIdsRef.current).slice(-256));
    }
    if (engineRef.current && notification.kind !== 'pickup') engineRef.current.playSound('win');
  }, []);

  useEffect(() => {
    setRewardNotifications([]);
    rewardEffectTokensRef.current = new Set();
    playedRewardIdsRef.current = new Set();
    rewardNotificationSequenceRef.current = 0;
  }, [user.id]);

  function persistMissionQueue() {
    try {
      if (!missionQueueRef.current.length) {
        window.sessionStorage.removeItem(missionQueueStorageKey);
        return;
      }
      window.sessionStorage.setItem(missionQueueStorageKey, JSON.stringify(missionQueueRef.current.map(item => ({
        kind: item.kind,
        sessionId: item.session.id,
        nextSequence: item.session.nextSequence,
        lastQueuedDistance: item.session.lastQueuedDistance,
        eventId: item.eventId,
        type: item.type,
        distanceMeters: item.distanceMeters,
        pickupId: item.pickupId
      }))));
    } catch (error) {
      setMissionError('Mission sync pending in this tab; browser storage is unavailable.');
    }
  }

  useEffect(() => {
    try {
      const saved = JSON.parse(window.sessionStorage.getItem(missionQueueStorageKey) || '[]');
      if (!Array.isArray(saved)) return;
      const sessions = new Map();
      missionQueueRef.current = saved.slice(0, 120).filter(item => item && /^[0-9a-f-]{36}$/i.test(item.sessionId || '')).map(item => {
        if (!sessions.has(item.sessionId)) {
          sessions.set(item.sessionId, {
            id: item.sessionId,
            status: 'pending',
            starting: false,
            nextSequence: Number.isSafeInteger(item.nextSequence) ? item.nextSequence : 1,
            lastQueuedDistance: Number.isSafeInteger(item.lastQueuedDistance) ? item.lastQueuedDistance : 0
          });
        }
        const session = sessions.get(item.sessionId);
        if (item.kind === 'finish') return { kind: 'finish', session };
        if (!['run_distance_m', 'orb_collected'].includes(item.type) || typeof item.eventId !== 'string') return null;
        return {
          kind: 'event', session, eventId: item.eventId, type: item.type,
          distanceMeters: Number.isSafeInteger(item.distanceMeters) ? item.distanceMeters : 0,
          pickupId: typeof item.pickupId === 'string' ? item.pickupId : undefined
        };
      }).filter(Boolean);
      if (missionQueueRef.current.length) missionDrainRef.current();
    } catch (error) {
      window.sessionStorage.removeItem(missionQueueStorageKey);
    }
  }, [missionQueueStorageKey]);

  useEffect(() => {
    if (!started) return undefined;
    const controller = new AbortController();
    fetch('/api/catalog/weapons', { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error('Failed to load weapon catalog.');
        return response.json();
      })
      .then(result => {
        if (result && Array.isArray(result.data)) setWeaponCatalog(result.data);
      })
      .catch(error => {
        if (error.name !== 'AbortError') setWeaponCatalog([]);
      });
    return () => controller.abort();
  }, [started]);

  useEffect(() => {
    if (!engineRef.current) return;
    engineRef.current.setAvailableWeapons(weaponCatalog.filter(item => item.weaponKey === 'fist' || inventoryHas(playerData.inventory, item.weaponKey)).map(item => item.weaponKey));
  }, [weaponCatalog, playerData.inventory]);

  useEffect(() => {
    if (!started) return undefined;
    let active = true;
    setCatalogStatus({ loading: true, error: '' });
    Promise.all([
      loadGameCatalog(),
      loadAudioCatalog(),
      fetch('/api/game/profile').then(async response => {
        if (response.status === 401) onExpired();
        if (!response.ok) throw new Error('Failed to load player profile.');
        return response.json();
      }).catch(error => ({ error: error.message || 'Failed to load player profile.' }))
    ]).then(([catalog, audioCatalog, profile]) => {
      if (!active) return;
      if (engineRef.current) {
        engineRef.current.setCatalog(catalog);
        engineRef.current.setAudioCatalog(audioCatalog);
        if (profile.playerColor) engineRef.current.setPlayerColor(profile.playerColor);
      }
      const errors = [catalog.error, audioCatalog.error, profile.error].filter(Boolean);
      setCatalogStatus({ loading: false, error: errors.join(' ') });
    });
    return () => { active = false; };
  }, [started, user.id, onExpired]);

  const saveProgress = useCallback(data => {
    const payload = data && typeof data === 'object' ? { ...data } : {};
    delete payload.coins;
    delete payload.player_inventory;
    delete payload.player_missions;
    if (!Object.keys(payload).length) return Promise.resolve(false);
    const task = progressQueueRef.current.catch(() => {}).then(async () => {
      const response = await fetch('/api/game/progress', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (response.status === 401) {
        onExpiredRef.current();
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
  }, []);

  const refreshMissions = useCallback(async () => {
    const requestId = missionRefreshRequestRef.current + 1;
    const mutationVersion = missionMutationVersionRef.current;
    missionRefreshRequestRef.current = requestId;
    setMissionState(current => ({ ...current, loading: true, error: '' }));
    try {
      const response = await fetch('/api/missions', { cache: 'no-store' });
      if (response.status === 401) {
        onExpiredRef.current();
        throw new Error('Your session expired.');
      }
      if (!response.ok) throw new Error('Failed to load missions.');
      const result = await response.json();
      if (!Array.isArray(result.data)) throw new Error('Mission data is invalid.');
      if (requestId !== missionRefreshRequestRef.current || mutationVersion !== missionMutationVersionRef.current) return null;
      const stateRevision = Number(result.stateRevision);
      if (Number.isSafeInteger(stateRevision) && stateRevision < missionRevisionRef.current) return null;
      if (Number.isSafeInteger(stateRevision)) missionRevisionRef.current = stateRevision;
      setMissionState(current => ({
        ...DEFAULT_MISSION_STATE,
        ...current,
        ...result,
        loading: false,
        error: '',
        recentlyCompleted: current.recentlyCompleted || [],
        distanceMilestoneFeedback: current.distanceMilestoneFeedback || null
      }));
      if (engineRef.current && Number.isSafeInteger(Number(result.balance)) && Number(result.balance) >= 0) {
        engineRef.current.setCoins(Number(result.balance));
      }
      return result;
    } catch (error) {
      if (requestId !== missionRefreshRequestRef.current || mutationVersion !== missionMutationVersionRef.current) return null;
      setMissionState(current => ({ ...current, loading: false, error: error.message || 'Failed to load missions.' }));
      return null;
    }
  }, [user.id]);

  useEffect(() => {
    refreshMissions();
  }, [refreshMissions]);

  missionResultRef.current = (result, event = {}) => {
    const resultOwnerId = event.resultOwnerId === undefined ? currentUserIdRef.current : event.resultOwnerId;
    if (resultOwnerId !== currentUserIdRef.current) return false;
    if (!result || !Array.isArray(result.data)) return false;
    if (result.duplicate) {
      refreshMissions();
      return false;
    }
    const stateRevision = Number(result.stateRevision);
    const stale = Number.isSafeInteger(stateRevision) && stateRevision < missionRevisionRef.current;
    if (!stale && Number.isSafeInteger(stateRevision)) missionRevisionRef.current = stateRevision;
    missionMutationVersionRef.current += 1;

    const confirmedRewards = [];
    if (!result.duplicate && Array.isArray(result.rewards)) {
      result.rewards.forEach(reward => {
        if (!reward || !reward.missionKey) return;
        const token = reward.completionId !== undefined && reward.completionId !== null
          ? `completion:${reward.completionId}`
          : `${reward.missionKey}:${reward.completionSequence || stateRevision || 'completion'}`;
        if (rewardEffectTokensRef.current.has(token)) return;
        rewardEffectTokensRef.current.add(token);
        confirmedRewards.push(reward);
      });
      if (rewardEffectTokensRef.current.size > 512) {
        rewardEffectTokensRef.current = new Set(Array.from(rewardEffectTokensRef.current).slice(-256));
      }
    }
    const completionKeys = Array.from(new Set(confirmedRewards.map(reward => reward.missionKey)));
    const missionRewardCoins = confirmedRewards.reduce((sum, reward) => sum + (Number(reward.rewardCoins) || 0), 0);
    const missionNotifications = confirmedRewards.map(reward => {
      const mission = result.data.find(item => item && item.missionKey === reward.missionKey) || {};
      const completionId = reward.completionId !== undefined && reward.completionId !== null
        ? String(reward.completionId)
        : `${reward.missionKey}:${reward.completionSequence || stateRevision || 'completion'}`;
      return {
        id: `mission:${completionId}`,
        kind: 'mission',
        completionId,
        missionKey: reward.missionKey,
        categoryKey: reward.categoryKey || mission.categoryKey || categoryKeyForEvent(reward.eventType || mission.eventType || event.type),
        title: reward.title || mission.title,
        eventType: reward.eventType || mission.eventType,
        tier: Number(reward.tier || mission.tier) || 0,
        targetValue: Number(reward.targetValue || mission.targetValue) || 0,
        rewardCoins: Number(reward.rewardCoins) || 0
      };
    });
    missionNotifications.sort((left, right) => {
      const categoryOrder = { distance: 0, orbs: 1, hits: 2, player_hunter: 3 };
      return (categoryOrder[left.categoryKey] ?? 4) - (categoryOrder[right.categoryKey] ?? 4)
        || String(left.completionId).localeCompare(String(right.completionId));
    });
    const distanceMilestones = (event.type === 'run_distance_m' || event.type === 'orb_collected')
      ? Math.max(0, Math.floor(Number(result.distanceMilestones) || 0))
      : 0;
    let distanceRewardCoins = distanceMilestones ? Math.max(0, Math.floor(Number(result.distanceRewardCoins) || 0)) : 0;
    if (distanceRewardCoins > 0) {
      const milestoneToken = `distance:${stateRevision || event.eventId || event.distanceMeters}:${result.distanceRewardTargetMeters}:${distanceMilestones}`;
      if (rewardEffectTokensRef.current.has(milestoneToken)) distanceRewardCoins = 0;
      else rewardEffectTokensRef.current.add(milestoneToken);
    }
    const distanceMilestoneFeedback = distanceRewardCoins > 0 ? {
      targetMeters: Number(result.distanceRewardTargetMeters) || 0,
      rewardCoins: distanceRewardCoins,
      milestones: distanceMilestones
    } : null;

    setMissionState(current => ({
      ...current,
      ...(stale ? {} : result),
      loading: false,
      error: '',
      recentlyCompleted: Array.from(new Set([...(current.recentlyCompleted || []), ...completionKeys])),
      distanceMilestoneFeedback: distanceMilestoneFeedback || current.distanceMilestoneFeedback || null
    }));
    if (missionPulseTimerRef.current && (completionKeys.length || distanceMilestoneFeedback)) window.clearTimeout(missionPulseTimerRef.current);
    if (completionKeys.length || distanceMilestoneFeedback) {
      missionPulseTimerRef.current = window.setTimeout(() => {
        setMissionState(current => ({ ...current, recentlyCompleted: [], distanceMilestoneFeedback: null }));
        missionPulseTimerRef.current = null;
      }, 1200);
    }
    if (!stale && engineRef.current && Number.isSafeInteger(Number(result.balance)) && Number(result.balance) >= 0) engineRef.current.setCoins(Number(result.balance));
    const notifications = missionNotifications;
    if (distanceRewardCoins > 0) {
      const milestoneToken = `distance:${stateRevision || event.eventId || event.distanceMeters}:${result.distanceRewardTargetMeters}:${distanceMilestones}`;
      notifications.push({
        id: `milestone:${milestoneToken}`,
        kind: 'milestone',
        targetMeters: Number(result.distanceRewardTargetMeters) || 0,
        rewardCoins: distanceRewardCoins
      });
    }
    if (event.type === 'orb_collected') {
      const pickupToken = event.pickupId || event.eventId || stateRevision;
      if (pickupToken) notifications.push({ id: `pickup:${pickupToken}`, kind: 'pickup', rewardCoins: 1 });
    }
    enqueueRewardNotifications(notifications);
    return true;
  };

  async function startMissionRun(session) {
    if (!session || session.starting || session.status === 'ready' || session.status === 'ended') return;
    session.starting = true;
    try {
      const response = await fetch('/api/missions/run-sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: session.id })
      });
      if (response.status === 401) onExpiredRef.current();
      if (!response.ok) throw new Error('Could not start mission tracking.');
      const result = await response.json();
      if (result.sessionId !== session.id) throw new Error('Run session identifier did not match.');
      session.nextSequence = Number.isSafeInteger(result.nextSequence) ? result.nextSequence : session.nextSequence;
      session.status = 'ready';
      persistMissionQueue();
      setMissionError('');
      missionDrainRef.current();
    } catch (error) {
      session.status = 'pending';
      setMissionError(`Mission sync pending: ${error.message || 'Could not start run.'}`);
    } finally {
      session.starting = false;
    }
  }

  function queueRunDistance(session, distanceMeters, force = false) {
    const distance = Math.floor(Number(distanceMeters) || 0);
    if (!session || distance <= session.lastQueuedDistance || (!force && distance - session.lastQueuedDistance < 50)) return;
    session.lastQueuedDistance = distance;
    missionQueueRef.current.push({
      kind: 'event',
      session,
      eventId: createEventId(),
      type: 'run_distance_m',
      distanceMeters: distance
    });
    persistMissionQueue();
    missionDrainRef.current();
  }

  async function drainMissionQueue() {
    if (missionDrainingRef.current) return;
    missionDrainingRef.current = true;
    try {
      while (missionQueueRef.current.length) {
        const item = missionQueueRef.current[0];
        if (item.session.status !== 'ready') {
          await startMissionRun(item.session);
          if (item.session.status !== 'ready') break;
        }
        if (item.kind === 'finish') {
          const response = await fetch(`/api/missions/run-sessions/${item.session.id}/end`, { method: 'POST' });
          if (response.status === 401) onExpiredRef.current();
          if (!response.ok) throw new Error('Could not finish mission tracking.');
          item.session.status = 'ended';
          missionQueueRef.current.shift();
          persistMissionQueue();
          continue;
        }
        const requestOwnerId = currentUserIdRef.current;
        const response = await fetch('/api/missions/events', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            eventId: item.eventId,
            sessionId: item.session.id,
            sequence: item.session.nextSequence,
            type: item.type,
            distanceMeters: item.distanceMeters,
            pickupId: item.pickupId
          })
        });
        if (response.status === 401) onExpiredRef.current();
        if (!response.ok) {
          const body = await response.json().catch(() => ({}));
          if (response.status === 404) item.session.status = 'pending';
          throw new Error(body.error || 'Could not sync mission progress.');
        }
        const result = await response.json();
        item.session.nextSequence = Number.isSafeInteger(result.nextSequence)
          ? result.nextSequence
          : item.session.nextSequence + 1;
        missionQueueRef.current.shift();
        persistMissionQueue();
        missionResultRef.current(result, { ...item, resultOwnerId: requestOwnerId });
        setMissionError('');
      }
    } catch (error) {
      setMissionError(`Mission sync pending: ${error.message || 'Progress will retry.'}`);
    } finally {
      missionDrainingRef.current = false;
    }
  }
  missionDrainRef.current = drainMissionQueue;

  useEffect(() => {
    const timer = window.setInterval(() => missionDrainRef.current(), 3000);
    return () => {
      window.clearInterval(timer);
      if (missionPulseTimerRef.current) window.clearTimeout(missionPulseTimerRef.current);
    };
  }, []);

  orbCollectionRef.current = event => {
    const session = runSessionRef.current;
    if (!session) return;
    const distance = Math.max(session.lastQueuedDistance, latestRunDistanceRef.current, Math.floor(Number(event.distanceMeters) || 0));
    session.lastQueuedDistance = distance;
    missionQueueRef.current.push({
      kind: 'event',
      session,
      eventId: createEventId(),
      type: 'orb_collected',
      distanceMeters: distance,
      pickupId: event.pickupId
    });
    persistMissionQueue();
    missionDrainRef.current();
  };

  function finishMissionRun() {
    const session = runSessionRef.current;
    if (!session) return;
    queueRunDistance(session, latestRunDistanceRef.current, true);
    missionQueueRef.current.push({ kind: 'finish', session });
    runSessionRef.current = null;
    persistMissionQueue();
    missionDrainRef.current();
  }

  const handleGameUpdate = useCallback(snapshot => {
    latestGameRef.current = snapshot;
    const previousScene = gameSceneRef.current;
    gameSceneRef.current = snapshot.scene;
    if (snapshot.scene === 'run') {
      latestRunDistanceRef.current = Math.floor(Number(snapshot.distance) || 0);
      if (previousScene !== 'run' || !runSessionRef.current) {
        const session = { id: createEventId(), status: 'pending', starting: false, nextSequence: 1, lastQueuedDistance: 0 };
        runSessionRef.current = session;
        persistMissionQueue();
        startMissionRun(session);
      }
      queueRunDistance(runSessionRef.current, latestRunDistanceRef.current);
    } else if (previousScene === 'run') finishMissionRun();
    setGame(snapshot);
  }, []);
  gameUpdateRef.current = handleGameUpdate;

  function updatePlayerData(nextData) {
    playerDataRef.current = nextData;
    setPlayerData(nextData);
    if (engineRef.current) engineRef.current.setEquipment(nextData.equipment);
    const saved = saveProgress({ player_equpement: nextData.equipment });
    if (roomRef.current) {
      saved.then(success => {
        if (success && socketRef.current && socketRef.current.connected) socketRef.current.emit('player:appearance:refresh');
      });
    }
    return saved;
  }

  const applyPlayers = useCallback((room, nextPlayers, serverTime) => {
    roomRef.current = room;
    setRoomId(room);
    setPlayers(nextPlayers);
    if (Number.isFinite(serverTime)) serverTimeOffsetRef.current = serverTime - Date.now();
    const localPlayer = nextPlayers.find(player => String(player.id) === String(user.id));
    setWeaponEnergy(localPlayer && localPlayer.weaponEnergy ? localPlayer.weaponEnergy : null);
    if (engineRef.current) {
      if (localPlayer) {
        engineRef.current.setPlayerColor(localPlayer.playerColor);
        engineRef.current.setEquipment({ weapon: localPlayer.equippedWeaponId, hat: localPlayer.equippedHatId });
      }
      engineRef.current.setArenaPlayerState(localPlayer || null);
      engineRef.current.setRemotePlayers(nextPlayers.filter(player => String(player.id) !== String(user.id)));
    }
  }, [user.id]);

  useEffect(() => {
    const engine = new GameEngine(canvasRef.current, {
      onChange: snapshot => gameUpdateRef.current(snapshot),
      onOrbCollected: event => orbCollectionRef.current(event),
      onSharedOrbCollected: event => {
        const service = worldChunkServiceRef.current;
        if (!service) return Promise.reject(new Error('Shared world is not ready to collect orbs.'));
        return service.collectOrb(event.pickupId, event.position).then(result => {
          if (orbSyncErrorRef.current === event.pickupId) {
            orbSyncErrorRef.current = null;
            setMissionError(current => current.startsWith('Orb sync pending:') ? '' : current);
          }
          if (!result) return null;
          missionResultRef.current(result, { type: 'orb_collected', source: 'shared-world' });
          return result;
        }).catch(error => {
          orbSyncErrorRef.current = event.pickupId;
          setMissionError(`Orb sync pending: ${error.message || 'collection will retry.'}`);
          throw error;
        });
      },
      onWorldChunksNeeded: (worldX, viewportWidth) => {
        if (worldChunkServiceRef.current) worldChunkServiceRef.current.ensureAround(worldX, viewportWidth);
      },
      onArenaAttack: () => {
        const socket = socketRef.current;
        if (!socket || !socket.connected) {
          engineRef.current.showToast('Multiplayer connection is unavailable');
          return;
        }
        socket.timeout(4000).emit('arena:attack', { actionId: createEventId() }, (error, response) => {
          if (error || !response) {
            if (engineRef.current) engineRef.current.showToast('Arena attack could not be confirmed');
            return;
          }
          if (response.weaponEnergy) setWeaponEnergy(response.weaponEnergy);
          if (response.error && engineRef.current) engineRef.current.showToast(response.error);
        });
      },
      onWeaponSelect: weaponId => equipItem('weapon', weaponId),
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
      setProgressLoaded(true);
    }).catch(error => {
      if (active) setProgressError(error.message || 'Failed to load game progress.');
    });
    return () => { active = false; };
  }, [onExpired, user.id]);

  useEffect(() => {
    const socket = io({ path: '/api/socket.io' });
    socketRef.current = socket;
    const worldChunkService = new WorldChunkService({
      socket,
      onChange: snapshot => {
        if (engineRef.current) engineRef.current.setSharedWorld(snapshot);
        if (snapshot.error) setNetworkStatus(`World sync: ${snapshot.error}`);
        else if (snapshot.roomId && snapshot.connected) setNetworkStatus('Room connected');
      },
      onOrbCollected: event => {
        if (String(event.collectorId) === String(user.id)) refreshMissions();
        if (orbSyncErrorRef.current === event.orbId) {
          orbSyncErrorRef.current = null;
          setMissionError(current => current.startsWith('Orb sync pending:') ? '' : current);
        }
      }
    });
    worldChunkServiceRef.current = worldChunkService;
    let hasConnected = false;
    function onConnect() {
      setSocketConnected(true);
      setNetworkStatus('Multiplayer connected');
      if (hasConnected) refreshMissions();
      hasConnected = true;
      worldChunkService.setConnected(true);
      socket.emit('rooms:subscribe', {}, response => {
        if (response && response.error) setNetworkStatus(response.error);
      });
      if (roomRef.current) {
        socket.emit('room:join', { roomId: roomRef.current }, response => {
          if (response && !response.error) {
            applyPlayers(response.roomId, response.players || [], response.serverTime);
            worldChunkService.setRoom(response.roomId);
          }
        });
      }
    }
    function onDisconnect() {
      setSocketConnected(false);
      setNetworkStatus('Multiplayer connection lost');
      setPlayers([]);
      setWeaponEnergy(null);
      setPublicRooms([]);
      setDirectoryServerTime('');
      worldChunkService.setConnected(false);
      if (engineRef.current) {
        engineRef.current.clearArenaEffects();
        engineRef.current.setArenaPlayerState(null);
        engineRef.current.setRemotePlayers([]);
      }
    }
    function onConnectError() {
      setSocketConnected(false);
      setNetworkStatus('Multiplayer unavailable');
    }
    function onRoomPlayers(snapshot) {
      if (!snapshot || typeof snapshot.roomId !== 'string' || !Array.isArray(snapshot.players)) return;
      applyPlayers(snapshot.roomId, snapshot.players, snapshot.serverTime);
    }
    function onArenaEntryRejected(payload) {
      const message = payload && typeof payload.reason === 'string' ? payload.reason : 'Arena entry was rejected.';
      setNetworkStatus(message);
      if (engineRef.current) engineRef.current.showToast(message);
    }
    function onArenaSnapshot(snapshot) {
      if (!snapshot || snapshot.roomId !== roomRef.current || !engineRef.current) return;
      engineRef.current.setArenaSnapshot(snapshot);
    }
    function onArenaEffect(effect) {
      if (!effect || effect.roomId !== roomRef.current || !engineRef.current) return;
      if (engineRef.current.setArenaEffect(effect) && typeof effect.soundKey === 'string') engineRef.current.playWeaponSound(effect.soundKey);
    }
    function onArenaMission(payload) {
      if (!payload || !payload.result || typeof payload.eventType !== 'string') return;
      missionResultRef.current(payload.result, {
        type: payload.eventType,
        eventId: payload.eventId,
        source: 'arena',
        resultOwnerId: user.id
      });
    }
    function onRoomDirectory(snapshot) {
      if (!snapshot || !Array.isArray(snapshot.rooms)) return;
      setPublicRooms(snapshot.rooms.filter(room => room && /^lobby-[1-5]$/.test(room.id) && room.visibility === 'public'));
      setDirectoryServerTime(typeof snapshot.serverTime === 'string' ? snapshot.serverTime : '');
    }
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);
    socket.on('room:players', onRoomPlayers);
    socket.on('arena:entry:rejected', onArenaEntryRejected);
    socket.on('arena:snapshot', onArenaSnapshot);
    socket.on('arena:effect', onArenaEffect);
    socket.on('arena:mission', onArenaMission);
    socket.on('rooms:snapshot', onRoomDirectory);
    socket.on('rooms:update', onRoomDirectory);
    return () => {
      socket.emit('rooms:unsubscribe');
      socket.emit('room:leave');
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onConnectError);
      socket.off('room:players', onRoomPlayers);
      socket.off('arena:entry:rejected', onArenaEntryRejected);
      socket.off('arena:snapshot', onArenaSnapshot);
      socket.off('arena:effect', onArenaEffect);
      socket.off('arena:mission', onArenaMission);
      socket.off('rooms:snapshot', onRoomDirectory);
      socket.off('rooms:update', onRoomDirectory);
      socket.disconnect();
      worldChunkService.dispose();
      if (worldChunkServiceRef.current === worldChunkService) worldChunkServiceRef.current = null;
      socketRef.current = null;
    };
  }, [applyPlayers, refreshMissions, user.id]);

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
      saveProgress({ player_equpement: currentData.equipment });
    }, 3000);
    return () => window.clearInterval(interval);
  }, [progressLoaded, saveProgress, started]);

  function startSinglePlayer(playerName) {
    setCatalogStatus({ loading: true, error: '' });
    Promise.all([loadGameCatalog(), loadAudioCatalog()]).then(([catalog, audioCatalog]) => {
      if (catalog.source !== 'api' || audioCatalog.source !== 'api') {
        throw new Error(catalog.error || audioCatalog.error || 'Game configuration is unavailable.');
      }
      const engine = engineRef.current;
      if (!engine) throw new Error('Game engine is unavailable.');
      if (worldChunkServiceRef.current) worldChunkServiceRef.current.leaveRoom();
      engine.setSharedWorld(null);
      engine.setCatalog(catalog);
      engine.setAudioCatalog(audioCatalog);
      if (!engine.start('lobby', playerName)) throw new Error(engine.catalogError || 'Game configuration is invalid.');
      setCatalogStatus({ loading: false, error: '' });
      setStarted(true);
    }).catch(error => setCatalogStatus({ loading: false, error: error.message || 'Game configuration is unavailable.' }));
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
      applyPlayers(response.roomId, response.players || [], response.serverTime);
      if (worldChunkServiceRef.current) worldChunkServiceRef.current.setRoom(response.roomId);
      engineRef.current.setSharedWorld({ roomId: response.roomId, connected: true, world: response.world, chunks: [] });
      if (!engineRef.current.start('lobby', user.username)) {
        if (socket.connected) socket.emit('room:leave');
        setNetworkStatus(engineRef.current.catalogError || 'Game world configuration is invalid.');
        return;
      }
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

  async function buyItem(kind, item) {
    const engine = engineRef.current;
    const balance = Number(missionState.balance) || 0;
    const currentData = playerDataRef.current;
    if (inventoryHas(currentData.inventory, item.id) || item.p <= 0 || balance < item.p) return;
    try {
      const response = await fetch('/api/game/purchase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemType: kind, itemKey: item.id })
      });
      if (response.status === 401) onExpiredRef.current();
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Purchase failed.');
      const equipment = kind === 'hat' ? { ...currentData.equipment, hat: item.id } : currentData.equipment;
      const nextData = { ...currentData, inventory: result.inventory, equipment };
      if (engine) {
        engine.setCoins(Number(result.balance));
        engine.playSound('buy');
      }
      missionMutationVersionRef.current += 1;
      setMissionState(current => ({ ...current, balance: Number(result.balance), loading: false, error: '' }));
      setProgressError('');
      const equipmentSaved = updatePlayerData(nextData);
      if (kind === 'hat' && !(await equipmentSaved)) setProgressError('Item purchased, but equipment could not be saved.');
    } catch (error) {
      setProgressError(error.message || 'Purchase failed.');
      if (error.message === 'Not enough duckcoins.') refreshMissions();
    }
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
    setSaveStatus('Saving…');
    const saved = await saveProgress({ player_equpement: currentData.equipment });
    setSaveStatus(saved ? '✓ Saved' : 'Save failed');
    if (saved && engineRef.current) {
      engineRef.current.playSound('win');
      engineRef.current.showToast('Equipment saved');
    }
  }

  function toggleSound() {
    if (engineRef.current) engineRef.current.toggleSound();
  }

  function leaveScene() {
    const engine = engineRef.current;
    if (!engine || engine.scene === 'lobby') return;
    engine.playSound('click');
    engine.changeScene('lobby');
  }

  async function leaveRoom() {
    if (!roomRef.current && !started) return;
    const hadRoom = Boolean(roomRef.current);
    const socket = socketRef.current;
    finishMissionRun();
    if (worldChunkServiceRef.current) worldChunkServiceRef.current.leaveRoom();
    if (engineRef.current) engineRef.current.stop();
    if (engineRef.current) engineRef.current.setInputBlocked(false);
    setActiveStation(null);
    applyPlayers('', []);
    setNetworkStatus('Saving game progress…');
    const currentData = playerDataRef.current;
    await saveProgress({ player_equpement: currentData.equipment });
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
        onLeaveScene={leaveScene}
        scene={game ? game.scene : 'lobby'}
        isGameActive={started}
        multiplayerStatus={networkStatus}
        muted={game ? game.muted : false}
        onToggleSound={toggleSound}
      />
      <GameStage>
        <GameCanvas ref={canvasRef} onResize={resizeCanvas} />
        {(progressError || missionError || catalogStatus.loading || catalogStatus.error || (game && game.configurationError)) && <ProgressNotice role={progressError || missionError || catalogStatus.error || (game && game.configurationError) ? 'alert' : 'status'}>{progressError || missionError || (game && game.configurationError) || (catalogStatus.loading ? 'Loading game catalogs…' : catalogStatus.error ? `Game catalog unavailable: ${catalogStatus.error}` : '')}</ProgressNotice>}
        {started ? (
          <>
            <HUD
              coins={missionState.balance}
              health={game ? game.health : 100}
              maxHealth={game ? game.maxHealth : 100}
              scene={game ? game.scene : 'lobby'}
              distanceMeters={game ? game.distance : 0}
              missions={missionState}
              weapon={weaponCatalog.find(item => item.weaponKey === playerData.equipment.weapon)}
              weaponEnergy={weaponEnergy}
              serverTimeOffsetMs={serverTimeOffsetRef.current}
              saveStatus={saveStatus}
              onSave={saveNow}
              toast={game ? game.toast : ''}
              rewardNotification={rewardNotifications[0]}
              onRewardNotificationDismiss={dismissRewardNotification}
              onRewardNotificationDisplayed={playRewardNotificationSound}
              controls="A/D or ←/→ move · Space jump · E interact · Q lobby · M sound"
            />
            <ArenaRespawnOverlay arenaState={game && game.scene === 'arena' ? game.arenaState : null} serverTimeOffsetMs={serverTimeOffsetRef.current} />
            <Hotbar
              items={weaponCatalog.filter(item => item.weaponKey === 'fist' || inventoryHas(playerData.inventory, item.weaponKey)).map(item => ({ id: item.weaponKey, name: item.name, icon: item.icon }))}
              activeId={playerData.equipment.weapon}
              onSelect={id => equipItem('weapon', id)}
              energyByWeapon={weaponEnergy ? weaponEnergy.weapons : {}}
            />
            <StationPanel
              station={activeStation}
              coins={missionState.balance}
              inventory={playerData.inventory}
              equipment={playerData.equipment}
              missions={missionState}
              onBuy={buyItem}
              onEquip={equipItem}
              onRetryMissions={refreshMissions}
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
            publicRooms={publicRooms}
            serverTime={directoryServerTime}
            onCreateRoom={createRoom}
            onJoinRoom={joinRoom}
            onJoinLobby={joinLobby}
          />
        )}
      </GameStage>
    </GameScope>
  );
}