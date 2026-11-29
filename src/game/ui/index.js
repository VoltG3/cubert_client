// Render components inside GameScope. All data and actions are owned by the parent.
// TitleScreen: name, roomId, status, disabled; onNameChange(value),
// onRoomIdChange(value), onSinglePlayer(name), onCreateRoom(name),
// onJoinRoom(roomId, name), onJoinLobby(index).
// multiplayerAvailable enables the room controls (defaults to true).
// GameCanvas: ref to canvas, onResize({ width, height, canvas }), canvas props.
// HUD: coins, health, maxHealth, progress, room, toast, showHints, onSave().
// Hotbar: items [{ id, name, icon }], activeId, onSelect(id).
// GameChat: messages [{ id, text, color }], open, value, onChange(value),
// onSend(text), onOpenChange(open). Parent controls visibility and message lifetime.
// GameModal: open, title, children, onClose(); ModalGrid/ModalCard style its content.
export { default as GameScope } from './GameScope';
export { default as TitleScreen } from './TitleScreen';
export { default as GameCanvas } from './GameCanvas';
export { default as HUD } from './HUD';
export { default as MissionTracker } from './MissionTracker';
export { default as Hotbar } from './Hotbar';
export { default as GameChat } from './GameChat';
export { default as PlayerFeaturePanels } from './PlayerFeaturePanels';
export { default as PlayerStatisticsPanel } from './PlayerStatisticsPanel';
export { default as AdminChatModerationPanel } from './AdminChatModerationPanel';
export { default as GameRestrictionNotice } from './GameRestrictionNotice';
export { default as PlayerLeaderboardPanel } from './PlayerLeaderboardPanel';
export { default as InactivityOverlay } from './InactivityOverlay';
export { default as DuckcoinTransferPanel } from './DuckcoinTransferPanel';
export { default as GameModal, ModalGrid, ModalCard } from './GameModal';