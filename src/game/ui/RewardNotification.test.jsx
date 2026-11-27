import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import GameScope from './GameScope';
import RewardNotification from './RewardNotification';

afterEach(() => {
  cleanup();
  jest.useRealTimers();
});

test.each([
  ['distance', 'DISTANCE COMPLETE', 'Distance Runner', 2, 1200, 13, '1,200km'],
  ['orbs', 'COLLECTION COMPLETE', 'Orb Collector', 3, 45, 12, '45 ORBS'],
  ['hits', 'ARENA COMPLETE', 'Arena Fighter', 2, 40, 12, '40 HITS'],
  ['player_hunter', 'CHALLENGE COMPLETE', 'Player Hunter', 4, 4, 25, '4 PLAYERS']
])('uses the %s category variant and confirmed mission fields', (categoryKey, heading, title, tier, targetValue, rewardCoins, targetText) => {
  const notification = {
    id: `mission-${categoryKey}`,
    kind: 'mission',
    categoryKey,
    title,
    tier,
    targetValue,
    rewardCoins
  };
  render(<GameScope><RewardNotification notification={notification} onDismiss={jest.fn()} /></GameScope>);

  const status = screen.getByRole('status', { name: new RegExp(`${heading}: ${title} · Tier`) });
  expect(status).toHaveAttribute('data-category', categoryKey);
  expect(status).toHaveTextContent(heading);
  expect(status).toHaveTextContent(`${title} · Tier`);
  expect(status).toHaveTextContent(`COMPLETED TARGET · ${targetText}`);
  expect(status).toHaveTextContent(`+${rewardCoins}`);
  expect(status).toHaveAttribute('aria-live', 'polite');
  expect(status).toHaveStyle({ pointerEvents: 'none', width: 'min(320px, calc(100vw - 24px))' });
  const decoration = status.querySelector('[data-animation]');
  expect(decoration).toHaveAttribute('data-animation', categoryKey);
  expect(decoration.childElementCount).toBeGreaterThan(0);
});

test('formats distance mission targets with the shared HUD formatter', () => {
  render(<GameScope><RewardNotification notification={{
    id: 'mission-distance-km', kind: 'mission', categoryKey: 'distance', title: 'Distance Runner', tier: 4, targetValue: 1200, rewardCoins: 13
  }} onDismiss={jest.fn()} /></GameScope>);
  expect(screen.getByText('COMPLETED TARGET · 1,200km')).toBeInTheDocument();
});

test('keeps ordinary pickup text unchanged and distinguishes milestone awards', () => {
  const { rerender } = render(<GameScope><RewardNotification notification={{ id: 'pickup-1', kind: 'pickup' }} onDismiss={jest.fn()} /></GameScope>);
  expect(screen.getByRole('status')).toHaveTextContent('🦆 +1 duckcoin');

  rerender(<GameScope><RewardNotification notification={{ id: 'milestone-1', kind: 'milestone', targetMeters: 1200, rewardCoins: 20 }} onDismiss={jest.fn()} /></GameScope>);
  expect(screen.getByRole('status', { name: /RUN MILESTONE/ })).toHaveTextContent('Run milestone · 1,200km');
  expect(screen.getByRole('status')).toHaveTextContent('+20');
});

test('unknown category safely uses a generic completion and cleanup clears its timer', () => {
  jest.useFakeTimers();
  const onDismiss = jest.fn();
  const onDisplayed = jest.fn();
  const notification = {
    id: 'mission-future', kind: 'mission', categoryKey: 'future_category', title: 'Future Trial', tier: 2, targetValue: 5, rewardCoins: 7
  };
  const view = render(<GameScope><RewardNotification notification={notification} onDismiss={onDismiss} onDisplayed={onDisplayed} /></GameScope>);

  expect(screen.getByRole('status', { name: /MISSION COMPLETE: Future Trial · Tier II, target 5, reward 7 duckcoins/ })).toBeInTheDocument();
  expect(onDisplayed).toHaveBeenCalledTimes(1);
  expect(jest.getTimerCount()).toBe(1);
  view.rerender(<GameScope><RewardNotification notification={{ ...notification }} onDismiss={onDismiss} onDisplayed={onDisplayed} /></GameScope>);
  expect(onDisplayed).toHaveBeenCalledTimes(1);
  expect(jest.getTimerCount()).toBe(1);
  act(() => jest.advanceTimersByTime(2500));
  expect(onDismiss).toHaveBeenCalledWith('mission-future');

  view.rerender(<GameScope><RewardNotification notification={{ ...notification, id: 'mission-next' }} onDismiss={onDismiss} onDisplayed={onDisplayed} /></GameScope>);
  expect(onDisplayed).toHaveBeenCalledTimes(2);
  expect(jest.getTimerCount()).toBe(1);
  view.unmount();
  expect(jest.getTimerCount()).toBe(0);
});

test('reduced-motion CSS removes decorative animation', () => {
  render(<GameScope><RewardNotification notification={{
    id: 'mission-orb', kind: 'mission', categoryKey: 'orbs', title: 'Orb Collector', tier: 1, targetValue: 15, rewardCoins: 10
  }} onDismiss={jest.fn()} /></GameScope>);
  const styles = Array.from(document.querySelectorAll('style[data-styled]')).map(style => style.textContent).join('\n');
  expect(styles).toMatch(/prefers-reduced-motion/);
  expect(styles).toMatch(/pointer-events:none/);
  expect(styles).toMatch(/display:none/);
});