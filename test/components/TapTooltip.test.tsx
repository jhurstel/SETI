/** @jest-environment jsdom */
import { fireEvent, render } from '@testing-library/react';
import { useCloseTooltipOnClick } from '../../src/ui/hooks/useCloseTooltipOnClick';
import { hasActiveTooltip, setActiveTooltip } from '../../src/ui/tooltipStore';

/** Écran tactile : un appui sur un élément `data-tap-tooltip` ouvre son infobulle, un nouvel appui la referme */

const Card: React.FC = () => {
  useCloseTooltipOnClick(() => setActiveTooltip(null));
  return (
    <div data-tap-tooltip data-testid="card"
      onMouseEnter={e => setActiveTooltip({ content: 'carte', rect: e.currentTarget.getBoundingClientRect() })}>
      carte
    </div>
  );
};

/** Appui du doigt : pointerdown tactile puis clic (sans survol : celui que le navigateur n'envoie pas toujours) */
function tap(el: Element) {
  const down = new MouseEvent('pointerdown', { bubbles: true });
  Object.defineProperty(down, 'pointerType', { value: 'touch' });
  el.dispatchEvent(down);
  el.dispatchEvent(new MouseEvent('pointerup', { bubbles: true }));
  fireEvent.click(el);
}

afterEach(() => setActiveTooltip(null));

test('un appui ouvre l\'infobulle, un nouvel appui la referme', () => {
  const { getByTestId } = render(<Card />);
  tap(getByTestId('card'));
  expect(hasActiveTooltip()).toBe(true);
  tap(getByTestId('card'));
  expect(hasActiveTooltip()).toBe(false);
});

test('un appui rouvre l\'infobulle fermée entre-temps (au lieu de la « refermer »)', () => {
  const { getByTestId } = render(<Card />);
  tap(getByTestId('card'));
  expect(hasActiveTooltip()).toBe(true);
  // Fermée par autre chose (partie mise à jour, autre plateau) : l'élément reste celui du dernier appui
  setActiveTooltip(null);
  tap(getByTestId('card'));
  expect(hasActiveTooltip()).toBe(true);
});
