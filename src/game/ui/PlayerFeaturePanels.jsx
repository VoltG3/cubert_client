import React, { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import { apiFetch as fetch } from '../../api/client';

const ControlStack = styled.nav`
  position: absolute;
  top: 42px;
  right: 12px;
  z-index: ${({ theme }) => theme.layers.chat};
  display: flex;
  flex-direction: column;
  gap: 6px;
`;
const Backdrop = styled.div`
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgba(0, 0, 0, .72);
`;
const Toggle = styled.button`
  position: relative;
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  padding: 5px;
  border: 1px solid #00ffff;
  border-radius: 4px;
  color: #eaffff;
  background: rgba(5, 14, 25, .92);
  box-shadow: 0 0 8px #00ffff33;
  font: 18px ${({ theme }) => theme.font};
  cursor: pointer;
  &:hover, &[aria-expanded='true'] { background: #12303a; }
  &:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
`;
const Badge = styled.span`
  position: absolute;
  top: -5px;
  right: -5px;
  min-width: 16px;
  height: 16px;
  padding: 0 3px;
  border: 1px solid #07121c;
  border-radius: 9px;
  color: #07121c;
  background: #ffcf38;
  font: bold 10px/14px ${({ theme }) => theme.font};
`;
const AlertTriangle = styled.span`
  color: #ffcf38;
  font: bold 23px/1 sans-serif;
  text-shadow: 0 0 8px #ffcf38;
  animation: report-alert 700ms steps(2, end) infinite;
  @keyframes report-alert { to { opacity: .25; } }
  @media (prefers-reduced-motion: reduce) { animation: none; }
`;
const Panel = styled.section`
  position: ${({ $centered }) => $centered ? 'fixed' : 'absolute'};
  top: ${({ $centered }) => $centered ? '50%' : '42px'};
  left: ${({ $centered }) => $centered ? '50%' : 'auto'};
  right: ${({ $centered }) => $centered ? 'auto' : '56px'};
  bottom: ${({ $centered }) => $centered ? 'auto' : '72px'};
  z-index: ${({ $centered, theme }) => $centered ? 10000 : theme.layers.chat};
  transform: ${({ $centered }) => $centered ? 'translate(-50%, -50%)' : 'none'};
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  width: ${({ $centered }) => $centered ? 'min(900px, calc(100vw - 32px))' : 'min(390px, calc(100% - 72px))'};
  max-height: ${({ $centered }) => $centered ? 'min(84vh, 900px)' : 'calc(100% - 124px)'};
  overflow: hidden;
  border: 1px solid #00ffff99;
  border-radius: 6px;
  color: #f2ffff;
  background: rgba(5, 12, 24, .96);
  box-shadow: 0 0 18px #00ffff33;
  font: 13px ${({ theme }) => theme.font};
  animation: ${({ $centered }) => $centered ? 'modal-in 140ms ease-out' : 'slide-in 140ms ease-out'};
  @keyframes slide-in { from { opacity: 0; transform: translateX(10px); } to { opacity: 1; transform: translateX(0); } }
  @keyframes modal-in { from { opacity: 0; transform: translate(-50%, -48%); } to { opacity: 1; transform: translate(-50%, -50%); } }
  @media (max-width: 600px) {
    top: 42px;
    right: 56px;
    width: calc(100% - 72px);
    ${({ $centered }) => $centered && `
      top: 50%;
      left: 50%;
      right: auto;
      width: calc(100vw - 32px);
      transform: translate(-50%, -50%);
    `}
  }
  @media (prefers-reduced-motion: reduce) { animation: none; }
`;
const PanelHeader = styled.header`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex: 0 0 auto;
  padding: 9px 10px;
  border-bottom: 1px solid #00ffff55;
  color: #00ffff;
  letter-spacing: .06em;
`;
const CloseButton = styled.button`
  padding: 2px 6px;
  border: 1px solid #00ffff88;
  border-radius: 3px;
  color: #fff;
  background: #10232a;
  font: inherit;
  cursor: pointer;
  &:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
`;
const PanelBody = styled.div`
  min-height: 72px;
  overflow: auto;
  overscroll-behavior: contain;
  padding: 10px;
  line-height: 1.5;
`;

const PANELS = [
  { id: 'chat', title: 'PLAYER CHAT', label: 'Chat', icon: <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22"><path d="M4 5h16v12H9l-5 4V5Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/><path d="M8 9h8M8 13h5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg> },
  { id: 'statistics', title: 'PLAYER STATISTICS', label: 'Statistics', icon: <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22"><path d="M4 20V4m0 16h17M8 16v-5m5 5V7m5 9V3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg> },
  { id: 'leaderboard', title: 'PLAYER STATISTICS RANKING', label: 'Statistics ranking', icon: <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22"><path d="M4 20V4m0 16h17M8 16v-4m5 4V8m5 8V3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/><path d="m7 8 3-3 3 2 5-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg> },
  { id: 'transfers', title: 'DUCKCOIN TRANSFER', label: 'Duckcoin Transfer', icon: <span aria-hidden="true">🦆</span> }
];

const MODERATION_PANEL = { id: 'moderation', title: 'CHAT MODERATION', label: 'Chat moderation', icon: <span aria-hidden="true">⚖</span> };

export default function PlayerFeaturePanels({ panels = {}, badges = {}, isAdmin = false, onOpenPanelChange }) {
  const [openPanel, setOpenPanel] = useState(null);
  const [pendingReports, setPendingReports] = useState(0);
  const toggleRefs = useRef({});
  const closeRef = useRef(null);
  const dialogRef = useRef(null);
  const visiblePanels = isAdmin ? [...PANELS, MODERATION_PANEL] : PANELS;
  const activePanel = visiblePanels.find(panel => panel.id === openPanel);

  useEffect(() => {
    if (!isAdmin) {
      setPendingReports(0);
      return undefined;
    }
    let active = true;
    async function refreshReports() {
      try {
        const response = await fetch('/api/admin/chat/reports', { cache: 'no-store' });
        if (!response.ok) return;
        const result = await response.json();
        if (active && Array.isArray(result.data)) setPendingReports(result.data.length);
      } catch {
        // Keep the last known report count until the queue is reachable again.
      }
    }
    refreshReports();
    const timer = window.setInterval(refreshReports, 10000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [isAdmin]);

  function closePanel() {
    const closedPanel = openPanel;
    if (!closedPanel) return;
    const toggle = toggleRefs.current[closedPanel];
    if (toggle) toggle.focus();
    setOpenPanel(null);
  }

  useEffect(() => {
    if (openPanel && closeRef.current) closeRef.current.focus();
    if (onOpenPanelChange) onOpenPanelChange(openPanel);
  }, [openPanel]);

  useEffect(() => {
    if (!openPanel) return undefined;
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closePanel();
        return;
      }
      if (event.key !== 'Tab' || !['leaderboard', 'moderation'].includes(openPanel) || !dialogRef.current) return;
      const focusable = dialogRef.current.querySelectorAll('button:not(:disabled), select:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex="-1"])');
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [openPanel]);

  return (
    <div data-game-ui-control="true">
      <ControlStack aria-label="Player features">
        {visiblePanels.map(panel => (
          <Toggle
            key={panel.id}
            ref={element => { toggleRefs.current[panel.id] = element; }}
            type="button"
            aria-label={panel.id === 'moderation' && pendingReports > 0 ? `${panel.label}, ${pendingReports} pending reports` : Number(badges[panel.id]) > 0 ? `${panel.label}, ${badges[panel.id]} unread` : panel.label}
            aria-expanded={openPanel === panel.id}
            aria-controls={`player-feature-${panel.id}`}
            onClick={() => setOpenPanel(current => current === panel.id ? null : panel.id)}
          >
            {panel.id === 'moderation' && pendingReports > 0 ? <AlertTriangle>⚠</AlertTriangle> : panel.icon}
            {panel.id === 'moderation' && pendingReports > 0
              ? <Badge aria-label={`${pendingReports} pending reports`}>{pendingReports > 99 ? '99+' : pendingReports}</Badge>
              : Number(badges[panel.id]) > 0 && <Badge aria-label={`${badges[panel.id]} unread`}>{Number(badges[panel.id]) > 99 ? '99+' : badges[panel.id]}</Badge>}
          </Toggle>
        ))}
      </ControlStack>
      {activePanel && (['leaderboard', 'moderation'].includes(activePanel.id) ? (
        <Backdrop role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) closePanel(); }}>
          <Panel ref={dialogRef} $centered id={`player-feature-${activePanel.id}`} role="dialog" aria-modal="true" aria-labelledby={`player-feature-title-${activePanel.id}`}>
            <PanelHeader>
              <strong id={`player-feature-title-${activePanel.id}`}>{activePanel.title}</strong>
              <CloseButton ref={closeRef} type="button" onClick={closePanel}>Close</CloseButton>
            </PanelHeader>
            <PanelBody>{panels[activePanel.id] || <p>{activePanel.title} is loading.</p>}</PanelBody>
          </Panel>
        </Backdrop>
      ) : (
        <Panel ref={dialogRef} id={`player-feature-${activePanel.id}`} role="dialog" aria-labelledby={`player-feature-title-${activePanel.id}`}>
          <PanelHeader>
            <strong id={`player-feature-title-${activePanel.id}`}>{activePanel.title}</strong>
            <CloseButton ref={closeRef} type="button" onClick={closePanel}>Close</CloseButton>
          </PanelHeader>
          <PanelBody>{panels[activePanel.id] || <p>{activePanel.title} is loading.</p>}</PanelBody>
        </Panel>
      ))}
    </div>
  );
}