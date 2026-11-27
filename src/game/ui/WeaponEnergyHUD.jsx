import React from 'react';
import styled from 'styled-components';

const EnergyRow = styled.section`
  box-sizing: border-box;
  display: grid;
  grid-template-rows: 13px 5px 11px;
  gap: 1px;
  width: 100%;
  min-height: 39px;
  height: 39px;
  padding: 3px 5px;
  border: 1px solid #27c8c866;
  background: #06121ddd;
  color: #d7ffe4;
  pointer-events: none;
`;
const Header = styled.div`
  display: flex;
  justify-content: space-between;
  gap: 6px;
  min-width: 0;
  font: 10px ${({ theme }) => theme.font};
  white-space: nowrap;
`;
const WeaponName = styled.span`overflow: hidden; text-overflow: ellipsis;`;
const ChargeCount = styled.strong`flex: 0 0 auto; color: #8dffad;`;
const Track = styled.div`
  width: 100%;
  height: 5px;
  overflow: hidden;
  border: 1px solid #355a50;
  background: #0d1b1b;
`;
const Fill = styled.div`
  width: ${({ $percent }) => `${$percent}%`};
  height: 100%;
  background: linear-gradient(90deg, #176b3f, #6cff9c);
  transition: width 120ms linear;
  @media (prefers-reduced-motion: reduce) { transition: none; }
`;
const Status = styled.span`
  overflow: hidden;
  color: #b6c8c1;
  font: 9px ${({ theme }) => theme.font};
  white-space: nowrap;
  text-overflow: ellipsis;
`;

export default function WeaponEnergyHUD({ weapon, weaponEnergy, serverTimeOffsetMs = 0 }) {
  const energy = weaponEnergy && weaponEnergy.weapons && weapon && weaponEnergy.weapons[weapon.weaponKey];
  if (!weapon) return <EnergyRow aria-label="Weapon energy"><Status>No active weapon</Status></EnergyRow>;
  if (!energy) {
    return (
      <EnergyRow aria-label={`${weapon.name} energy`}>
        <Header><WeaponName>{weapon.icon} {weapon.name}</WeaponName><ChargeCount>—/—</ChargeCount></Header>
        <Track aria-hidden="true"><Fill $percent={0} /></Track>
        <Status>Charge meter · Arena</Status>
      </EnergyRow>
    );
  }
  const serverNow = Date.now() + (Number.isFinite(serverTimeOffsetMs) ? serverTimeOffsetMs : 0);
  const full = energy.charges >= energy.maxCharges;
  const hasRecharge = Number.isFinite(energy.nextChargeAt) && Number.isFinite(energy.rechargeStartedAt) && energy.rechargeMs > 0;
  const remainingMs = hasRecharge ? Math.max(0, energy.nextChargeAt - serverNow) : 0;
  const percent = full ? 100 : hasRecharge
    ? Math.max(0, Math.min(100, (serverNow - energy.rechargeStartedAt) / energy.rechargeMs * 100))
    : 0;
  const status = full ? 'Fully charged' : hasRecharge ? `Next charge in ${(remainingMs / 1000).toFixed(1)}s` : 'Waiting for next charge';
  return (
    <EnergyRow aria-label={`${weapon.name} energy`}>
      <Header><WeaponName>{weapon.icon} {weapon.name}</WeaponName><ChargeCount>{energy.charges}/{energy.maxCharges}</ChargeCount></Header>
      <Track role="progressbar" aria-label={`${weapon.name} recharge progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)} aria-valuetext={status}>
        <Fill $percent={percent} />
      </Track>
      <Status>{status}</Status>
    </EnergyRow>
  );
}