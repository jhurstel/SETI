/** @jest-environment jsdom */
import { fireEvent, render } from '@testing-library/react';
import { useCloseTooltipOnClick } from '../../src/ui/hooks/useCloseTooltipOnClick';
import { hasActiveTooltip, setActiveTooltip } from '../../src/ui/tooltipStore';
import { HoverTooltip } from '../../src/ui/components/HoverTooltip';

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

/** Carte avec un bouton à infobulle sur appui long (Jouer, Défausser, cercle de mission) */
const CardWithButton: React.FC<{ onPlay: () => void }> = ({ onPlay }) => {
  useCloseTooltipOnClick(() => setActiveTooltip(null));
  return (
    <div data-tap-tooltip
      onMouseEnter={e => setActiveTooltip({ content: 'carte', rect: e.currentTarget.getBoundingClientRect() })}>
      <button data-long-press-tooltip data-testid="play" onClick={onPlay}
        onMouseEnter={e => setActiveTooltip({ content: 'jouer', rect: e.currentTarget.getBoundingClientRect() })}>
        jouer
      </button>
    </div>
  );
};

/** Appui du doigt suivi du survol que le navigateur envoie avant le clic */
function tapWithHover(el: Element) {
  const down = new MouseEvent('pointerdown', { bubbles: true });
  Object.defineProperty(down, 'pointerType', { value: 'touch' });
  el.dispatchEvent(down);
  el.dispatchEvent(new MouseEvent('pointerup', { bubbles: true }));
  fireEvent.mouseOver(el);
  fireEvent.click(el);
}

test('un appui sur un bouton à infobulle sur appui long fait le clic sans infobulle', () => {
  const onPlay = jest.fn();
  const { getByTestId } = render(<CardWithButton onPlay={onPlay} />);
  tapWithHover(getByTestId('play'));
  expect(onPlay).toHaveBeenCalledTimes(1);
  expect(hasActiveTooltip()).toBe(false);
});

test('un appui long sur ce bouton ouvre son infobulle sans le clic', () => {
  jest.useFakeTimers();
  try {
    const onPlay = jest.fn();
    const { getByTestId } = render(<CardWithButton onPlay={onPlay} />);
    const button = getByTestId('play');
    const down = new MouseEvent('pointerdown', { bubbles: true });
    Object.defineProperty(down, 'pointerType', { value: 'touch' });
    button.dispatchEvent(down);
    jest.advanceTimersByTime(500);
    expect(hasActiveTooltip()).toBe(true);
    button.dispatchEvent(new MouseEvent('pointerup', { bubbles: true }));
    fireEvent.click(button);
    expect(onPlay).not.toHaveBeenCalled();
    expect(hasActiveTooltip()).toBe(true);
  } finally {
    jest.useRealTimers();
  }
});

test('infobulle locale (HoverTooltip tap) : un appui l\'ouvre et la laisse ouverte, un nouvel appui la referme', () => {
  const { getByTestId, container } = render(<HoverTooltip tap content="Score avant le décompte final"><span data-testid="score">76</span></HoverTooltip>);
  const score = getByTestId('score');
  tapWithHover(score);
  expect(document.querySelector('.seti-tooltip')).not.toBeNull();
  // Second appui : pas de nouveau survol (l'élément est déjà « survolé »)
  const down = new MouseEvent('pointerdown', { bubbles: true });
  Object.defineProperty(down, 'pointerType', { value: 'touch' });
  score.dispatchEvent(down);
  score.dispatchEvent(new MouseEvent('pointerup', { bubbles: true }));
  fireEvent.click(score);
  expect(document.querySelector('.seti-tooltip')).toBeNull();
  expect(container).toBeTruthy();
});
