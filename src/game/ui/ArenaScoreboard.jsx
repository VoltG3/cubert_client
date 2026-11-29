import React, { useEffect, useRef } from 'react';
import styled from 'styled-components';

const Compact = styled.div`
  position: absolute;
  top: 52px;
  left: max(250px, calc(50% - 225px));
  z-index: 24;
  width: min(450px, calc(100% - 306px));
  box-sizing: border-box;
  padding: 6px 12px;
  border: 1px solid rgba(115, 245, 255, .5);
  background: rgba(5, 15, 28, .82);
  color: #e8feff;
  font: 700 12px/1.3 monospace;
  text-align: center;
  text-shadow: 0 0 5px #00d9ff66;
  pointer-events: none;
  white-space: normal;
  @media (max-width: 760px) {
    left: 250px;
    right: 56px;
    width: auto;
  }
`;
const Backdrop = styled.div`
  position: fixed;
  inset: 0;
  z-index: 10001;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgba(1, 7, 18, .78);
`;
const Dialog = styled.section`
  box-sizing: border-box;
  width: min(680px, 100%);
  max-height: min(80vh, 680px);
  overflow: auto;
  border: 2px solid #68f4ff;
  background: #101927;
  color: #f3fcff;
  box-shadow: 0 0 28px #00d9ff55;
  padding: 18px;
  font: 14px monospace;
`;
const DialogHeader = styled.header`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 12px;
`;
const CloseButton = styled.button`
  min-width: 80px;
  border: 1px solid #79f5ff;
  padding: 8px 12px;
  background: #143144;
  color: white;
  font: inherit;
  cursor: pointer;
  &:focus-visible { outline: 3px solid #ffe45e; outline-offset: 2px; }
`;
const ScoreTable = styled.table`
  width: 100%;
  border-collapse: collapse;
  th, td { padding: 9px 8px; border-bottom: 1px solid #416071; text-align: right; }
  th:first-child, td:first-child { width: 44%; text-align: left; }
  th { color: #91f7ff; }
  tr[data-current-player='true'] td:first-child { color: #ffe45e; font-weight: 700; }
  @media (max-width: 480px) { th, td { padding: 7px 4px; font-size: 11px; } }
`;
const Empty = styled.p`color: #c1d9e3;`;

function ratioText(value) {
  return Number.isFinite(value) ? value.toFixed(2) : '—';
}

export default function ArenaScoreboard({ scene, scoreboard, expanded, onClose }) {
  const closeRef = useRef(null);
  const previousFocusRef = useRef(null);

  useEffect(() => {
    if (!expanded) return undefined;
    previousFocusRef.current = document.activeElement;
    if (closeRef.current) closeRef.current.focus();
    return () => {
      const previous = previousFocusRef.current;
      if (previous && typeof previous.focus === 'function' && document.contains(previous)) previous.focus();
    };
  }, [expanded]);

  if (scene !== 'arena' || !scoreboard) return null;
  const isSolo = scoreboard.mode === 'solo';
  const rows = Array.isArray(scoreboard.rows) ? scoreboard.rows : [];
  const summary = isSolo
    ? `WAVE ${scoreboard.wave} · BOTS ${scoreboard.botsAlive}/${scoreboard.botsTotal} · FRAGS ${scoreboard.playerFrags} · BOT FRAGS ${scoreboard.botFrags} · K/D ${ratioText(scoreboard.kdRatio)}`
    : rows.map(row => `${row.name}: ${row.frags}`).join(' · ') || 'Waiting for confirmed Arena scores';

  if (!expanded) return <Compact role="status" aria-live="polite" aria-label={`Arena scoreboard. ${summary}. Press Tab to expand.`}>{summary}</Compact>;

  function handleDialogKeyDown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key === 'Tab') {
      event.preventDefault();
      if (closeRef.current) closeRef.current.focus();
    }
  }

  return (
    <Backdrop data-game-ui-control>
      <Dialog role="dialog" aria-modal="true" aria-labelledby="arena-scoreboard-title" onKeyDown={handleDialogKeyDown}>
        <DialogHeader>
          <h2 id="arena-scoreboard-title">Arena scoreboard</h2>
          <CloseButton ref={closeRef} type="button" data-game-ui-control onClick={onClose}>Close</CloseButton>
        </DialogHeader>
        {isSolo ? (
          <ScoreTable>
            <thead><tr><th>Session</th><th>Score</th></tr></thead>
            <tbody>
              <tr><td>Wave</td><td>{scoreboard.wave}</td></tr>
              <tr><td>Bots alive</td><td>{scoreboard.botsAlive}/{scoreboard.botsTotal}</td></tr>
              <tr><td>Player frags</td><td>{scoreboard.playerFrags}</td></tr>
              <tr><td>Bot frags</td><td>{scoreboard.botFrags}</td></tr>
              <tr><td>K/D ratio</td><td>{ratioText(scoreboard.kdRatio)}</td></tr>
            </tbody>
          </ScoreTable>
        ) : rows.length ? (
          <ScoreTable aria-label="Server-confirmed Arena session standings">
            <thead><tr><th>Player</th><th>Frags</th><th>Deaths</th><th>K/D</th></tr></thead>
            <tbody>{rows.map((row, index) => (
              <tr key={row.id} data-current-player={row.isLocal ? 'true' : 'false'}>
                <td><span aria-hidden="true" style={{ display: 'inline-block', width: 8, height: 8, marginRight: 7, borderRadius: '50%', backgroundColor: row.color || '#00ffff' }} />{index + 1}. {row.name}{row.isLocal ? ' (you)' : ''}</td>
                <td>{row.frags}</td>
                <td>{row.deaths}</td>
                <td>{ratioText(row.kdRatio)}</td>
              </tr>
            ))}</tbody>
          </ScoreTable>
        ) : <Empty>Waiting for server-confirmed Arena scores.</Empty>}
      </Dialog>
    </Backdrop>
  );
}