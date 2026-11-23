import React, { useId } from 'react';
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
  function handleKeyDown(event) {
    if (event.key === 'Escape' && onClose) { event.stopPropagation(); onClose(); }
  }
  if (!open) return null;
  return (
    <Overlay>
      <Panel role="dialog" aria-modal="true" aria-labelledby={titleId} onKeyDown={handleKeyDown}>
        <Header><span id={titleId}>{title}</span><Close $danger aria-label="Close" onClick={onClose}>X</Close></Header>
        {children}
      </Panel>
    </Overlay>
  );
}