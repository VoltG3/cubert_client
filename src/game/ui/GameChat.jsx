import React, { useEffect, useRef } from 'react';
import styled from 'styled-components';
import { GameInput } from '../styles';
import PersistentGameChat from './PersistentGameChat';

const Chat = styled.section`
  position: absolute;
  left: 12px;
  bottom: 12px;
  width: min(340px, 45vw);
  z-index: ${({ theme }) => theme.layers.chat};
`;
const Log = styled.div`
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  font-size: 12px;
  max-height: 160px;
  overflow: hidden;
`;
const Message = styled.div`
  background: #0007;
  padding: 2px 6px;
  margin-top: 1px;
  text-shadow: 1px 1px #000;
  word-break: break-word;
  color: ${({ $color }) => $color || 'inherit'};
`;
const Input = styled(GameInput)`width: 100%; margin-top: 3px;`;

function LegacyGameChat({ messages = [], open = false, value = '', onChange, onSend, onOpenChange }) {
  const inputRef = useRef(null);
  useEffect(() => { if (open && inputRef.current) inputRef.current.focus(); }, [open]);

  function handleChange(event) { if (onChange) onChange(event.target.value); }
  function handleBlur() { if (onOpenChange) onOpenChange(false); }
  function handleKeyDown(event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      const message = value.trim();
      if (message && onSend) onSend(message);
      if (onChange) onChange('');
      event.currentTarget.blur();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.currentTarget.blur();
    }
  }

  return (
    <Chat aria-label="Chat">
      <Log aria-live="polite">{messages.map((message, index) => <Message key={message.id ?? index} $color={message.color}>{message.text}</Message>)}</Log>
      {open && <Input ref={inputRef} aria-label="Chat message" maxLength={140} autoComplete="off" placeholder="Message or /help" value={value} onChange={handleChange} onBlur={handleBlur} onKeyDown={handleKeyDown} />}
    </Chat>
  );
}

export default function GameChat(props) {
  return props.socket && props.user
    ? <PersistentGameChat {...props} />
    : <LegacyGameChat {...props} />;
}