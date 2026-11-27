import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import WeaponEnergyHUD from './WeaponEnergyHUD';
import WeaponSlot from './WeaponSlot';

const theme = { font: 'monospace', layers: { hud: 1 } };
const sword = { weaponKey: 'sword', name: 'Sword', icon: '🗡️' };

function renderWithTheme(node) {
  return render(<ThemeProvider theme={theme}>{node}</ThemeProvider>);
}

afterEach(() => jest.restoreAllMocks());

test('interpolates sequential recharge progress against the server clock in a fixed energy row', () => {
  jest.spyOn(Date, 'now').mockReturnValue(3500);
  renderWithTheme(<WeaponEnergyHUD
    weapon={sword}
    serverTimeOffsetMs={0}
    weaponEnergy={{ weapons: { sword: {
      charges: 0, maxCharges: 3, rechargeMs: 5000, rechargeStartedAt: 1000, nextChargeAt: 6000
    } } }}
  />);

  expect(screen.getByLabelText('Sword energy')).toHaveStyle({ height: '39px' });
  expect(screen.getByRole('progressbar', { name: 'Sword recharge progress' })).toHaveAttribute('aria-valuenow', '50');
  expect(screen.getByText('Next charge in 2.5s')).toBeInTheDocument();
});

test('renders ready charge totals and selectable weapon-slot charge indicators', () => {
  const onSelect = jest.fn();
  renderWithTheme(<>
    <WeaponEnergyHUD weapon={sword} weaponEnergy={{ weapons: { sword: { charges: 3, maxCharges: 3 } } }} />
    <WeaponSlot item={{ id: 'sword', name: 'Sword', icon: '🗡️' }} index={0} active onSelect={onSelect} energy={{ charges: 0, maxCharges: 3 }} />
  </>);

  expect(screen.getByText('Fully charged')).toBeInTheDocument();
  const slot = screen.getByRole('button', { name: 'Sword, 0 of 3 charges' });
  expect(slot).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByText('0/3')).toBeInTheDocument();
  fireEvent.click(slot);
  expect(onSelect).toHaveBeenCalledWith('sword');
});