/** @jest-environment jsdom */
import { fireEvent, render, screen } from '@testing-library/react';
import { SetupChoiceModal } from '../../src/ui/modals/SetupChoiceModal';
import { GameSetup } from '../../src/session/GameSetup';
import { Game } from '../../src/core/types';
import * as fs from 'fs';
import * as path from 'path';
import { DataLoader } from '../../src/core/DataLoader';
import { TEST_SEED } from '../helpers/gameFixture';

async function expansionGame(): Promise<Game> {
  DataLoader.setReader(async p => fs.readFileSync(path.resolve(__dirname, '../../public', p), 'utf8'));
  return (await GameSetup.newGame([{ name: 'Ada', type: 'human' }, { name: 'HAL', type: 'robot' }], { seed: TEST_SEED, expansion: true })).game;
}

describe('SetupChoiceModal (mise en place de l\'extension)', () => {
  test('valider demande 1 agence et 2 cartes Démarrage rapide ; une 3e carte remplace la plus ancienne', async () => {
    const game = await expansionGame();
    const player = game.players[0];
    const offer = player.setupOffer!;
    const onConfirm = jest.fn();
    render(<SetupChoiceModal game={game} player={player} onConfirm={onConfirm} />);
    const validate = screen.getByText('Valider').closest('button')!;
    expect(validate.disabled).toBe(true);

    const agencyName = game.expansion!.agencies.find(a => a.id === offer.agencyIds[1])!.name;
    fireEvent.click(screen.getByText(agencyName).closest('button')!);
    const quickStarts = offer.quickStartIds.map(id => game.expansion!.quickStartCatalog.find(c => c.id === id)!);
    const button = (index: number) => screen.getByLabelText(`Carte Démarrage rapide ${quickStarts[index].id}`);
    fireEvent.click(button(0));
    fireEvent.click(button(1));
    fireEvent.click(button(2));
    expect(screen.getByText(/Démarrage rapide : 2 \/ 2/)).toBeTruthy();
    fireEvent.click(button(2));
    fireEvent.click(button(0));
    fireEvent.click(validate);
    expect(onConfirm).toHaveBeenCalledWith(offer.agencyIds[1], [quickStarts[1].id, quickStarts[0].id]);
  });
});
