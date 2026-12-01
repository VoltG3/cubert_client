import React, { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import { apiFetch as fetch } from '../../api/client';
import PlayerPicker from './PlayerPicker';

const Panel = styled.section`
  display: flex;
  flex-direction: column;
  gap: 8px;
  color: #f2ffff;
`;
const Balance = styled.div`
  padding: 8px;
  border: 1px solid #ffc13d66;
  color: #ffd35a;
  background: #0004;
  font-variant-numeric: tabular-nums;
`;
const Form = styled.form`display: flex; flex-direction: column; gap: 7px;`;
const Input = styled.input`
  min-width: 0;
  padding: 7px;
  border: 1px solid #00ffff88;
  border-radius: 3px;
  color: #fff;
  background: #08111d;
  font: inherit;
  &:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
`;
const Button = styled.button`
  padding: 6px 9px;
  border: 1px solid #00ffff88;
  border-radius: 3px;
  color: #fff;
  background: #10232a;
  font: inherit;
  cursor: pointer;
  &:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
  &:disabled { opacity: .5; cursor: wait; }
`;
const TransferList = styled.div`display: flex; flex-direction: column; gap: 7px;`;
const TransferCard = styled.article`
  padding: 8px;
  border: 1px solid #ffffff2b;
  background: #0005;
  overflow-wrap: anywhere;
`;
const TransferTitle = styled.strong`display: block; color: #00ffff; margin-bottom: 4px;`;
const TransferMessage = styled.p`margin: 4px 0; white-space: pre-wrap;`;
const Status = styled.p`
  margin: 0;
  color: ${({ $error }) => $error ? '#ffaaaa' : '#bdc9d2'};
  font-size: 11px;
`;
const Row = styled.div`display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px;`;

function requestId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, character => {
    const random = Math.random() * 16 | 0;
    return (character === 'x' ? random : (random & 0x3 | 0x8)).toString(16);
  });
}

async function requestJson(url, options) {
  const response = await fetch(url, { cache: 'no-store', ...options });
  let result = {};
  try { result = await response.json(); } catch { /* Response may be empty. */ }
  if (!response.ok) throw new Error(result.error && result.error.message ? result.error.message : 'Duckcoin request failed.');
  return result;
}

export default function DuckcoinTransferPanel({ user, active = true, socket, onUnreadChanged, onBalanceChanged }) {
  const [players, setPlayers] = useState([]);
  const [transfers, setTransfers] = useState([]);
  const [balance, setBalance] = useState(0);
  const [directorySessionId, setDirectorySessionId] = useState(null);
  const [recipientId, setRecipientId] = useState('');
  const [amount, setAmount] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [retry, setRetry] = useState(0);
  const pendingRequestRef = useRef(null);
  const refreshRequestRef = useRef(0);
  const storageKey = `cubert-transfer-request-${user.id}`;
  const sessionMatches = directorySessionId === String(user.id);

  async function refresh() {
    const requestId = ++refreshRequestRef.current;
    setLoading(true);
    setError('');
    setDirectorySessionId(null);
    setPlayers([]);
    setTransfers([]);
    setBalance(0);
    try {
      const [transferResult, playerResult, progress] = await Promise.all([
        requestJson('/api/transfers'),
        requestJson('/api/chat/players'),
        requestJson('/api/game/progress')
      ]);
      if (requestId !== refreshRequestRef.current) return;
      if (String(playerResult.currentUserId) !== String(user.id)) {
        setDirectorySessionId(null);
        setError('Your signed-in account has changed. Refresh the page before using transfers.');
        return;
      }
      setDirectorySessionId(String(user.id));
      setTransfers(Array.isArray(transferResult.data) ? transferResult.data : []);
      setPlayers(Array.isArray(playerResult.data) ? playerResult.data.filter(player => player && String(player.userId) !== String(user.id)) : []);
      const nextBalance = Number(progress.coins);
      if (Number.isSafeInteger(nextBalance) && nextBalance >= 0) {
        setBalance(nextBalance);
        if (onBalanceChanged) onBalanceChanged(nextBalance);
      }
      const incomingPending = (transferResult.data || []).some(transfer => String(transfer.recipientId) === String(user.id) && transfer.status === 'pending');
      if (incomingPending) {
        await requestJson('/api/transfers/read', { method: 'POST' });
        if (onUnreadChanged) onUnreadChanged();
      }
    } catch (requestError) {
      if (requestId === refreshRequestRef.current) setError(requestError.message || 'Duckcoin transfer history is unavailable.');
    } finally {
      if (requestId === refreshRequestRef.current) setLoading(false);
    }
  }

  useEffect(() => {
    if (!active) return undefined;
    refresh();
    return () => { refreshRequestRef.current += 1; };
  }, [active, retry]);

  useEffect(() => {
    if (!socket) return undefined;
    function onTransferEvent() { setRetry(value => value + 1); }
    socket.on('duckcoin:transfer', onTransferEvent);
    socket.on('duckcoin:offer', onTransferEvent);
    return () => {
      socket.off('duckcoin:transfer', onTransferEvent);
      socket.off('duckcoin:offer', onTransferEvent);
    };
  }, [socket]);

  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(storageKey);
      pendingRequestRef.current = saved ? JSON.parse(saved) : null;
    } catch {
      pendingRequestRef.current = null;
    }
  }, [storageKey]);

  async function sendTransfer(event) {
    event.preventDefault();
    if (!sessionMatches) {
      setError('Your signed-in account has changed. Refresh the page before using transfers.');
      return;
    }
    const numericAmount = Number(amount);
    if (!recipientId || !Number.isSafeInteger(numericAmount) || numericAmount < 1 || numericAmount > 1000000000) {
      setError('Choose a player and enter a positive whole-number amount.');
      return;
    }
    const currentMessage = message.trim();
    const pending = pendingRequestRef.current;
    const idempotencyKey = pending && pending.recipientId === recipientId && pending.amount === numericAmount && pending.message === currentMessage
      ? pending.idempotencyKey
      : requestId();
    pendingRequestRef.current = { recipientId, amount: numericAmount, message: currentMessage, idempotencyKey };
    try { window.sessionStorage.setItem(storageKey, JSON.stringify(pendingRequestRef.current)); } catch { /* Server idempotency remains active for this request. */ }
    setSending(true);
    setError('');
    setStatus('Creating pending offer…');
    try {
      const result = await requestJson('/api/transfers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recipientId, amount: numericAmount, message: currentMessage, idempotencyKey })
      });
      pendingRequestRef.current = null;
      try { window.sessionStorage.removeItem(storageKey); } catch { /* Transfer is persisted by the server. */ }
      if (Number.isSafeInteger(Number(result.senderBalance))) {
        setBalance(Number(result.senderBalance));
        if (onBalanceChanged) onBalanceChanged(Number(result.senderBalance));
      }
      setAmount('');
      setMessage('');
      setStatus(result.duplicate ? 'This pending transfer already exists.' : 'Offer sent. Duckcoins are reserved until it is accepted or declined.');
      setRetry(value => value + 1);
    } catch (requestError) {
      setError(requestError.message || 'Offer could not be sent. Your request is saved for retry.');
      setStatus('');
    } finally {
      setSending(false);
    }
  }

  async function respond(transfer, action) {
    if (!sessionMatches) return;
    setSending(true);
    setError('');
    setStatus('Saving transfer response…');
    try {
      const result = await requestJson(`/api/transfers/${encodeURIComponent(transfer.id)}/${action}`, { method: 'POST' });
      const nextBalance = result.balances && result.balances.find(item => String(item.userId) === String(user.id));
      if (nextBalance && Number.isSafeInteger(Number(nextBalance.balance))) {
        setBalance(Number(nextBalance.balance));
        if (onBalanceChanged) onBalanceChanged(Number(nextBalance.balance));
      }
      setStatus(result.duplicate ? `Transfer was already ${result.transfer.status}.` : `Transfer ${result.transfer.status}.`);
      setRetry(value => value + 1);
    } catch (requestError) {
      setError(requestError.message || 'Transfer response could not be saved.');
      setStatus('');
    } finally {
      setSending(false);
    }
  }

  const visibleTransfers = sessionMatches ? transfers : [];
  const pendingIncoming = visibleTransfers.filter(transfer => String(transfer.recipientId) === String(user.id) && transfer.status === 'pending');
  return (
    <Panel aria-label="Duckcoin transfers">
      <Balance>Available balance: {balance.toLocaleString()} Duckcoins</Balance>
      <Form onSubmit={sendTransfer}>
        <PlayerPicker
          label="Transfer recipient"
          players={sessionMatches ? players.filter(player => String(player.userId) !== String(user.id)) : []}
          selectedId={recipientId}
          onChange={setRecipientId}
          socket={socket}
          active={active}
          disabled={!sessionMatches || loading}
          onReconnect={() => setRetry(value => value + 1)}
        />
        <Input aria-label="Duckcoin amount" type="number" min="1" max="1000000000" step="1" value={amount} onChange={event => setAmount(event.target.value)} required placeholder="Whole Duckcoin amount" />
        <Input aria-label="Transfer message" type="text" maxLength={160} value={message} onChange={event => setMessage(event.target.value)} placeholder="Optional note" />
        <Button type="submit" disabled={sending || loading || !sessionMatches || !recipientId || !amount}>Send offer</Button>
      </Form>
      <Row>
        <Button type="button" onClick={() => setRetry(value => value + 1)} disabled={loading || sending}>Refresh transfers</Button>
        {loading && <Status role="status">Loading…</Status>}
      </Row>
      {status && <Status role="status">{status}</Status>}
      {error && <Status role="alert" $error>{error}</Status>}
      <TransferList aria-label="Transfer history">
        {visibleTransfers.map(transfer => {
          const incoming = String(transfer.recipientId) === String(user.id);
          const pending = transfer.status === 'pending';
          return (
            <TransferCard key={transfer.id}>
              <TransferTitle>{incoming ? `From ${transfer.senderName}` : `To ${transfer.recipientName}`} · {Number(transfer.amount).toLocaleString()} Duckcoins</TransferTitle>
              <div>Status: {transfer.status}{pending && transfer.expiresAt ? ` · expires ${new Date(transfer.expiresAt).toLocaleString()}` : ''}</div>
              {transfer.message && <TransferMessage>{transfer.message}</TransferMessage>}
              {pending && incoming && <Row>
                <Button type="button" onClick={() => respond(transfer, 'accept')} disabled={sending}>Accept</Button>
                <Button type="button" onClick={() => respond(transfer, 'decline')} disabled={sending}>Decline</Button>
              </Row>}
            </TransferCard>
          );
        })}
        {!loading && !transfers.length && <Status role="status">No transfer offers yet.</Status>}
        {pendingIncoming.length > 0 && <Status role="status">{pendingIncoming.length} pending incoming offer{pendingIncoming.length === 1 ? '' : 's'}.</Status>}
      </TransferList>
    </Panel>
  );
}