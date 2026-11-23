import styled from 'styled-components';

export const GameButton = styled.button.attrs({ type: 'button' })`
  padding: 9px 22px;
  margin: 5px;
  font-size: 15px;
  background: transparent;
  border: 2px solid ${({ theme, $danger }) => $danger ? theme.colors.pink : theme.colors.cyan};
  color: ${({ theme, $danger }) => $danger ? theme.colors.pink : theme.colors.cyan};
  cursor: pointer;
  text-transform: uppercase;
  letter-spacing: 2px;

  &:hover:not(:disabled) {
    background: ${({ theme, $danger }) => $danger ? theme.colors.pink : theme.colors.cyan};
    color: ${({ $danger }) => $danger ? '#fff' : '#000'};
  }

  &:disabled { opacity: .4; cursor: default; }
`;

export const GameInput = styled.input`
  padding: 9px;
  background: #000;
  border: 1px solid ${({ theme }) => theme.colors.cyan};
  color: ${({ theme }) => theme.colors.white};
`;