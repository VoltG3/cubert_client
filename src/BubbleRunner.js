import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import styled from 'styled-components';
import { apiFetch as fetch, API_BASE_URL } from './api/client';
import GameEngine from './game/core/GameEngine';
import { loadGameCatalog } from './game/services/GameCatalogService';
import { loadAudioCatalog } from './game/services/AudioCatalogService';
import WorldChunkService from './game/services/WorldChunkService';
import GameScope from './game/ui/GameScope';
import GameCanvas from './game/ui/GameCanvas';
import ArenaRespawnOverlay from './game/ui/ArenaRespawnOverlay';
import ArenaConnectionOverlay from './game/ui/ArenaConnectionOverlay';
import ArenaScoreboard from './game/ui/ArenaScoreboard';
import HUD from './game/ui/HUD';
import TitleScreen from './game/ui/TitleScreen';
import GameHeader from './game/ui/GameHeader';
import StationPanel from './game/ui/StationPanel';
import Hotbar from './game/ui/Hotbar';
import PlayerFeaturePanels from './game/ui/PlayerFeaturePanels';
import GameChat from './game/ui/GameChat';
import PlayerStatisticsPanel from './game/ui/PlayerStatisticsPanel';
import PlayerLeaderboardPanel from './game/ui/PlayerLeaderboardPanel';
import InactivityOverlay from './game/ui/InactivityOverlay';
import DuckcoinTransferPanel from './game/ui/DuckcoinTransferPanel';
import AdminChatModerationPanel from './game/ui/AdminChatModerationPanel';
import GameRestrictionNotice from './game/ui/GameRestrictionNotice';
import { mergeRewardNotifications } from './game/ui/rewardQueue';
import { categoryKeyForEvent } from './game/ui/missionTracker';

const DEFAULT_PLAYER_DATA = {
  inventory: ['duck_beak'],
  healingInventory: [],
  equipment: { weapon: 'fist', hat: 'none', accessory: 'duck_beak' },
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
  const healingInventory = parseStoredJson(progress.healing_inventory, []);
  const equipment = parseStoredJson(progress.player_equpement, {});
  const missions = parseStoredJson(progress.player_missions, {});
  const missionProgress = missions.progress && typeof missions.progress === 'object' ? missions.progress : {};
  return {
    inventory: Array.isArray(inventory) ? inventory : [],
    healingInventory: Array.isArray(healingInventory) ? healingInventory.filter(item => item && typeof item.itemKey === 'string' && Number.isSafeInteger(Number(item.quantity)) && Number(item.quantity) > 0)
      .map(item => ({ itemKey: item.itemKey, quantity: Number(item.quantity) })) : [],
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

function localHealingRequestId(userId, scene, itemKey, health) {
  const storageKey = `cubert-healing-request:${userId}:${scene}:${itemKey}:${Math.floor(health)}`;
  const now = Date.now();
  try {
    const stored = JSON.parse(window.localStorage.getItem(storageKey) || 'null');
    if (stored && typeof stored.requestId === 'string' && now - stored.createdAt < 3000) return stored.requestId;
    const requestId = createEventId();
    window.localStorage.setItem(storageKey, JSON.stringify({ requestId, createdAt: now }));
    return requestId;
  } catch {
    return createEventId();
  }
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
  const [healingItems, setHealingItems] = useState([]);
  const [selectedHealingItemKey, setSelectedHealingItemKey] = useState(null);
  const [missionState, setMissionState] = useState(DEFAULT_MISSION_STATE);
  const [rewardNotifications, setRewardNotifications] = useState([]);
  const [missionError, setMissionError] = useState('');
  const [weaponCatalog, setWeaponCatalog] = useState([]);
  const [weaponEnergy, setWeaponEnergy] = useState(null);
  const [catalogStatus, setCatalogStatus] = useState({ loading: false, error: '' });
  const [activeStation, setActiveStation] = useState(null);
  const [saveStatus, setSaveStatus] = useState('');
  const [weaponOverlayVisible, setWeaponOverlayVisible] = useState(true);
  const [activeFeaturePanel, setActiveFeaturePanel] = useState(null);
  const [chatUnread, setChatUnread] = useState(0);
  const [transferUnread, setTransferUnread] = useState(0);
  const [inactivityWarning, setInactivityWarning] = useState(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [gameRestriction, setGameRestriction] = useState(null);
  const canvasRef = useRef(null);
  const engineRef = useRef(null);
  const socketRef = useRef(null);
  const worldChunkServiceRef = useRef(null);
  const orbSyncErrorRef = useRef(null);
  const activeHealingItemKeyRef = useRef(null);
  const healingItemsRef = useRef([]);
  const healingConsumptionQueueRef = useRef(Promise.resolve());
  const healingPurchaseInFlightRef = useRef(new Set());
  const healingPurchaseRequestRef = useRef(new Map());
  const roomRef = useRef('');
  const arenaEntryRequestRef = useRef(null);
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
  const missionRecoveryWarningRef = useRef(false);
  const runSessionRef = useRef(null);
  const gameSceneRef = useRef('lobby');
  const latestRunDistanceRef = useRef(0);
  const activeFeaturePanelRef = useRef(null);
  const inactivityLogoutTimerRef = useRef(null);
  const onExpiredRef = useRef(onExpired);
  onExpiredRef.current = onExpired;
  const missionQueueStorageKey = `cubert-mission-events-${user.id}`;
  const hasActiveGameRestriction = Boolean(gameRestriction && gameRestriction.status === 'active' && new Date(gameRestriction.expiresAt).getTime() > Date.now());

  const refreshChatUnread = useCallback(async () => {
    try {
      const response = await fetch('/api/chat/unread', { cache: 'no-store' });
      if (response.status === 401) {
        onExpiredRef.current();
        return;
      }
      if (!response.ok) return;
      const result = await response.json();
      if (Number.isSafeInteger(Number(result.total)) && Number(result.total) >= 0) setChatUnread(Number(result.total));
    } catch {
      // The persisted unread count will be restored by the next successful refresh.
    }
  }, []);

  const refreshTransferUnread = useCallback(async () => {
    try {
      const response = await fetch('/api/transfers/unread', { cache: 'no-store' });
      if (response.status === 401) {
        onExpiredRef.current();
        return;
      }
      if (!response.ok) return;
      const result = await response.json();
      if (Number.isSafeInteger(Number(result.unreadCount)) && Number(result.unreadCount) >= 0) setTransferUnread(Number(result.unreadCount));
    } catch {
      // The persisted unread count will be restored by the next successful refresh.
    }
  }, []);

  const applyWalletBalance = useCallback(balance => {
    const nextBalance = Number(balance);
    if (!Number.isSafeInteger(nextBalance) || nextBalance < 0) return;
    setMissionState(current => ({ ...current, balance: nextBalance }));
    if (engineRef.current) engineRef.current.setCoins(nextBalance);
  }, []);

  function applyHealingInventory(inventory) {
    const healingInventory = Array.isArray(inventory) ? inventory.filter(item => item && typeof item.itemKey === 'string' &&
      Number.isSafeInteger(Number(item.quantity)) && Number(item.quantity) > 0)
      .map(item => ({ itemKey: item.itemKey, quantity: Number(item.quantity) })) : [];
    const nextData = { ...playerDataRef.current, healingInventory };
    playerDataRef.current = nextData;
    setPlayerData(nextData);
  }

  function refreshHealingInventory() {
    return fetch('/api/game/items', { cache: 'no-store' }).then(async response => {
      if (response.status === 401) {
        onExpiredRef.current();
        return null;
      }
      if (!response.ok) return null;
      const result = await response.json();
      applyHealingInventory(result.inventory);
      return result.inventory;
    }).catch(() => null);
  }

  function toggleAutoHeal(itemKey) {
    const quantity = (playerDataRef.current.healingInventory || []).find(item => item.itemKey === itemKey)?.quantity || 0;
    const item = healingItemsRef.current.find(entry => entry.itemKey === itemKey && entry.isActive !== false);
    const next = activeHealingItemKeyRef.current === itemKey ? null : itemKey;
    if (next && (quantity < 1 || !item)) return;
    const engine = engineRef.current;
    if (!engine || !['arena', 'run'].includes(engine.scene)) {
      if (engine) engine.showToast('Activate HP reserve in Arena or Bubble Run');
      return;
    }
    if (engine.scene === 'arena' && roomRef.current) {
      const socket = socketRef.current;
      if (!socket || !socket.connected) {
        engine.showToast('Arena reserve requires a multiplayer connection');
        return;
      }
      const reserve = next ? { itemKey: next, quantity, healAmount: item.healAmount } : null;
      const previousKey = activeHealingItemKeyRef.current;
      const previousReserve = engine.arenaState ? { ...engine.arenaState } : null;
      if (!engine.setHealingReserve(next, reserve ? reserve.quantity : 0, reserve ? reserve.healAmount : 0)) return;
      activeHealingItemKeyRef.current = next;
      setSelectedHealingItemKey(next);
      socket.timeout(4000).emit('arena:reserve', {
        requestId: createEventId(),
        itemKey: next,
        lifeId: engine.arenaState && engine.arenaState.lifeId,
        hpRevision: engine.arenaState && engine.arenaState.hpRevision
      }, (error, response) => {
        if (error || !response || response.error) {
          if (engineRef.current === engine) {
            engine.restoreHealingReserve(previousReserve);
            activeHealingItemKeyRef.current = previousKey;
            setSelectedHealingItemKey(previousKey);
            engine.showToast(response && response.error || 'HP reserve could not be confirmed');
          }
          return;
        }
        if (Array.isArray(response.inventory)) applyHealingInventory(response.inventory);
        if (Array.isArray(response.players)) applyPlayers(response.roomId, response.players, response.serverTime, response.sceneCounts);
      });
      engine.playSound('click');
      return;
    }
    if (!engine.setHealingReserve(next, quantity, item && item.healAmount)) return;
    activeHealingItemKeyRef.current = next;
    setSelectedHealingItemKey(next);
    engine.playSound('click');
  }

  function handleFeaturePanelChange(panel) {
    activeFeaturePanelRef.current = panel;
    setActiveFeaturePanel(panel);
  }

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
    missionRecoveryWarningRef.current = false;
    setMissionError('');
  }, [user.id]);

  useEffect(() => {
    let active = true;
    async function refreshRestriction() {
      try {
        const response = await fetch('/api/chat/restriction', { cache: 'no-store' });
        if (!response.ok) return;
        const result = await response.json();
        if (active) setGameRestriction(result.data || null);
      } catch {
        // Keep the last known restriction state while temporarily offline.
      }
    }
    refreshRestriction();
    const timer = window.setInterval(refreshRestriction, 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [user.id]);

  useEffect(() => {
    if (engineRef.current) {
      const restrictionActive = gameRestriction && gameRestriction.status === 'active' && new Date(gameRestriction.expiresAt).getTime() > Date.now();
      engineRef.current.setInputBlocked(Boolean(restrictionActive));
    }
  }, [gameRestriction]);

  function showMissionSyncError(message) {
    if (!missionRecoveryWarningRef.current) setMissionError(message);
  }

  function clearMissionSyncError() {
    if (!missionRecoveryWarningRef.current) setMissionError('');
  }

  function discardEndedMissionSession(session) {
    session.status = 'ended';
    missionQueueRef.current = missionQueueRef.current.filter(item => item.session.id !== session.id);
    persistMissionQueue();
    missionRecoveryWarningRef.current = true;
    setMissionError('Mission sync warning: queued progress from an ended run could not be recovered.');
  }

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
        reason: item.reason,
        eventId: item.eventId,
        type: item.type,
        distanceMeters: item.distanceMeters,
        pickupId: item.pickupId
      }))));
    } catch (error) {
      showMissionSyncError('Mission sync pending in this tab; browser storage is unavailable.');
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
        if (item.kind === 'finish') return { kind: 'finish', session, reason: ['defeat', 'exit'].includes(item.reason) ? item.reason : 'exit' };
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

  useEffect(() => {
    let active = true;
    fetch('/api/catalog/healing-items', { cache: 'no-store' }).then(async response => {
      if (response.status === 401) {
        onExpiredRef.current();
        return null;
      }
      if (!response.ok) throw new Error('Failed to load healing items.');
      return response.json();
    }).then(result => {
      if (!active || !result || !Array.isArray(result.data)) return;
      const items = result.data.filter(item => item && typeof item.itemKey === 'string' && typeof item.name === 'string' &&
        Number.isSafeInteger(Number(item.price)) && Number(item.price) >= 0 && Number.isSafeInteger(Number(item.healAmount)) && Number(item.healAmount) > 0)
        .map(item => ({ ...item, price: Number(item.price), healAmount: Number(item.healAmount), isActive: true }))
        .sort((left, right) => left.sortOrder - right.sortOrder);
      healingItemsRef.current = items;
      setHealingItems(items);
    }).catch(error => {
      if (active) setProgressError(error.message || 'Failed to load healing items.');
    });
    return () => { active = false; };
  }, [user.id]);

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
      if (response.status === 410) {
        discardEndedMissionSession(session);
        return;
      }
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error || 'Could not start mission tracking.');
      }
      const result = await response.json();
      if (result.sessionId !== session.id) throw new Error('Run session identifier did not match.');
      session.nextSequence = Number.isSafeInteger(result.nextSequence) ? result.nextSequence : session.nextSequence;
      session.status = 'ready';
      persistMissionQueue();
      clearMissionSyncError();
      missionDrainRef.current();
    } catch (error) {
      session.status = 'pending';
      showMissionSyncError(`Mission sync pending: ${error.message || 'Could not start run.'}`);
    } finally {
      session.starting = false;
    }
  }

  function queueRunDistance(session, distanceMeters, force = false) {
    const distance = Math.floor(Number(distanceMeters) || 0);
    if (!session || session.status === 'ended' || distance <= session.lastQueuedDistance || (!force && distance - session.lastQueuedDistance < 50)) return;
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
          if (item.session.status === 'ended') continue;
          if (item.session.status !== 'ready') break;
        }
        if (item.kind === 'finish') {
          const response = await fetch(`/api/missions/run-sessions/${item.session.id}/end`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ reason: item.reason || 'exit' })
          });
          if (response.status === 401) onExpiredRef.current();
          if (response.status === 410) {
            discardEndedMissionSession(item.session);
            continue;
          }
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
          if (response.status === 410) {
            discardEndedMissionSession(item.session);
            continue;
          }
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
        clearMissionSyncError();
      }
    } catch (error) {
      showMissionSyncError(`Mission sync pending: ${error.message || 'Progress will retry.'}`);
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
    if (!session || session.status === 'ended') return;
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

  function finishMissionRun(transitionReason) {
    const session = runSessionRef.current;
    if (!session) return;
    if (session.status === 'ended') {
      runSessionRef.current = null;
      return;
    }
    queueRunDistance(session, latestRunDistanceRef.current, true);
    missionQueueRef.current.push({ kind: 'finish', session, reason: transitionReason === 'run_defeat' ? 'defeat' : 'exit' });
    runSessionRef.current = null;
    persistMissionQueue();
    missionDrainRef.current();
  }

  function consumeHealingReserve({ itemKey, quantity }) {
    const count = Number(quantity);
    if (typeof itemKey !== 'string' || !Number.isSafeInteger(count) || count < 1) return;
    const currentInventory = playerDataRef.current.healingInventory || [];
    const currentlyOwned = currentInventory.find(entry => entry.itemKey === itemKey)?.quantity || 0;
    applyHealingInventory(currentInventory.map(entry => entry.itemKey === itemKey
      ? { ...entry, quantity: Math.max(0, entry.quantity - count) } : entry));
    const consume = async () => {
      for (let index = 0; index < Math.min(count, currentlyOwned); index += 1) {
        const requestId = createEventId();
        const response = await fetch('/api/game/items/consume', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ itemKey, requestId })
        });
        if (response.status === 401) {
          onExpiredRef.current();
          throw new Error('Your session expired.');
        }
        const result = await response.json();
        if (!response.ok) throw new Error(typeof result.error === 'string' ? result.error : 'Reserved healing item could not be consumed.');
        applyHealingInventory(result.inventory);
      }
    };
    healingConsumptionQueueRef.current = healingConsumptionQueueRef.current.catch(() => {}).then(consume).catch(error => {
      if (error.message !== 'Your session expired.' && engineRef.current) engineRef.current.showToast(error.message);
      refreshHealingInventory();
    });
  }

  async function waitForMissionQueue() {
    const deadline = Date.now() + 10000;
    while (missionQueueRef.current.length && Date.now() < deadline) {
      if (!missionDrainingRef.current) await missionDrainRef.current();
      if (missionQueueRef.current.length) await new Promise(resolve => window.setTimeout(resolve, 100));
    }
    return missionQueueRef.current.length === 0;
  }

  const handleGameUpdate = useCallback(snapshot => {
    latestGameRef.current = snapshot;
    const previousScene = gameSceneRef.current;
    gameSceneRef.current = snapshot.scene;
    const activeReserveKey = typeof snapshot.reserveItemKey === 'string' ? snapshot.reserveItemKey : null;
    if (activeHealingItemKeyRef.current !== activeReserveKey) {
      activeHealingItemKeyRef.current = activeReserveKey;
      setSelectedHealingItemKey(activeReserveKey);
    }
    if (snapshot.scene === 'run') {
      latestRunDistanceRef.current = Math.floor(Number(snapshot.distance) || 0);
      if (previousScene !== 'run' || !runSessionRef.current) {
        const session = { id: createEventId(), status: 'pending', starting: false, nextSequence: 1, lastQueuedDistance: 0 };
        runSessionRef.current = session;
        persistMissionQueue();
        startMissionRun(session);
      }
      queueRunDistance(runSessionRef.current, latestRunDistanceRef.current);
    } else if (previousScene === 'run') finishMissionRun(snapshot.transitionReason);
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

  const applyPlayers = useCallback((room, nextPlayers, serverTime, sceneCounts) => {
    roomRef.current = room;
    setRoomId(room);
    setPlayers(nextPlayers);
    if (Number.isFinite(serverTime)) serverTimeOffsetRef.current = serverTime - Date.now();
    const localPlayer = nextPlayers.find(player => String(player.id) === String(user.id));
    setWeaponEnergy(localPlayer && localPlayer.weaponEnergy ? localPlayer.weaponEnergy : null);
    if (engineRef.current) {
      engineRef.current.setRoomSceneCounts(sceneCounts);
      if (localPlayer) {
        engineRef.current.setPlayerColor(localPlayer.playerColor);
        engineRef.current.setEquipment({
          weapon: localPlayer.equippedWeaponId, hat: localPlayer.equippedHatId, accessory: localPlayer.equippedAccessoryId
        });
      }
      engineRef.current.setArenaPlayerState(localPlayer || null, serverTime);
      engineRef.current.setRemotePlayers(nextPlayers.filter(player => String(player.id) !== String(user.id)), serverTime);
    }
  }, [user.id]);

  useEffect(() => {
    const engine = new GameEngine(canvasRef.current, {
      onChange: snapshot => gameUpdateRef.current(snapshot),
      onOrbCollected: event => orbCollectionRef.current(event),
      onHealingItemCollected: result => applyHealingInventory(result.inventory),
      onHealingReserveUsed: event => consumeHealingReserve(event),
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
      onSharedHealingItemCollected: event => {
        const service = worldChunkServiceRef.current;
        if (!service) return Promise.reject(new Error('Shared world is not ready to collect healing items.'));
        return service.collectHealingItem(event.pickupId).then(result => {
          if (result && result.inventory) applyHealingInventory(result.inventory);
          return result;
        });
      },
      onWorldChunksNeeded: (worldX, viewportWidth) => {
        const service = worldChunkServiceRef.current;
        if (!service) return;
        service.ensureAround(worldX, viewportWidth);
        if (service.soloWorld && engineRef.current && engineRef.current.scene === 'run') {
          service.updateSoloPosition({ x: worldX, y: engineRef.current.groundY() - engineRef.current.player.y });
        }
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
      onArenaEnter: requestId => {
        const socket = socketRef.current;
        if (!socket || !socket.connected) {
          engineRef.current.completeArenaEntry(requestId, { error: 'Multiplayer is disconnected. Reconnect and retry.' });
          return;
        }
        const timer = window.setTimeout(() => {
          if (!arenaEntryRequestRef.current || arenaEntryRequestRef.current.requestId !== requestId) return;
          arenaEntryRequestRef.current = null;
          socket.emit('arena:cancel-entry', { requestId });
          if (engineRef.current) engineRef.current.completeArenaEntry(requestId, { error: 'Arena connection timed out. Please retry.' });
        }, 10000);
        arenaEntryRequestRef.current = { requestId, timer };
        socket.emit('arena:enter', { requestId }, response => {
          const pending = arenaEntryRequestRef.current;
          if (!pending || pending.requestId !== requestId) return;
          window.clearTimeout(pending.timer);
          arenaEntryRequestRef.current = null;
          if (!response) {
            if (engineRef.current) engineRef.current.completeArenaEntry(requestId, { error: 'Arena entry returned no response. Please retry.' });
            return;
          }
          if (engineRef.current) engineRef.current.completeArenaEntry(requestId, response);
          if (response.error) return;
          applyPlayers(response.roomId, response.players || [], response.serverTime, response.sceneCounts);
        });
      },
      onArenaEntryCancel: requestId => {
        const pending = arenaEntryRequestRef.current;
        if (pending && pending.requestId === requestId) {
          window.clearTimeout(pending.timer);
          arenaEntryRequestRef.current = null;
        }
        const socket = socketRef.current;
        if (socket && socket.connected) socket.emit('arena:cancel-entry', { requestId });
      },
      onWeaponSelect: weaponId => equipItem('weapon', weaponId),
      onMeaningfulInput: inputCode => {
        const socket = socketRef.current;
        if (socket && socket.connected) socket.emit('session:input', { inputCode });
      },
      onStationInteract: station => {
        engineRef.current.setInputBlocked(true);
        setActiveStation(station);
      }
    });
    engineRef.current = engine;
    return () => {
      if (arenaEntryRequestRef.current) window.clearTimeout(arenaEntryRequestRef.current.timer);
      arenaEntryRequestRef.current = null;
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
    const socket = io(API_BASE_URL || undefined, { path: '/api/socket.io', withCredentials: true });
    socketRef.current = socket;
    const worldChunkService = new WorldChunkService({
      socket,
      onChange: snapshot => {
        if (engineRef.current) engineRef.current.setSharedWorld(snapshot);
        if (snapshot.error) setNetworkStatus(`World sync: ${snapshot.error}`);
        else if (snapshot.soloWorld && snapshot.connected) setNetworkStatus('Personal run world connected');
        else if (snapshot.roomId && snapshot.connected) setNetworkStatus('Room connected');
      },
      onOrbCollected: event => {
        if (String(event.collectorId) === String(user.id)) refreshMissions();
        if (orbSyncErrorRef.current === event.orbId) {
          orbSyncErrorRef.current = null;
          setMissionError(current => current.startsWith('Orb sync pending:') ? '' : current);
        }
      },
      onHealingItemCollected: event => {
        if (String(event.collectorId) === String(user.id)) refreshHealingInventory();
      }
    });
    worldChunkServiceRef.current = worldChunkService;
    let hasConnected = false;
    function onConnect() {
      setSocketConnected(true);
      setNetworkStatus('Multiplayer connected');
      refreshChatUnread();
      refreshTransferUnread();
      if (hasConnected) refreshMissions();
      hasConnected = true;
      worldChunkService.setConnected(true);
      socket.emit('rooms:subscribe', {}, response => {
        if (response && response.error) setNetworkStatus(response.error);
      });
      if (roomRef.current) {
        socket.emit('room:join', { roomId: roomRef.current }, response => {
          if (response && !response.error) {
            applyPlayers(response.roomId, response.players || [], response.serverTime, response.sceneCounts);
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
        engineRef.current.setRoomSceneCounts(null);
        if (engineRef.current.arenaEntry.status === 'connecting') {
          engineRef.current.completeArenaEntry(engineRef.current.arenaEntry.requestId, { error: 'Multiplayer disconnected. Reconnect and retry.' });
        }
        if (arenaEntryRequestRef.current) window.clearTimeout(arenaEntryRequestRef.current.timer);
        arenaEntryRequestRef.current = null;
        engineRef.current.clearArenaEffects();
        engineRef.current.setArenaPlayerState(null);
        engineRef.current.setRemotePlayers([]);
      }
    }
    function onConnectError(error) {
      setSocketConnected(false);
      setNetworkStatus('Multiplayer unavailable');
      if (error && error.message === 'unauthorized') onExpiredRef.current();
    }
    function onSessionExpired() {
      onExpiredRef.current();
    }
    function onChatUnread(notification) {
      refreshChatUnread();
      if (notification && String(notification.senderId) !== String(user.id) && activeFeaturePanelRef.current !== 'chat' && engineRef.current) {
        engineRef.current.playSound('click');
      }
    }
    function onTransferEvent(event) {
      if (event && event.balance !== undefined) applyWalletBalance(event.balance);
      refreshTransferUnread();
    }
    function onTransferOffer() {
      refreshTransferUnread();
      if (activeFeaturePanelRef.current !== 'transfers' && engineRef.current) engineRef.current.playSound('click');
    }
    function onSessionWarning(warning) {
      if (!warning || !Number.isFinite(Number(warning.deadline))) return;
      setInactivityWarning(warning);
      setSessionExpired(false);
    }
    function onSessionActivity() {
      setInactivityWarning(null);
      setSessionExpired(false);
      if (inactivityLogoutTimerRef.current) window.clearTimeout(inactivityLogoutTimerRef.current);
      inactivityLogoutTimerRef.current = null;
    }
    function onSessionLogout() {
      setInactivityWarning(null);
      setSessionExpired(true);
      if (inactivityLogoutTimerRef.current) window.clearTimeout(inactivityLogoutTimerRef.current);
      inactivityLogoutTimerRef.current = window.setTimeout(() => onExpiredRef.current(), 1500);
    }
    function onGameRestriction(event) {
      if (!event || !['restricted', 'released'].includes(event.type)) return;
      setGameRestriction(event.restriction || { status: event.type === 'released' ? 'released' : 'active' });
      if (event.type === 'restricted') setNetworkStatus('Game access is temporarily restricted. Chat remains available.');
      else setNetworkStatus('Game restriction lifted. You can play again.');
    }
    function onRoomPlayers(snapshot) {
      if (!snapshot || typeof snapshot.roomId !== 'string' || !Array.isArray(snapshot.players)) return;
      applyPlayers(snapshot.roomId, snapshot.players, snapshot.serverTime, snapshot.sceneCounts);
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
    function onHealingInventory(payload) {
      if (payload && Array.isArray(payload.inventory)) applyHealingInventory(payload.inventory);
    }
    function onArenaReserveError(payload) {
      if (payload && typeof payload.message === 'string' && engineRef.current) engineRef.current.showToast(payload.message);
      if (engineRef.current && engineRef.current.arenaState) {
        activeHealingItemKeyRef.current = null;
        setSelectedHealingItemKey(null);
      }
    }
    function onRoomDirectory(snapshot) {
      if (!snapshot || !Array.isArray(snapshot.rooms)) return;
      setPublicRooms(snapshot.rooms.filter(room => room && /^lobby-[1-5]$/.test(room.id) && room.visibility === 'public'));
      setDirectoryServerTime(typeof snapshot.serverTime === 'string' ? snapshot.serverTime : '');
    }
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);
    socket.on('session:expired', onSessionExpired);
    socket.on('chat:unread', onChatUnread);
    socket.on('duckcoin:transfer', onTransferEvent);
    socket.on('duckcoin:offer', onTransferOffer);
    socket.on('session:warning', onSessionWarning);
    socket.on('session:activity', onSessionActivity);
    socket.on('session:logout', onSessionLogout);
    socket.on('game:restriction', onGameRestriction);
    socket.on('room:players', onRoomPlayers);
    socket.on('arena:entry:rejected', onArenaEntryRejected);
    socket.on('arena:snapshot', onArenaSnapshot);
    socket.on('arena:effect', onArenaEffect);
    socket.on('arena:mission', onArenaMission);
    socket.on('items:inventory', onHealingInventory);
    socket.on('arena:reserve:error', onArenaReserveError);
    socket.on('rooms:snapshot', onRoomDirectory);
    socket.on('rooms:update', onRoomDirectory);
    return () => {
      socket.emit('rooms:unsubscribe');
      socket.emit('room:leave');
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onConnectError);
      socket.off('session:expired', onSessionExpired);
      socket.off('chat:unread', onChatUnread);
      socket.off('duckcoin:transfer', onTransferEvent);
      socket.off('duckcoin:offer', onTransferOffer);
      socket.off('session:warning', onSessionWarning);
      socket.off('session:activity', onSessionActivity);
      socket.off('session:logout', onSessionLogout);
      socket.off('game:restriction', onGameRestriction);
      if (inactivityLogoutTimerRef.current) window.clearTimeout(inactivityLogoutTimerRef.current);
      socket.off('room:players', onRoomPlayers);
      socket.off('arena:entry:rejected', onArenaEntryRejected);
      socket.off('arena:snapshot', onArenaSnapshot);
      socket.off('arena:effect', onArenaEffect);
      socket.off('arena:mission', onArenaMission);
      socket.off('items:inventory', onHealingInventory);
      socket.off('arena:reserve:error', onArenaReserveError);
      socket.off('rooms:snapshot', onRoomDirectory);
      socket.off('rooms:update', onRoomDirectory);
      socket.disconnect();
      worldChunkService.dispose();
      if (worldChunkServiceRef.current === worldChunkService) worldChunkServiceRef.current = null;
      socketRef.current = null;
    };
  }, [applyPlayers, applyWalletBalance, refreshChatUnread, refreshMissions, refreshTransferUnread, user.id]);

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
    if (hasActiveGameRestriction) {
      setNetworkStatus('Game access is temporarily restricted. Chat remains available.');
      return;
    }
    setCatalogStatus({ loading: true, error: '' });
    Promise.all([loadGameCatalog(), loadAudioCatalog()]).then(([catalog, audioCatalog]) => {
      if (catalog.source !== 'api' || audioCatalog.source !== 'api') {
        throw new Error(catalog.error || audioCatalog.error || 'Game configuration is unavailable.');
      }
      const engine = engineRef.current;
      if (!engine) throw new Error('Game engine is unavailable.');
      engine.setSharedWorld(null);
      engine.setRoomSceneCounts(null);
      engine.setCatalog(catalog);
      engine.setAudioCatalog(audioCatalog);
      if (!engine.start('lobby', playerName)) throw new Error(engine.catalogError || 'Game configuration is invalid.');
      engine.setPlayerIdentity(user.id, user.username);
      if (worldChunkServiceRef.current) worldChunkServiceRef.current.setSoloWorld(user.id).catch(error => setNetworkStatus(error.message || 'Personal run world is unavailable.'));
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
        if (response && response.code === 'GAME_RESTRICTED' && response.restriction) setGameRestriction(response.restriction);
        return;
      }
      applyPlayers(response.roomId, response.players || [], response.serverTime, response.sceneCounts);
      if (worldChunkServiceRef.current) worldChunkServiceRef.current.setRoom(response.roomId);
      engineRef.current.setSharedWorld({ roomId: response.roomId, connected: true, world: response.world, chunks: [] });
      if (!engineRef.current.start('lobby', user.username)) {
        if (socket.connected) socket.emit('room:leave');
        setNetworkStatus(engineRef.current.catalogError || 'Game world configuration is invalid.');
        return;
      }
      engineRef.current.setPlayerIdentity(user.id, user.username);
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
    if (engineRef.current) engineRef.current.setInputBlocked(hasActiveGameRestriction);
  }

  async function buyItem(kind, item) {
    const engine = engineRef.current;
    const balance = Number(missionState.balance) || 0;
    const currentData = playerDataRef.current;
    if (kind === 'healing') {
      if (!item || typeof item.id !== 'string' || item.p <= 0 || balance < item.p || healingPurchaseInFlightRef.current.has(item.id)) return;
      healingPurchaseInFlightRef.current.add(item.id);
      const requestId = healingPurchaseRequestRef.current.get(item.id) || createEventId();
      healingPurchaseRequestRef.current.set(item.id, requestId);
      try {
        const response = await fetch('/api/game/items/purchase', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ itemKey: item.id, quantity: 1, requestId })
        });
        if (response.status === 401) onExpiredRef.current();
        const result = await response.json();
        if (!response.ok) {
          if (response.status < 500) healingPurchaseRequestRef.current.delete(item.id);
          if (result.error && result.error.code === 'GAME_RESTRICTED' && result.error.restriction) setGameRestriction(result.error.restriction);
          throw new Error(typeof result.error === 'string' ? result.error : result.error && result.error.message || 'Healing item purchase failed.');
        }
        healingPurchaseRequestRef.current.delete(item.id);
        applyHealingInventory(result.inventory);
        applyWalletBalance(result.balance);
        setProgressError('');
        if (engineRef.current) {
          engineRef.current.playSound('buy');
          engineRef.current.showToast(`${item.n} added to inventory`);
        }
      } catch (error) {
        setProgressError(error.message || 'Healing item purchase failed.');
        if (error.message === 'Not enough duckcoins.') refreshMissions();
      } finally {
        healingPurchaseInFlightRef.current.delete(item.id);
      }
      return;
    }
    if (inventoryHas(currentData.inventory, item.id) || item.p <= 0 || balance < item.p) return;
    try {
      const response = await fetch('/api/game/purchase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemType: kind, itemKey: item.id })
      });
      if (response.status === 401) onExpiredRef.current();
      const result = await response.json();
      if (!response.ok) {
        if (result.error && result.error.code === 'GAME_RESTRICTED' && result.error.restriction) setGameRestriction(result.error.restriction);
        throw new Error(result.error && result.error.message ? result.error.message : 'Purchase failed.');
      }
      const equipment = kind === 'hat' || kind === 'accessory' ? { ...currentData.equipment, [kind]: item.id } : currentData.equipment;
      const nextData = { ...currentData, inventory: result.inventory, equipment };
      if (engine) {
        engine.setCoins(Number(result.balance));
        engine.playSound('buy');
      }
      missionMutationVersionRef.current += 1;
      setMissionState(current => ({ ...current, balance: Number(result.balance), loading: false, error: '' }));
      setProgressError('');
      const equipmentSaved = updatePlayerData(nextData);
      if ((kind === 'hat' || kind === 'accessory') && !(await equipmentSaved)) setProgressError('Item purchased, but equipment could not be saved.');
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

  function changeAudioVolume(channel, volume) {
    if (engineRef.current) engineRef.current.setAudioVolume(channel, volume);
  }

  function toggleWeaponVisibility() {
    setWeaponOverlayVisible(current => {
      const visible = !current;
      if (engineRef.current) engineRef.current.setWeaponOverlayVisible(visible);
      return visible;
    });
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
    finishMissionRun('exit');
    if (!await waitForMissionQueue()) {
      setMissionError('Run progress is still syncing. Stay in the room and retry leaving when the connection is restored.');
      return;
    }
    if (worldChunkServiceRef.current) worldChunkServiceRef.current.leaveRoom();
    if (engineRef.current) engineRef.current.stop();
    if (engineRef.current) engineRef.current.setInputBlocked(hasActiveGameRestriction);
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

  const featurePanels = (
    <PlayerFeaturePanels
      isAdmin={user.role === 'admin'}
      badges={{ chat: chatUnread, transfers: transferUnread }}
      onOpenPanelChange={handleFeaturePanelChange}
      panels={{
        chat: <GameChat
          socket={socketRef.current}
          user={user}
          active={activeFeaturePanel === 'chat'}
          onUnreadChanged={refreshChatUnread}
        />,
        statistics: <PlayerStatisticsPanel user={user} active={activeFeaturePanel === 'statistics'} />,
        leaderboard: <PlayerLeaderboardPanel userId={user.id} active={activeFeaturePanel === 'leaderboard'} />,
        transfers: <DuckcoinTransferPanel
          user={user}
          socket={socketRef.current}
          active={activeFeaturePanel === 'transfers'}
          onUnreadChanged={refreshTransferUnread}
          onBalanceChanged={applyWalletBalance}
        />,
        moderation: <AdminChatModerationPanel active={activeFeaturePanel === 'moderation'} />
      }}
    />
  );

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
        soundVolume={game ? game.soundVolume : 0.4}
        musicVolume={game ? game.musicVolume : 0.4}
        onAudioVolumeChange={changeAudioVolume}
        weaponVisible={weaponOverlayVisible}
        onToggleWeaponVisibility={toggleWeaponVisibility}
      />
      <GameStage>
        <GameCanvas ref={canvasRef} onResize={resizeCanvas} />
        <GameRestrictionNotice
          restriction={gameRestriction}
          onExpire={() => setGameRestriction(current => current && current.status === 'active' ? { ...current, status: 'expired' } : current)}
        />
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
              healingItems={healingItems}
              healingInventory={playerData.healingInventory}
              selectedHealingItemKey={selectedHealingItemKey}
              reserveHp={game ? game.reserveHp : 0}
              onToggleAutoHeal={toggleAutoHeal}
              healingEvent={game ? game.healingEvent : null}
              healingEvents={game ? game.healingEvents : []}
              serverTimeOffsetMs={serverTimeOffsetRef.current}
              saveStatus={saveStatus}
              onSave={saveNow}
              toast={game ? game.toast : ''}
              rewardNotification={rewardNotifications[0]}
              onRewardNotificationDismiss={dismissRewardNotification}
              onRewardNotificationDisplayed={playRewardNotificationSound}
              controls="A/D or ←/→ move · Space jump · E interact · Q lobby · M sound"
            />
            <ArenaScoreboard
              scene={game ? game.scene : 'lobby'}
              scoreboard={game ? game.arenaScoreboard : null}
              expanded={Boolean(game && game.expandedArenaScoreboard)}
              onClose={() => engineRef.current && engineRef.current.setArenaScoreboardExpanded(false)}
            />
                  <ArenaRespawnOverlay arenaState={game && game.scene === 'arena' ? game.arenaState : null} serverTimeOffsetMs={serverTimeOffsetRef.current} />
            <ArenaConnectionOverlay
              connection={game && game.arenaEntry}
              onCancel={() => engineRef.current && engineRef.current.cancelArenaEntry()}
              onRetry={() => engineRef.current && engineRef.current.requestArenaEntry()}
              onDismiss={() => engineRef.current && engineRef.current.dismissArenaEntry()}
            />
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
              healingInventory={playerData.healingInventory}
              equipment={playerData.equipment}
              missions={missionState}
              onBuy={buyItem}
              onEquip={equipItem}
              onRetryMissions={refreshMissions}
              onClose={closeStation}
            />
            {featurePanels}
            <InactivityOverlay
              warning={inactivityWarning}
              socket={socketRef.current}
              onLogout={onLogout}
              expired={sessionExpired}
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
        {!started && hasActiveGameRestriction && featurePanels}
      </GameStage>
    </GameScope>
  );
}