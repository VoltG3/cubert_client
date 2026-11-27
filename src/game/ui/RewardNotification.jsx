import React, { useEffect, useRef } from 'react';
import styled, { keyframes } from 'styled-components';
import { formatDistance } from './missionTracker';

const VARIANTS = Object.freeze({
  distance: { heading: 'DISTANCE COMPLETE', accent: '#00FFFF', durationMs: 2500, unit: 'distance' },
  orbs: { heading: 'COLLECTION COMPLETE', accent: '#00FFBB', durationMs: 3000, unit: 'orbs' },
  hits: { heading: 'ARENA COMPLETE', accent: '#FF8800', durationMs: 3000, unit: 'hits' },
  player_hunter: { heading: 'CHALLENGE COMPLETE', accent: '#BB44FF', durationMs: 3500, unit: 'players' }
});

const enter = keyframes`
  0% { opacity: 0; transform: translate(-50%, -5px) scale(.85); }
  65% { opacity: 1; transform: translate(-50%, 0) scale(1.05); }
  100% { opacity: 1; transform: translate(-50%, 0) scale(1); }
`;
const exit = keyframes`
  to { opacity: 0; }
`;
const textReveal = keyframes`
  from { opacity: 0; transform: translateY(3px); }
  to { opacity: 1; transform: translateY(0); }
`;
const glow = keyframes`
  0%, 74% { box-shadow: 0 0 0 rgba(255, 215, 0, 0); }
  86%, 100% { box-shadow: 0 0 15px rgba(255, 215, 0, .45); border-color: #FFD700; }
`;
const duckTravel = keyframes`
  0% { left: 3%; opacity: .7; }
  15% { opacity: 1; }
  88% { left: 91%; opacity: 1; }
  100% { left: 94%; opacity: 0; }
`;
const trackFill = keyframes`
  to { width: 100%; }
`;
const orbToCenter = keyframes`
  0% { opacity: 0; transform: translate(var(--from-x), var(--from-y)) scale(.35); }
  20% { opacity: 1; }
  82% { opacity: 1; transform: translate(0, 0) scale(.85); }
  100% { opacity: 0; transform: translate(0, 0) scale(0); }
`;
const particlesFade = keyframes`
  0%, 20% { opacity: 0; transform: scale(.4); }
  45% { opacity: .8; transform: scale(1); }
  100% { opacity: 0; transform: scale(.5); }
`;
const ringExpand = keyframes`
  0% { opacity: 0; transform: translate(-50%, -50%) scale(.2); }
  30% { opacity: .8; }
  100% { opacity: 0; transform: translate(-50%, -50%) scale(1.2); }
`;
const assemble = keyframes`
  0% { opacity: 0; transform: translate(-50%, -7px) scale(.4); }
  55% { opacity: 1; transform: translate(-50%, 0) scale(1); }
  100% { opacity: .55; transform: translate(-50%, 0) scale(1); }
`;

const Stage = styled.div`
  position: absolute;
  top: 10px;
  left: 50%;
  z-index: ${({ theme }) => theme.layers.toast};
  width: min(320px, calc(100vw - 24px));
  min-height: 124px;
  box-sizing: border-box;
  overflow: hidden;
  padding: 10px 14px 9px;
  transform: translateX(-50%);
  border: 1px solid ${({ $accent }) => $accent};
  border-radius: 5px;
  background: rgba(7, 10, 25, .92);
  color: #fff;
  font-family: ${({ theme }) => theme.font};
  text-align: center;
  pointer-events: none;
  animation: ${enter} 360ms ease-out both, ${exit} 280ms ease-in ${({ $durationMs }) => Math.max(0, $durationMs - 280)}ms forwards, ${glow} ${({ $durationMs }) => $durationMs}ms ease-out both;

  @media (max-width: 420px) {
    top: 8px;
    padding: 9px 10px 8px;
  }
  @media (prefers-reduced-motion: reduce) {
    animation: ${exit} 280ms ease-in ${({ $durationMs }) => Math.max(0, $durationMs - 280)}ms forwards;
  }
`;
const Content = styled.div`
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-height: 103px;
  justify-content: center;
`;
const Heading = styled.div`
  color: ${({ $accent }) => $accent};
  font-size: 11px;
  font-weight: 700;
  letter-spacing: .12em;
  text-shadow: 0 0 8px ${({ $accent }) => `${$accent}77`};
`;
const MissionName = styled.div`
  font-size: 13px;
  font-weight: 700;
  line-height: 1.25;
  overflow-wrap: anywhere;
`;
const Target = styled.div`
  color: #d3e2ec;
  font-size: 11px;
  line-height: 1.25;
  animation: ${textReveal} 260ms ease-out ${({ $delay }) => `${$delay}ms`} both;
  @media (prefers-reduced-motion: reduce) { animation: none; }
`;
const Reward = styled.div`
  color: #FFD700;
  font-size: 16px;
  font-weight: 700;
  line-height: 1.2;
  text-shadow: 0 0 8px #FFD70066;
  animation: ${textReveal} 260ms ease-out ${({ $delay }) => `${$delay}ms`} both;
  @media (prefers-reduced-motion: reduce) { animation: none; }
`;
const Coin = styled.span`font-size: 13px;`;
const Decoration = styled.div`
  position: absolute;
  z-index: 0;
  inset: auto 14px 7px;
  height: 24px;
  opacity: .78;
  pointer-events: none;
  @media (prefers-reduced-motion: reduce) { display: none; }
`;
const DistanceTrack = styled.div`
  position: absolute;
  left: 3%;
  right: 3%;
  bottom: 8px;
  height: 2px;
  background: #193840;
  &::before {
    content: '';
    position: absolute;
    inset: 0 auto 0 0;
    width: 0;
    background: ${({ $accent }) => $accent};
    box-shadow: 0 0 7px ${({ $accent }) => $accent};
    animation: ${trackFill} 1600ms ease-out 180ms both;
  }
`;
const Duck = styled.svg`
  position: absolute;
  bottom: 3px;
  width: 19px;
  height: 17px;
  filter: drop-shadow(0 0 4px #00ffff);
  animation: ${duckTravel} 1600ms ease-in-out 120ms both;
`;
const Orb = styled.span`
  position: absolute;
  left: 50%;
  top: 50%;
  width: 8px;
  height: 8px;
  border: 1px solid ${({ $accent }) => $accent};
  border-radius: 50%;
  box-shadow: 0 0 7px ${({ $accent }) => $accent};
  --from-x: ${({ $index }) => `${Math.cos(($index / 5) * Math.PI * 2) * 55}px`};
  --from-y: ${({ $index }) => `${Math.sin(($index / 5) * Math.PI * 2) * 15}px`};
  animation: ${orbToCenter} 1500ms ease-in ${({ $index }) => `${$index * 90}ms`} both;
`;
const Particle = styled.i`
  position: absolute;
  left: ${({ $left }) => `${$left}%`};
  top: ${({ $top }) => `${$top}px`};
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: ${({ $accent }) => $accent};
  box-shadow: 0 0 5px ${({ $accent }) => $accent};
  animation: ${particlesFade} 1200ms ease-out ${({ $delay }) => `${$delay}ms`} both;
`;
const HitDiamond = styled.div`
  position: absolute;
  left: 50%;
  top: 50%;
  width: 13px;
  height: 13px;
  border: 1px solid ${({ $accent }) => $accent};
  transform: translate(-50%, -50%) rotate(45deg);
  box-shadow: 0 0 8px ${({ $accent }) => $accent};
`;
const Ring = styled.div`
  position: absolute;
  left: 50%;
  top: 50%;
  width: 25px;
  height: 25px;
  border: 1px solid ${({ $color }) => $color};
  border-radius: 50%;
  transform: translate(-50%, -50%);
  animation: ${ringExpand} 1100ms ease-out ${({ $delay }) => `${$delay}ms`} both;
`;
const Crown = styled.svg`
  position: absolute;
  left: 50%;
  top: 3px;
  width: 34px;
  height: 20px;
  overflow: visible;
  transform: translateX(-50%);
  filter: drop-shadow(0 0 4px #BB44FF);
  animation: ${assemble} 800ms ease-out 160ms both;
`;
const PlainToast = styled.div`
  position: absolute;
  top: 16px;
  left: 50%;
  z-index: ${({ theme }) => theme.layers.toast};
  transform: translateX(-50%);
  color: #fd0;
  font: 18px ${({ theme }) => theme.font};
  text-align: center;
  text-shadow: 0 0 10px #fa0;
  pointer-events: none;
  white-space: nowrap;
  max-width: calc(100vw - 24px);
  overflow-wrap: anywhere;
`;

function categoryTarget(categoryKey, targetValue) {
  if (categoryKey === 'distance') return formatDistance(targetValue);
  if (categoryKey === 'orbs') return `${targetValue} ORBS`;
  if (categoryKey === 'hits') return `${targetValue} HITS`;
  if (categoryKey === 'player_hunter') return `${targetValue} PLAYERS`;
  return String(targetValue);
}

function missionDecorations(categoryKey, accent) {
  if (categoryKey === 'distance') {
    return (
      <>
        <DistanceTrack $accent={accent} />
        <Duck viewBox="0 0 32 24" aria-hidden="true">
          <path fill="#fff" d="M4 15c0-4 3-7 8-7 3 0 5 1 7 4h7l4 3-4 3h-6c-2 2-4 3-7 3-5 0-9-2-9-6Z" />
          <circle cx="14" cy="11" r="1" fill="#111" />
          <path fill="#FFD700" d="m28 12 4 2-4 2Z" />
          <path stroke="#8cf" strokeWidth="1" d="M1 17h4M0 20h5" />
        </Duck>
      </>
    );
  }
  if (categoryKey === 'orbs') {
    return (
      <>
        {Array.from({ length: 5 }, (_, index) => <Orb key={index} $index={index} $accent={accent} />)}
        {Array.from({ length: 6 }, (_, index) => <Particle key={`p${index}`} $left={index * 17 + 5} $top={index % 2 ? 3 : 18} $delay={index * 65} $accent={accent} />)}
      </>
    );
  }
  if (categoryKey === 'hits') {
    return (
      <>
        <HitDiamond $accent={accent} />
        <Ring $color={accent} $delay={0} />
        <Ring $color="#FF44AA" $delay={240} />
        {Array.from({ length: 4 }, (_, index) => <Particle key={index} $left={12 + index * 24} $top={index % 2 ? 3 : 18} $delay={index * 70} $accent={index % 2 ? '#FF44AA' : accent} />)}
      </>
    );
  }
  if (categoryKey === 'player_hunter') {
    return (
      <>
        {Array.from({ length: 8 }, (_, index) => <Particle key={`p${index}`} $left={8 + index * 12} $top={index % 2 ? 4 : 20} $delay={index * 80} $accent={index % 2 ? '#FF44AA' : accent} />)}
        <Crown viewBox="0 0 40 24" aria-hidden="true">
          <path d="M3 19 6 7l9 7 5-11 5 11 9-7 3 12Z" fill="none" stroke={accent} strokeWidth="2" />
          <path d="M5 21h30" stroke="#FF44AA" strokeWidth="2" />
          <circle cx="6" cy="5" r="2" fill="#FF44AA" />
          <circle cx="20" cy="2" r="2" fill={accent} />
          <circle cx="34" cy="5" r="2" fill="#FF44AA" />
        </Crown>
        <Ring $color={accent} $delay={450} />
      </>
    );
  }
  return null;
}

export default function RewardNotification({ notification, onDismiss, onDisplayed }) {
  const displayedRef = useRef('');
  const id = notification && notification.id;
  const kind = notification && notification.kind;
  const categoryKey = notification && notification.categoryKey;
  const variant = VARIANTS[categoryKey] || { heading: 'MISSION COMPLETE', accent: '#00FFFF', durationMs: 2500 };
  const durationMs = notification && notification.durationMs || (kind === 'pickup' ? 3000 : kind === 'milestone' ? 2400 : variant.durationMs);

  useEffect(() => {
    if (!id) return undefined;
    if (displayedRef.current !== id) {
      displayedRef.current = id;
      if (onDisplayed) onDisplayed(notification);
    }
    const timer = window.setTimeout(() => onDismiss(id), durationMs);
    return () => window.clearTimeout(timer);
  }, [id, durationMs, onDismiss, onDisplayed, notification]);

  if (!notification) return null;
  if (kind === 'pickup') return <PlainToast role="status" aria-live="polite">🦆 +1 duckcoin</PlainToast>;

  const isMilestone = kind === 'milestone';
  const missionName = notification.title || (categoryKey ? `${categoryKey} mission` : 'Mission');
  const tier = Number.isSafeInteger(Number(notification.tier)) && Number(notification.tier) > 0
    ? ` · Tier ${['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][Number(notification.tier) - 1] || notification.tier}`
    : '';
  const targetValue = Number.isFinite(Number(notification.targetValue)) ? Math.max(0, Number(notification.targetValue)) : 0;
  const target = isMilestone ? formatDistance(notification.targetMeters) : categoryTarget(categoryKey, targetValue);
  const heading = isMilestone ? 'RUN MILESTONE' : variant.heading;
  const accent = isMilestone ? '#00FFFF' : variant.accent;
  const revealDelay = isMilestone || categoryKey === 'distance' ? 1850
    : categoryKey === 'orbs' ? 1900
      : categoryKey === 'hits' ? 1450
        : categoryKey === 'player_hunter' ? 1650 : 1200;

  return (
    <Stage
      key={id}
      role="status"
      aria-live="polite"
      aria-atomic="true"
      aria-label={`${heading}: ${missionName}${tier}, target ${target}, reward ${notification.rewardCoins} duckcoins`}
      data-category={categoryKey || kind || 'generic'}
      $accent={accent}
      $durationMs={durationMs}
    >
      <Decoration data-animation={isMilestone ? 'milestone' : VARIANTS[categoryKey] ? categoryKey : 'generic'} aria-hidden="true">
        {isMilestone ? <DistanceTrack $accent={accent} /> : missionDecorations(categoryKey, accent)}
      </Decoration>
      <Content>
        <Heading $accent={accent}>{heading}</Heading>
        <MissionName>{isMilestone ? `Run milestone · ${target}` : `${missionName}${tier}`}</MissionName>
        {!isMilestone && <Target $delay={revealDelay}>COMPLETED TARGET · {target}</Target>}
        <Reward $delay={revealDelay}>+{notification.rewardCoins} <Coin aria-hidden="true">🦆</Coin></Reward>
      </Content>
    </Stage>
  );
}

export { VARIANTS as REWARD_VARIANTS };