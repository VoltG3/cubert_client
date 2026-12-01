import React, { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import { apiFetch as fetch } from '../../api/client';
import PlayerPicker from './PlayerPicker';

const ChatPanel = styled.section`
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 0;
  height: 100%;
  color: #f2ffff;
`;
const Tabs = styled.div`display: flex; gap: 6px;`;
const Tab = styled.button`
  flex: 1;
  padding: 6px;
  border: 1px solid #00ffff88;
  border-radius: 3px;
  color: #fff;
  background: ${({ $active }) => $active ? '#16434a' : '#101a28'};
  font: inherit;
  cursor: pointer;
  &:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
`;
const MessageList = styled.div`
  display: flex;
  flex: 1 1 180px;
  flex-direction: column;
  gap: 7px;
  min-height: 100px;
  max-height: 360px;
  overflow: auto;
  padding: 7px;
  border: 1px solid #ffffff2b;
  background: #0005;
  overscroll-behavior: contain;
`;
const Message = styled.article`
  padding: 5px 6px;
  border-left: 2px solid ${({ $color }) => $color || '#00ffff'};
  background: #ffffff0a;
  overflow-wrap: anywhere;
`;
const MessageHeader = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px;
  margin-bottom: 3px;
  strong { color: ${({ $color }) => $color || '#00ffff'}; }
  time { color: #bdc9d2; font-size: 10px; }
`;
const MessageBody = styled.div`white-space: pre-wrap; overflow-wrap: anywhere;`;
const Actions = styled.div`display: flex; flex-wrap: wrap; gap: 5px;`;
const SmallButton = styled.button`
  padding: 3px 6px;
  border: 1px solid #00ffff66;
  border-radius: 3px;
  color: #eaffff;
  background: #101a28;
  font: 10px ${({ theme }) => theme.font};
  cursor: pointer;
  &:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
  &:disabled { opacity: .5; cursor: wait; }
`;
const Composer = styled.form`display: flex; gap: 6px;`;
const Input = styled.input`
  flex: 1;
  min-width: 0;
  padding: 7px;
  border: 1px solid #00ffff88;
  border-radius: 3px;
  color: #fff;
  background: #08111d;
  font: inherit;
  &:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
`;
const Status = styled.p`
  margin: 0;
  color: ${({ $error }) => $error ? '#ffaaaa' : '#bdc9d2'};
  font-size: 11px;
`;
const ReportForm = styled.form`display: flex; gap: 4px; margin-top: 5px;`;

function clientMessageId() {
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
  if (!response.ok) throw new Error(result.error && result.error.message ? result.error.message : 'Chat request failed.');
  return result;
}

function asIdSet(items) {
  return new Set((Array.isArray(items) ? items : []).map(item => String(item.userId)));
}

export default function PersistentGameChat({ socket, user, active = true, onUnreadChanged }) {
  const [channel, setChannel] = useState('global');
  const [recipientId, setRecipientId] = useState('');
  const [players, setPlayers] = useState([]);
  const [directorySessionId, setDirectorySessionId] = useState(null);
  const [messages, setMessages] = useState([]);
  const draftStorageKey = `cubert-chat-draft-${user.id}`;
  const pendingStorageKey = `${draftStorageKey}-pending`;
  const [draft, setDraft] = useState(() => {
    try { return window.sessionStorage.getItem(draftStorageKey) || ''; } catch { return ''; }
  });
  const [blocks, setBlocks] = useState(new Set());
  const [mutes, setMutes] = useState(new Set());
  const [hasMore, setHasMore] = useState(false);
  const [cursor, setCursor] = useState(null);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [reportId, setReportId] = useState(null);
  const [reportReason, setReportReason] = useState('');
  const [retry, setRetry] = useState(0);
  const listRef = useRef(null);
  const autoScrollRef = useRef(false);
  const requestIdRef = useRef(0);
  const pendingMessageRef = useRef(null);
  const userId = String(user.id);
  const sessionMatches = directorySessionId === userId;
  const peer = players.find(player => String(player.userId) === recipientId);

  useEffect(() => {
    try {
      if (draft) window.sessionStorage.setItem(draftStorageKey, draft);
      else window.sessionStorage.removeItem(draftStorageKey);
    } catch {
      setError('Browser storage is unavailable; this draft will only last until the chat closes.');
    }
  }, [draft, draftStorageKey]);

  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(pendingStorageKey);
      pendingMessageRef.current = saved ? JSON.parse(saved) : null;
    } catch {
      pendingMessageRef.current = null;
    }
  }, [pendingStorageKey]);

  function notifyUnreadChanged() {
    if (onUnreadChanged) onUnreadChanged();
  }

  async function markRead(messageId, currentChannel = channel, currentRecipientId = recipientId) {
    if (!active || !sessionMatches || !messageId) return;
    try {
      await requestJson('/api/chat/read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel: currentChannel, recipientId: currentChannel === 'private' ? currentRecipientId : undefined, messageId })
      });
      notifyUnreadChanged();
    } catch (requestError) {
      setError(requestError.message || 'Could not save chat read state.');
    }
  }

  useEffect(() => {
    if (!active) return undefined;
    let current = true;
    setDirectorySessionId(null);
    setPlayers([]);
    setMessages([]);
    setBlocks(new Set());
    setMutes(new Set());
    Promise.all([
      requestJson('/api/chat/players'),
      requestJson('/api/chat/blocks'),
      requestJson('/api/chat/mutes')
    ]).then(([playerResult, blockResult, muteResult]) => {
      if (!current) return;
      if (String(playerResult.currentUserId) !== userId) {
        setDirectorySessionId(null);
        setError('Your signed-in account has changed. Refresh the page before using chat.');
        return;
      }
      setDirectorySessionId(userId);
      setError('');
      setPlayers(Array.isArray(playerResult.data) ? playerResult.data.filter(player => player && String(player.userId) !== String(user.id)) : []);
      setBlocks(asIdSet(blockResult.data));
      setMutes(asIdSet(muteResult.data));
    }).catch(requestError => {
      if (current) setError(requestError.message || 'Could not load players.');
    });
    return () => { current = false; };
  }, [active, retry, user.id]);


  useEffect(() => {
    if (!active || !sessionMatches || (channel === 'private' && !recipientId)) {
      setMessages([]);
      setHasMore(false);
      setCursor(null);
      setLoading(false);
      return undefined;
    }
    let current = true;
    const requestId = ++requestIdRef.current;
    const query = new URLSearchParams({ channel, limit: '50' });
    if (channel === 'private') query.set('recipientId', recipientId);
    setLoading(true);
    setMessages([]);
    setError('');
    setStatus('');
    requestJson(`/api/chat/messages?${query.toString()}`).then(result => {
      if (!current || requestIdRef.current !== requestId) return;
      const loaded = Array.isArray(result.messages) ? result.messages : [];
      setMessages(currentMessages => {
        const loadedIds = new Set(loaded.map(message => String(message.id)));
        return [...loaded, ...currentMessages.filter(message => !loadedIds.has(String(message.id)))];
      });
      setHasMore(Boolean(result.hasMore));
      setCursor(result.nextCursor || null);
      autoScrollRef.current = true;
      setLoading(false);
    }).catch(requestError => {
      if (current && requestIdRef.current === requestId) {
        setError(requestError.message || 'Could not load chat messages.');
        setLoading(false);
      }
    });
    return () => { current = false; };
  }, [active, channel, recipientId, retry, sessionMatches]);

  useEffect(() => {
    if (!active || !sessionMatches || !autoScrollRef.current || !listRef.current) return;
    listRef.current.scrollTop = listRef.current.scrollHeight;
    autoScrollRef.current = false;
    const latest = messages[messages.length - 1];
    if (latest) markRead(latest.id, channel, recipientId);
  }, [active, messages, channel, recipientId, sessionMatches]);

  useEffect(() => {
    if (!socket || !active || !sessionMatches) return undefined;
    function onMessage(message) {
      if (!message || !['global', 'private'].includes(message.channel)) return;
      const relevant = message.channel === 'global'
        ? channel === 'global'
        : String(message.senderId) === userId || String(message.recipientId) === userId;
      if (!relevant) return;
      const matchesConversation = message.channel === 'global' || (channel === 'private' && (
        String(message.senderId) === recipientId || String(message.recipientId) === recipientId
      ));
      if (!matchesConversation) return;
      const list = listRef.current;
      const wasAtBottom = !list || list.scrollHeight - list.scrollTop - list.clientHeight < 48;
      if (wasAtBottom) autoScrollRef.current = true;
      setMessages(current => current.some(item => String(item.id) === String(message.id) || String(item.clientMessageId) === String(message.clientMessageId))
        ? current
        : [...current, message]);
    }
    socket.on('chat:message', onMessage);
    return () => socket.off('chat:message', onMessage);
  }, [socket, active, channel, recipientId, userId, sessionMatches]);

  async function loadOlder() {
    if (!sessionMatches || !cursor || loading || !hasMore) return;
    setLoading(true);
    setError('');
    const query = new URLSearchParams({ channel, limit: '50', beforeId: cursor });
    if (channel === 'private') query.set('recipientId', recipientId);
    try {
      const result = await requestJson(`/api/chat/messages?${query.toString()}`);
      const older = Array.isArray(result.messages) ? result.messages : [];
      setMessages(current => [...older, ...current]);
      setHasMore(Boolean(result.hasMore));
      setCursor(result.nextCursor || null);
    } catch (requestError) {
      setError(requestError.message || 'Could not load older messages.');
    } finally {
      setLoading(false);
    }
  }

  function handleSend(event) {
    event.preventDefault();
    if (!sessionMatches) {
      setError('Your signed-in account has changed. Refresh the page before using chat.');
      return;
    }
    const body = draft.trim();
    if (!body || sending) return;
    if (!socket || !socket.connected) {
      setError('Chat is reconnecting. Your draft has been kept.');
      return;
    }
    if (channel === 'private' && !recipientId) {
      setError('Choose a player before sending a private message.');
      return;
    }
    const pending = pendingMessageRef.current;
    const payload = {
      clientMessageId: pending && pending.channel === channel && pending.recipientId === recipientId && pending.body === body
        ? pending.clientMessageId
        : clientMessageId(),
      channel,
      body
    };
    if (channel === 'private') payload.recipientId = recipientId;
    pendingMessageRef.current = { clientMessageId: payload.clientMessageId, channel, recipientId, body };
    try { window.sessionStorage.setItem(pendingStorageKey, JSON.stringify(pendingMessageRef.current)); } catch { /* The draft remains in component state. */ }
    setSending(true);
    setError('');
    setStatus('Sending…');
    const timer = window.setTimeout(() => {
      setSending(false);
      setStatus('');
      setError('Message is still pending. Your draft has been kept.');
    }, 5000);
    socket.emit('chat:send', payload, response => {
      window.clearTimeout(timer);
      setSending(false);
      setStatus('');
      if (!response || response.error) {
        setError(response && response.error ? response.error.message : 'Message could not be sent. Your draft has been kept.');
        return;
      }
      pendingMessageRef.current = null;
      try { window.sessionStorage.removeItem(pendingStorageKey); } catch { /* The acknowledged message is already durable on the server. */ }
      setDraft('');
      setError('');
      autoScrollRef.current = true;
      setMessages(current => current.some(item => String(item.id) === String(response.message.id)) ? current : [...current, response.message]);
    });
  }

  async function toggleRelation(targetId, relation, enabled) {
    if (!sessionMatches) return;
    try {
      await requestJson(enabled ? `/api/chat/${relation}` : `/api/chat/${relation}/${encodeURIComponent(targetId)}`, {
        method: enabled ? 'POST' : 'DELETE',
        ...(enabled ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: targetId }) } : {})
      });
      const update = relation === 'blocks' ? setBlocks : setMutes;
      update(current => {
        const next = new Set(current);
        if (enabled) next.add(String(targetId));
        else next.delete(String(targetId));
        return next;
      });
      notifyUnreadChanged();
      setStatus(enabled ? `${relation === 'blocks' ? 'Player blocked' : 'Player muted'}.` : `${relation === 'blocks' ? 'Player unblocked' : 'Player unmuted'}.`);
    } catch (requestError) {
      setError(requestError.message || 'Player settings could not be saved.');
    }
  }

  async function submitReport(event, messageId) {
    event.preventDefault();
    if (!sessionMatches) return;
    try {
      await requestJson('/api/chat/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messageId, reason: reportReason })
      });
      setReportId(null);
      setReportReason('');
      setStatus('Report submitted for review.');
    } catch (requestError) {
      setError(requestError.message || 'Report could not be submitted.');
    }
  }

  const visibleMessages = messages.filter(message => !blocks.has(String(message.senderId)));
  return (
    <ChatPanel aria-label="Player chat">
      <Tabs role="tablist" aria-label="Chat channels">
        <Tab type="button" role="tab" aria-selected={channel === 'global'} $active={channel === 'global'} onClick={() => setChannel('global')}>Global</Tab>
        <Tab type="button" role="tab" aria-selected={channel === 'private'} $active={channel === 'private'} onClick={() => setChannel('private')}>Private</Tab>
      </Tabs>
      {channel === 'private' && (directorySessionId === null || sessionMatches) && <PlayerPicker
        label="Private message recipient"
        players={sessionMatches ? players.filter(player => String(player.userId) !== userId) : []}
        selectedId={recipientId}
        onChange={setRecipientId}
        socket={socket}
        active={active}
        disabled={!sessionMatches}
        onReconnect={() => setRetry(value => value + 1)}
      />}
      {channel === 'private' && peer && (
        <Actions aria-label={`${peer.displayName} settings`}>
          <SmallButton type="button" onClick={() => toggleRelation(peer.userId, 'blocks', !blocks.has(recipientId))}>{blocks.has(recipientId) ? 'Unblock player' : 'Block player'}</SmallButton>
          <SmallButton type="button" onClick={() => toggleRelation(peer.userId, 'mutes', !mutes.has(recipientId))}>{mutes.has(recipientId) ? 'Unmute notifications' : 'Mute notifications'}</SmallButton>
        </Actions>
      )}
      <Actions>
        <SmallButton type="button" onClick={() => setRetry(value => value + 1)} disabled={loading}>Refresh</SmallButton>
        {hasMore && <SmallButton type="button" onClick={loadOlder} disabled={loading}>Load older</SmallButton>}
      </Actions>
      <MessageList ref={listRef} role="log" aria-label={channel === 'global' ? 'Global chat messages' : 'Private messages'} aria-live="polite" aria-relevant="additions text">
        {loading && messages.length === 0 && <Status role="status">Loading messages…</Status>}
        {!loading && visibleMessages.length === 0 && <Status role="status">{channel === 'private' && !recipientId ? 'Choose a player to view private messages.' : 'No messages yet.'}</Status>}
        {visibleMessages.map(message => {
          const ownMessage = String(message.senderId) === userId;
          const timestamp = message.createdAt ? new Date(message.createdAt) : null;
          const formattedTime = timestamp && !Number.isNaN(timestamp.getTime()) ? timestamp.toLocaleString() : '';
          return (
            <Message key={message.id} $color={message.senderColor}>
              <MessageHeader $color={message.senderColor}>
                <strong>{ownMessage ? 'You' : message.senderName}</strong>
                {formattedTime && <time dateTime={timestamp.toISOString()}>{formattedTime}</time>}
              </MessageHeader>
              <MessageBody>{message.body}</MessageBody>
              {!ownMessage && <Actions>
                {!blocks.has(String(message.senderId)) && <SmallButton type="button" onClick={() => toggleRelation(message.senderId, 'blocks', true)}>Block</SmallButton>}
                {!mutes.has(String(message.senderId)) && <SmallButton type="button" onClick={() => toggleRelation(message.senderId, 'mutes', true)}>Mute</SmallButton>}
                <SmallButton type="button" onClick={() => { setReportId(String(message.id)); setReportReason(''); }}>Report</SmallButton>
              </Actions>}
              {reportId === String(message.id) && <ReportForm onSubmit={event => submitReport(event, message.id)}>
                <Input aria-label="Report reason" maxLength={200} value={reportReason} onChange={event => setReportReason(event.target.value)} placeholder="Reason" required />
                <SmallButton type="submit" disabled={!reportReason.trim()}>Submit</SmallButton>
                <SmallButton type="button" onClick={() => setReportId(null)}>Cancel</SmallButton>
              </ReportForm>}
            </Message>
          );
        })}
      </MessageList>
      {status && <Status role="status">{status}</Status>}
      {error && <Status role="alert" $error>{error}</Status>}
      <Composer onSubmit={handleSend}>
        <Input aria-label="Chat message" maxLength={500} autoComplete="off" value={draft} onChange={event => setDraft(event.target.value)} placeholder={channel === 'global' ? 'Message everyone…' : 'Message this player…'} />
        <SmallButton type="submit" disabled={sending || !sessionMatches || !draft.trim()}>Send</SmallButton>
      </Composer>
      {!socket || !socket.connected ? <Status>Offline. Drafts remain available while reconnecting.</Status> : null}
    </ChatPanel>
  );
}