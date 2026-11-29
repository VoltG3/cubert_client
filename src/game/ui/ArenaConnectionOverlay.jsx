import React from 'react';
import styled from 'styled-components';

const Panel = styled.aside`
  position: absolute;
  top: 50%;
  left: 50%;
  z-index: ${({ theme }) => theme.layers.toast};
  transform: translate(-50%, -50%);
  width: min(360px, calc(100% - 32px));
  padding: 18px;
  border: 1px solid #00ffff88;
  border-radius: 8px;
  color: #fff;
  background: rgba(8, 12, 24, .94);
  box-shadow: 0 0 24px #00ffff33;
  text-align: center;
  font: 14px ${({ theme }) => theme.font};
`;
const Heading = styled.strong`
  display: block;
  margin-bottom: 8px;
  color: ${({ $error }) => $error ? '#ff9a9a' : '#00ffff'};
  letter-spacing: .08em;
`;
const Actions = styled.div`
  display: flex;
  justify-content: center;
  gap: 8px;
  margin-top: 12px;
`;
const Action = styled.button`
  padding: 7px 12px;
  border: 1px solid #00ffff88;
  border-radius: 4px;
  color: #fff;
  background: #10232a;
  font: inherit;
  cursor: pointer;
  &:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
`;

export default function ArenaConnectionOverlay({ connection, onCancel, onRetry, onDismiss }) {
  if (!connection || !['connecting', 'error', 'cancelled', 'ready'].includes(connection.status)) return null;
  const connecting = connection.status === 'connecting';
  const error = connection.status === 'error';
  const title = connecting ? 'CONNECTING TO ARENA' : error ? 'ARENA CONNECTION FAILED' : connection.status === 'ready' ? 'ARENA READY' : 'CONNECTION CANCELLED';
  return (
    <Panel role="status" aria-live="polite">
      <Heading $error={error}>{title}</Heading>
      <div>{connection.message}</div>
      {connecting ? <Actions><Action type="button" onClick={onCancel}>Cancel</Action></Actions> : (
        <Actions>
          {error && <Action type="button" onClick={onRetry}>Retry</Action>}
          <Action type="button" onClick={onDismiss}>{connection.status === 'ready' ? 'Continue' : 'Close'}</Action>
        </Actions>
      )}
    </Panel>
  );
}