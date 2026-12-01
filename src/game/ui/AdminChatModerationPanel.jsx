import React, { useEffect, useState } from 'react';
import styled from 'styled-components';
import { apiFetch as fetch } from '../../api/client';

const Queue = styled.div`display: flex; flex-direction: column; gap: 9px;`;
const Report = styled.article`
  display: grid;
  gap: 5px;
  padding: 8px;
  border: 1px solid #ffffff33;
  background: #0004;
  overflow-wrap: anywhere;
`;
const Player = styled.strong`color: #ffcf38;`;
const Actions = styled.div`display: flex; flex-wrap: wrap; gap: 5px;`;
const Button = styled.button`
  padding: 4px 7px;
  border: 1px solid #00ffff88;
  border-radius: 3px;
  color: #fff;
  background: #101a28;
  font: inherit;
  cursor: pointer;
  &:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
  &:disabled { opacity: .5; cursor: wait; }
`;
const Status = styled.p`
  margin: 0;
  color: ${({ $error }) => $error ? '#ffaaaa' : '#bdc9d2'};
`;

async function requestJson(url, options) {
  const response = await fetch(url, { cache: 'no-store', ...options });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error && result.error.message ? result.error.message : 'Moderation request failed.');
  return result;
}

export default function AdminChatModerationPanel({ active = true, onPendingChange }) {
  const [reports, setReports] = useState([]);
  const [restrictions, setRestrictions] = useState([]);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [working, setWorking] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!active) return undefined;
    let current = true;
    async function refresh() {
      try {
        const [reportResult, restrictionResult] = await Promise.all([
          requestJson('/api/admin/chat/reports'),
          requestJson('/api/admin/chat/restrictions')
        ]);
        if (!current) return;
        const nextReports = Array.isArray(reportResult.data) ? reportResult.data : [];
        setReports(nextReports);
        setRestrictions(Array.isArray(restrictionResult.data) ? restrictionResult.data : []);
        setError('');
        if (onPendingChange) onPendingChange(nextReports.length);
      } catch (requestError) {
        if (current) setError(requestError.message || 'Moderation queue is unavailable.');
      }
    }
    refresh();
    const timer = window.setInterval(refresh, 10000);
    return () => {
      current = false;
      window.clearInterval(timer);
    };
  }, [active, onPendingChange, retry]);

  async function reviewReport(reportId, reportStatus) {
    const actionId = `report:${reportId}`;
    setWorking(actionId);
    setError('');
    setStatus('');
    try {
      await requestJson(`/api/admin/chat/reports/${encodeURIComponent(reportId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: reportStatus })
      });
      setStatus(reportStatus === 'reviewed' ? 'Report reviewed.' : 'Report dismissed.');
      setRetry(value => value + 1);
    } catch (requestError) {
      setError(requestError.message || 'Report could not be updated.');
    } finally {
      setWorking('');
    }
  }

  async function restrictPlayer(report) {
    const playerId = String(report.senderId);
    setWorking(`restriction:${playerId}`);
    setError('');
    setStatus('');
    try {
      await requestJson(`/api/admin/chat/restrictions/${encodeURIComponent(playerId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ durationMinutes: 10, reason: report.reason })
      });
      setStatus(`${report.senderName} cannot play for 10 minutes. Chat remains available.`);
      setRetry(value => value + 1);
    } catch (requestError) {
      setError(requestError.message || 'Game restriction could not be applied.');
    } finally {
      setWorking('');
    }
  }

  async function releasePlayer(restriction) {
    const playerId = String(restriction.userId);
    setWorking(`release:${playerId}`);
    setError('');
    setStatus('');
    try {
      await requestJson(`/api/admin/chat/restrictions/${encodeURIComponent(playerId)}`, { method: 'DELETE' });
      setStatus(`${restriction.username} is unblocked and can play again.`);
      setRetry(value => value + 1);
    } catch (requestError) {
      setError(requestError.message || 'Game restriction could not be lifted.');
    } finally {
      setWorking('');
    }
  }

  return (
    <Queue aria-label="Chat moderation queue">
      {status && <Status role="status">{status}</Status>}
      {error && <Status role="alert" $error>{error}</Status>}
      <h3>Pending reports</h3>
      {!reports.length && !error && <Status>No pending reports.</Status>}
      {reports.map(report => (
        <Report key={report.reportId}>
          <div><Player>{report.senderName}</Player> · reported by {report.reporterName}</div>
          <div>{report.body}</div>
          <div>Reason: {report.reason}</div>
          <Actions>
            <Button type="button" disabled={Boolean(working)} onClick={() => restrictPlayer(report)}>Block from game for 10 minutes</Button>
            <Button type="button" disabled={Boolean(working)} onClick={() => reviewReport(report.reportId, 'reviewed')}>Mark reviewed</Button>
            <Button type="button" disabled={Boolean(working)} onClick={() => reviewReport(report.reportId, 'dismissed')}>Dismiss</Button>
          </Actions>
        </Report>
      ))}
      <h3>Active game restrictions</h3>
      {!restrictions.length && !error && <Status>No players are currently restricted.</Status>}
      {restrictions.map(restriction => (
        <Report key={restriction.userId}>
          <div><Player>{restriction.username}</Player> · until {new Date(restriction.expiresAt).toLocaleString()}</div>
          <div>{restriction.reason}</div>
          <Button type="button" disabled={Boolean(working)} onClick={() => releasePlayer(restriction)}>Unblock player</Button>
        </Report>
      ))}
      <Actions><Button type="button" disabled={Boolean(working)} onClick={() => setRetry(value => value + 1)}>Refresh reports</Button></Actions>
    </Queue>
  );
}