/** @jest-environment jsdom */
import { render } from '@testing-library/react';
import { Tooltip } from '../../src/ui/Tooltip';

const rect = (left: number, top: number, width: number, height: number) =>
  ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => '' }) as DOMRect;

/** Position d'une infobulle de 240 × 340 sur un écran donné */
function place(viewport: [number, number], target: DOMRect, avoid?: DOMRect) {
  Object.assign(window, { innerWidth: viewport[0], innerHeight: viewport[1] });
  jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(rect(0, 0, 240, 340));
  render(<Tooltip content="carte" targetRect={target} avoid={avoid} />);
  const { left, top } = document.querySelector<HTMLElement>('.seti-tooltip')!.style;
  return { left: parseFloat(left), top: parseFloat(top) };
}

describe("infobulle d'une carte dans une fenêtre de choix", () => {
  afterEach(() => { jest.restoreAllMocks(); });
  const modal = rect(400, 250, 700, 400);

  test('à côté de la fenêtre, du côté de la carte', () => {
    expect(place([1500, 900], rect(900, 380, 120, 168), modal)).toEqual({ left: 1108, top: 380 });
  });

  test('carte de gauche : à gauche de la fenêtre', () => {
    expect(place([1500, 900], rect(420, 380, 120, 168), modal)).toEqual({ left: 152, top: 380 });
  });

  test("fenêtre trop large : à côté de la carte, sans remonter sur la consigne", () => {
    expect(place([1000, 800], rect(420, 380, 120, 168), rect(50, 250, 900, 400))).toEqual({ left: 548, top: 380 });
  });

  test('téléphone, sans place sur les côtés : au-dessus de la carte, comme les autres infobulles', () => {
    expect(place([390, 800], rect(130, 450, 120, 168), rect(10, 250, 370, 400))).toEqual({ left: 70, top: 102 });
  });
});
