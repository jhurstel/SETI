/** @jest-environment jsdom */
import { closeTooltipLater, setActiveTooltip } from '../src/ui/tooltipStore';

const tooltip = (label: string) => ({ content: label, rect: new DOMRect() });

describe('fermeture différée des infobulles', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => { jest.useRealTimers(); setActiveTooltip(null); });

  test('ferme l\'infobulle après le délai si aucune autre ne s\'est ouverte', () => {
    setActiveTooltip(tooltip('A'));
    const close = jest.fn();
    closeTooltipLater(close, 250);
    jest.advanceTimersByTime(250);
    expect(close).toHaveBeenCalledTimes(1);
  });

  test('ne ferme pas l\'infobulle ouverte entre-temps par un autre plateau (appui sur un autre élément)', () => {
    setActiveTooltip(tooltip('A'));
    const close = jest.fn();
    closeTooltipLater(close, 250);
    setActiveTooltip(tooltip('B'));
    jest.advanceTimersByTime(250);
    expect(close).not.toHaveBeenCalled();
  });
});
