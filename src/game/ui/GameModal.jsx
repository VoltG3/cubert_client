import React, { useEffect, useId, useRef } from 'react';
import styled from 'styled-components';
import { GameButton } from '../styles';

const Overlay = styled.div`
  position: absolute;
  inset: 0;
  background: #000b;
  z-index: ${({ theme }) => theme.layers.modal};
  display: flex;
  align-items: center;
  justify-content: center;
`;
const Panel = styled.section`
  background: ${({ theme }) => theme.colors.panel};
  border: 2px solid ${({ theme }) => theme.colors.cyan};
  border-radius: 8px;
  padding: 16px;
  width: min(720px, 94vw);
  max-height: 88vh;
  overflow: auto;
`;
const Header = styled.div`display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; font-size: 20px; color: #fd0;`;
const Close = styled(GameButton)`padding: 3px 12px; margin: 0;`;
export const ModalGrid = styled.div`display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px;`;
export const ModalCard = styled.div`
  background: ${({ theme }) => theme.colors.card};
  border: 1px solid #0ff5;
  border-radius: 6px;
  padding: 10px;
  text-align: center;
  font-size: 12px;
`;

export default function GameModal({ open = false, title, children, onClose }) {
  const titleId = useId();
  const panelRef = useRef(null);
  const closeRef = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const previousFocus = document.activeElement;
    if (closeRef.current) closeRef.current.focus();
    return () => {
      if (previousFocus && previousFocus.isConnected) previousFocus.focus();
    };
  }, [open]);

  function handleKeyDown(event) {
    if (event.key === 'Escape' && onClose) { event.stopPropagation(); onClose(); }
    if (event.key !== 'Tab' || !panelRef.current) return;
    const focusable = panelRef.current.querySelectorAll('a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])');
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first) {
      event.preventDefault();
      panelRef.current.focus();
    } else if (event.shiftKey && (document.activeElement === first || document.activeElement === panelRef.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || document.activeElement === panelRef.current)) {
      event.preventDefault();
      first.focus();
    }
  }
  if (!open) return null;
  return (
    <Overlay>
      <Panel ref={panelRef} role="dialog" tabIndex="-1" aria-modal="true" aria-labelledby={titleId} onKeyDown={handleKeyDown}>
        <Header><span id={titleId}>{title}</span><Close ref={closeRef} $danger aria-label="Close" onClick={onClose}>X</Close></Header>
        {children}
      </Panel>
    </Overlay>
  );
}