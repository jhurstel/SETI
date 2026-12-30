/** @jest-environment jsdom */
import { fireEvent, render } from '@testing-library/react';
import { SecurityDeactivationModal } from '../../src/ui/modals/GameModals';
import { ArkhosBoard, ExplorationCardLarge } from '../../src/ui/components/ArkhosBoard';
import { Game, LifeTraceType, Player } from '../../src/core/types';
import { makeCard } from '../helpers/gameFixture';

const security = [makeCard('ET.76', { name: 'Scan Extérieur' }), makeCard('ET.84', { name: 'Entrée en Force' })];
const player = { id: 'p1', name: 'A', arkhosSecurity: security } as unknown as Player;
const game = { players: [player], currentPlayerIndex: 0 } as unknown as Game;
const tiles = (container: HTMLElement) => [...container.ownerDocument.querySelectorAll<HTMLButtonElement>('.seti-choice-option')];

describe('Arkhos : affichage', () => {
  test('fenêtre de désactivation : la carte de la couleur, accepter ou laisser la carte active', () => {
    const onChoice = jest.fn();
    const { container } = render(<SecurityDeactivationModal game={game} interaction={{ type: 'DEACTIVATING_SECURITY', color: LifeTraceType.RED, playerId: 'p1' }} onChoice={onChoice} />);
    const all = tiles(container);
    expect(all).toHaveLength(2);
    // Tuile : cadenas après désactivation ; le nom de la carte est dans son infobulle
    expect(all[0].textContent).toBe('2');
    // Cadenas ouvert : anse décrochée
    expect(all[0].querySelector('.seti-padlock path')?.getAttribute('d')).toContain('V4');
    expect(all[0].querySelector('.seti-padlock path')?.getAttribute('d')).not.toContain('V7');
    expect(container.ownerDocument.body.textContent).toContain('excédentaire rouge');
    fireEvent.click(all[0]);
    fireEvent.click(all[1]);
    expect(onChoice.mock.calls).toEqual([[true], [false]]);
  });

  test('paquet Exploration : nombre de cartes ; défausse : dernière carte révélée', () => {
    const card = { id: 'EXP.3', minor: { pv: 1 }, major: { scan: 1 } };
    const { container, rerender } = render(<ArkhosBoard state={{ deck: [card, card], discard: [], aside: [] }} />);
    expect(container.querySelector('.seti-deck-pile-count')?.textContent).toBe('2');
    expect(container.querySelector('.seti-arkhos-discard.empty')).not.toBeNull();
    rerender(<ArkhosBoard state={{ deck: [], discard: [card], aside: [] }} />);
    expect(container.querySelector('.seti-arkhos-discard.empty')).toBeNull();
    // Dernière carte révélée en vraie carte, sur la pile de la défausse
    expect(container.querySelector('.seti-arkhos-discard .seti-exploration-large-number')?.textContent).toBe('3');
  });

  test("carte Exploration de la documentation : mineure en haut, majeure en bas, chacune derrière son chevron ; numéro seul", () => {
    const card = { id: 'EXP.3', minor: { pv: 1 }, major: { scan: 1 } };
    const { container } = render(<ExplorationCardLarge card={card} />);
    expect(container.querySelectorAll('.seti-exploration-large-band')).toHaveLength(2);
    expect(container.querySelectorAll('.seti-exploration-chevron')).toHaveLength(2);
    expect(container.querySelector('.seti-exploration-large-number')?.textContent).toBe('3');
  });
});
