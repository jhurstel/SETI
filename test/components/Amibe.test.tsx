/** @jest-environment jsdom */
import { fireEvent, render, screen } from '@testing-library/react';
import { AmoebaMarkerModal, OrganelleChoiceModal } from '../../src/ui/modals/GameModals';
import { AmoebaBoard } from '../../src/ui/components/AmoebaBoard';
import { AlienBoardType, Game, LifeTraceLocation, LifeTraceType, Organelle } from '../../src/core/types';

const slots = (placed: Record<number, Organelle['bonus']>): (Organelle | null)[] =>
  Array.from({ length: 9 }, (_, slot) => (placed[slot] ? { id: `o${slot}`, bonus: placed[slot] } : null));

describe('Amibe : plateau des organites et choix d\'un organite', () => {
  test("fenêtre de choix : un organite par option, avec son bonus ; un clic envoie l'indice", () => {
    const game = { species: [{ name: AlienBoardType.AMIBE, amoeba: { slots: slots({ 0: { pv: 2 }, 1: { media: 1 } }) } }] } as unknown as Game;
    const onChoice = jest.fn();
    const { container } = render(<OrganelleChoiceModal game={game} interaction={{ type: 'CHOOSING_ORGANELLE', color: LifeTraceType.YELLOW, organelleIds: ['o0', 'o1'] }} onChoice={onChoice} />);
    expect(screen.getByText(/section jaune : vous gagnez son bonus/)).toBeTruthy();
    const options = container.querySelectorAll('.seti-choice-option');
    expect(options).toHaveLength(2);
    expect(options[1].querySelectorAll('.seti-organelle-token')).toHaveLength(1);
    fireEvent.click(options[1]);
    expect(onChoice).toHaveBeenCalledWith(1);
  });

  test('plateau : 9 emplacements, organites dessinés là où ils sont', () => {
    const { container } = render(<AmoebaBoard state={{ slots: slots({ 4: { pv: 4 }, 7: { data: 1 } }) }} />);
    expect(container.querySelectorAll('.seti-amoeba-slot')).toHaveLength(9);
    expect(container.querySelectorAll('.seti-organelle-token')).toHaveLength(2);
    expect(container.querySelectorAll('.seti-amoeba-arrow')).toHaveLength(9);
  });

  test("retrait d'un marqueur (ET.74) : une option par marqueur, avec les organites de sa section", () => {
    const game = {
      species: [{ name: AlienBoardType.AMIBE, amoeba: { slots: slots({ 4: { pv: 4 }, 5: { media: 1 }, 7: { data: 1 } }) } }],
      board: { alienBoards: [{ speciesId: AlienBoardType.AMIBE, lifeTraces: [
        { id: 't1', type: LifeTraceType.RED, playerId: 'p', location: LifeTraceLocation.SPECIES, slotIndex: 0 },
        { id: 't2', type: LifeTraceType.BLUE, playerId: 'p', location: LifeTraceLocation.SPECIES, slotIndex: 1 },
      ] }] },
    } as unknown as Game;
    const onChoice = jest.fn();
    const { container } = render(<AmoebaMarkerModal game={game} interaction={{ type: 'REMOVING_AMOEBA_MARKER', traceIds: ['t1', 't2'] }} onChoice={onChoice} />);
    const options = container.querySelectorAll('.seti-choice-option');
    expect(options).toHaveLength(2);
    expect(options[0].querySelectorAll('.seti-organelle-token')).toHaveLength(2);
    expect(options[1].querySelectorAll('.seti-organelle-token')).toHaveLength(1);
    fireEvent.click(options[1]);
    expect(onChoice).toHaveBeenCalledWith(1);
    expect(screen.getByText(/sa case redevient libre/)).toBeTruthy();
  });
});

