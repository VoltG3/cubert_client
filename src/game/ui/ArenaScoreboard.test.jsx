import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import ArenaScoreboard from './ArenaScoreboard';

const multiplayerScoreboard = {
  mode: 'multiplayer',
  rows: [
    { id: '1', name: 'VoltG3', color: '#ffe45e', frags: 3, deaths: 1, kdRatio: 3, isLocal: true },
    { id: '2', name: 'Gjest', color: '#00ffff', frags: 2, deaths: 2, kdRatio: 1, isLocal: false },
    { id: '3', name: 'New player', color: '#f0f', frags: 0, deaths: 0, kdRatio: null, isLocal: false }
  ]
};

test('expanded multiplayer scoreboard ranks session scores and highlights the current player', () => {
  render(<ArenaScoreboard scene="arena" scoreboard={multiplayerScoreboard} expanded onClose={jest.fn()} />);

  expect(screen.getByRole('dialog', { name: 'Arena scoreboard' })).toBeInTheDocument();
  expect(screen.getByText('1. VoltG3 (you)')).toBeInTheDocument();
  expect(screen.getByText('2. Gjest')).toBeInTheDocument();
  expect(screen.getByText('3. New player')).toBeInTheDocument();
  expect(screen.getByRole('cell', { name: '—' })).toBeInTheDocument();
  expect(screen.getByText('3.00')).toBeInTheDocument();
});

test('scoreboard traps Tab on its close control and Escape closes the dialog', () => {
  const onClose = jest.fn();
  render(<ArenaScoreboard scene="arena" scoreboard={multiplayerScoreboard} expanded onClose={onClose} />);
  const closeButton = screen.getByRole('button', { name: 'Close' });
  const dialog = screen.getByRole('dialog');

  expect(closeButton).toHaveFocus();
  fireEvent.keyDown(dialog, { key: 'Tab' });
  expect(closeButton).toHaveFocus();
  fireEvent.keyDown(dialog, { key: 'Escape' });
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('compact solo scoreboard reports wave, alive bot count, and K/D', () => {
  render(<ArenaScoreboard scene="arena" scoreboard={{
    mode: 'solo', wave: 3, botsAlive: 2, botsTotal: 3, playerFrags: 4, botFrags: 1, kdRatio: 4
  }} expanded={false} onClose={jest.fn()} />);

  expect(screen.getByRole('status')).toHaveTextContent('WAVE 3 · BOTS 2/3 · FRAGS 4 · BOT FRAGS 1 · K/D 4.00');
});