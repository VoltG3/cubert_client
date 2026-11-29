import React, { useEffect, useState } from 'react';
import styled from 'styled-components';

const Overlay = styled.aside`
  position: absolute;
  top: 50%;
  left: 50%;
  z-index: ${({ theme }) => theme.layers.modal};
  transform: translate(-50%, -50%);
  width: min(390px, calc(100% - 32px));
  padding: 18px;
  border: 1px solid #ffc13d;
  border-radius: 8px;
  color: #fff;
  background: rgba(8, 12, 24, .97);
  box-shadow: 0 0 28px #ffb52e44;
  text-align: center;
  font: 14px ${({ theme }) => theme.font};
`;
const Heading = styled.strong`
  display: block;
  margin-bottom: 8px;
  color: #ffd35a;
  letter-spacing: .06em;
`;
const Clock = styled.div`
  margin: 12px 0;
  font-size: 24px;
  font-variant-numeric: tabular-nums;
`;
const Actions = styled.div`display: flex; justify-content: center; gap: 8px;`;
const Action = styled.button`
  padding: 8px 12px;
  border: 1px solid #00ffff88;
  border-radius: 4px;
  color: #fff;
  background: #10232a;
  font: inherit;
  cursor: pointer;
  &:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
  &:disabled { opacity: .5; cursor: wait; }
`;
const ErrorText = styled.p`margin: 8px 0 0; color: #ffaaaa;`;

function formatRemaining(seconds) {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

export default function InactivityOverlay({ warning, socket, onLogout, expired = false }) {
  const [now, setNow] = useState(Date.now());
  const [clockOffset, setClockOffset] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const remaining = warning ? Math.max(0, Math.ceil((Number(warning.deadline) - (now + clockOffset)) / 1000)) : 0;

  useEffect(() => {
    if (!warning) return undefined;
    setClockOffset(Number(warning.serverTime) - Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [warning]);

  async function continuePlaying() {
    if (!socket || !socket.connected) {
      setError('Reconnecting. Activity cannot be confirmed yet.');
      return;
    }
    setBusy(true);
    setError('');
    socket.emit('session:continue', {}, response => {
      setBusy(false);
      if (!response || response.error) setError(response && response.error ? response.error.message : 'Activity could not be confirmed.');
    });
  }

  if (!warning && !expired) return null;
  return (
    <Overlay role="alertdialog" aria-labelledby="inactivity-heading" aria-describedby="inactivity-description" aria-live="assertive">
      <Heading id="inactivity-heading">{expired ? 'SESSION ENDED' : 'ARE YOU STILL PLAYING?'}</Heading>
      <div id="inactivity-description">{expired ? 'Your account was signed out after inactivity.' : 'Your session will be signed out after a period without accepted game activity.'}</div>
      {!expired && <Clock aria-label={`${remaining} seconds until sign out`}>{formatRemaining(remaining)}</Clock>}
      <Actions>
        {!expired && <Action type="button" onClick={continuePlaying} disabled={busy || remaining === 0}>Continue Playing</Action>}
        <Action type="button" onClick={onLogout} disabled={busy}>{expired ? 'Sign in again' : 'Sign out now'}</Action>
      </Actions>
      {error && <ErrorText role="alert">{error}</ErrorText>}
    </Overlay>
  );
}