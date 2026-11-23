import { createGlobalStyle } from 'styled-components';

const GlobalStyles = createGlobalStyle`
  .cubert-game, .cubert-game * {
    box-sizing: border-box;
  }

  .cubert-game {
    color: ${({ theme }) => theme.colors.white};
    background: ${({ theme }) => theme.colors.background};
    font-family: ${({ theme }) => theme.font};
    user-select: none;
  }

  .cubert-game button, .cubert-game input {
    font-family: inherit;
  }

  .cubert-game canvas {
    display: block;
  }
`;

export default GlobalStyles;