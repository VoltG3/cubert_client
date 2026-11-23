import React from 'react';
import styled, { ThemeProvider } from 'styled-components';
import { gameTheme, GlobalStyles } from '../styles';

const GameArea = styled.div`
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100vh;
  min-height: 100vh;
  overflow: hidden;
`;

export default function GameScope({ children, className }) {
  return (
    <ThemeProvider theme={gameTheme}>
      <GlobalStyles />
      <GameArea className={['cubert-game', className].filter(Boolean).join(' ')}>
        {children}
      </GameArea>
    </ThemeProvider>
  );
}