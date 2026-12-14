/** @jest-environment jsdom */
import * as fs from 'fs';
import * as path from 'path';
import { fireEvent, render, screen } from '@testing-library/react';
import { PlayerAgency } from '../../src/ui/player/PlayerAgency';
import { PlayerActions } from '../../src/ui/player/PlayerActions';
import { GameSetup } from '../../src/session/GameSetup';
import { DataLoader } from '../../src/core/DataLoader';
import { ActionType, Game, GamePhase } from '../../src/core/types';
import { TEST_SEED } from '../helpers/gameFixture';

async function expansionGame(): Promise<Game> {
  DataLoader.setReader(async p => fs.readFileSync(path.resolve(__dirname, '../../public', p), 'utf8'));
  const { game } = await GameSetup.newGame([{ name: 'Ada', type: 'human' }, { name: 'HAL', type: 'robot' }], { seed: TEST_SEED, expansion: true });
  return { ...game, phase: GamePhase.PLAYING, currentPlayerIndex: 0 };
}

describe("PlayerAgency (agence sur le plateau du joueur)", () => {
  test("action gratuite cliquable : commande de l'agence ; utilisée, elle ne réagit plus", async () => {
    const game = await expansionGame();
    const player = { ...game.players[0], agency: { id: 'agency-3', actionUsed: false } };
    game.players[0] = player;
    const onCommand = jest.fn();
    const { rerender } = render(<PlayerAgency game={game} player={player} canAct onCommand={onCommand} />);
    fireEvent.click(screen.getByLabelText('Action gratuite de Stratus Core'));
    expect(onCommand).toHaveBeenCalledWith({ type: 'AGENCY_ACTION' });
    rerender(<PlayerAgency game={game} player={{ ...player, agency: { ...player.agency, actionUsed: true } }} canAct onCommand={onCommand} />);
    const used = screen.getByLabelText('Action gratuite de Stratus Core');
    expect(used.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(used);
    expect(onCommand).toHaveBeenCalledTimes(1);
  });

  test("tuiles Xenolab sur la 2e ligne de l'agence : la tuile active lance l'action au coût réduit, la tuile inactive ne réagit pas", async () => {
    const game = await expansionGame();
    const player = { ...game.players[0], credits: 3, probes: [], agency: { id: 'agency-9', actionUsed: false, xenolabActive: ['launch' as const] } };
    game.players[0] = player;
    const onCommand = jest.fn();
    render(<PlayerAgency game={game} player={player} canAct onCommand={onCommand} />);
    fireEvent.click(screen.getByLabelText('Lancer une sonde (tuile Xenolab)'));
    expect(onCommand).toHaveBeenCalledWith({ type: 'LAUNCH_PROBE', xenolab: true });
    // Tuile inactive (Scanner) : estompée, sans effet au clic ; la façon de la réactiver est dans son infobulle
    const scan = screen.getByLabelText('Scanner un secteur (tuile Xenolab)');
    expect(scan.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(scan);
    expect(onCommand).toHaveBeenCalledTimes(1);
    // Les hexagones des actions ne portent plus les tuiles
    const { container } = render(<PlayerActions game={game} playerId={player.id} interactionState={{ type: 'IDLE' }} isInteractiveMode={false}
      onAction={jest.fn()} onNextPlayer={jest.fn()} handleTooltipHover={jest.fn()} handleTooltipLeave={jest.fn()} />);
    expect(container.querySelector('.seti-xenolab-badge')).toBeNull();
  });

  test("agence autour des actions : coût réduit sur l'hexagone (Fenwick), capacité dans l'infobulle de l'action (Turing)", async () => {
    const game = await expansionGame();
    game.players[0] = { ...game.players[0], agency: { id: 'agency-2', actionUsed: false } };
    const hover = jest.fn();
    const { container, unmount } = render(<PlayerActions game={game} playerId={game.players[0].id} interactionState={{ type: 'IDLE' }} isInteractiveMode={false}
      onAction={jest.fn()} onNextPlayer={jest.fn()} handleTooltipHover={hover} handleTooltipLeave={jest.fn()} />);
    expect(container.querySelectorAll('.seti-action-cost-badge')).toHaveLength(1);
    unmount();
    game.players[0] = { ...game.players[0], agency: { id: 'agency-5', actionUsed: false } };
    render(<PlayerActions game={game} playerId={game.players[0].id} interactionState={{ type: 'IDLE' }} isInteractiveMode={false}
      onAction={jest.fn()} onNextPlayer={jest.fn()} handleTooltipHover={hover} handleTooltipLeave={jest.fn()} />);
    fireEvent.mouseEnter(screen.getByRole('button', { name: ActionType.RESEARCH_TECH }));
    const tooltip = render(<>{hover.mock.calls[hover.mock.calls.length - 1][1]}</>).container;
    expect(tooltip.textContent).toContain('et si');
    expect(tooltip.querySelector('.seti-board-tooltip-word.tight')?.textContent).toBe(':');
  });

  test("cadre de l'agence : son nom autour des actions, sa face en infobulle", async () => {
    const game = await expansionGame();
    const player = { ...game.players[0], agency: { id: 'agency-3', actionUsed: false } };
    render(<PlayerAgency game={game} player={player} canAct onCommand={jest.fn()}><div data-testid="actions" /></PlayerAgency>);
    expect(screen.getByText('Stratus Core').closest('.seti-agency-frame')).not.toBeNull();
    expect(screen.getByTestId('actions').closest('.seti-agency-frame')).not.toBeNull();
  });

  test("Futurespan : préparer une carte de la main (fenêtre), puis jouer la carte préparée", async () => {
    const game = await expansionGame();
    const player = { ...game.players[0], agency: { id: 'agency-10', actionUsed: false, futurespan: {} } };
    game.players[0] = player;
    const onCommand = jest.fn();
    render(<PlayerAgency game={game} player={player} canAct onCommand={onCommand} />);
    fireEvent.click(screen.getByLabelText('Préparer une carte (jeton Futurespan)'));
    // Un seul bouton en bas : « Annuler » (cercle barré) tant qu'aucune carte n'est choisie, puis « Préparer »
    expect(screen.getByRole('button', { name: /Annuler/ })).toBeTruthy();
    fireEvent.click(document.querySelectorAll('.seti-choice-card-tile')[0]);
    expect(onCommand).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /Annuler/ })).toBeNull();
    const footer = document.querySelector('.seti-choice-footer-btn')!;
    expect(footer.textContent).toContain('Préparer');
    fireEvent.click(footer);
    expect(onCommand).toHaveBeenCalledWith({ type: 'PREPARE_CARD', cardId: player.cards[0].id });
  });

  test("mission de l'agence (Cosmos) : cercle réalisable entouré, clic = recouvrir ; cercle recouvert sans clic", async () => {
    const game = await expansionGame();
    const player = { ...game.players[0], agency: { id: 'agency-6', actionUsed: false, rewardSlots: ['yellow'], triggeredSlots: [{ key: 'red', trigger: 't' }] } };
    game.players[0] = player;
    const onCommand = jest.fn();
    render(<PlayerAgency game={game} player={player} canAct onCommand={onCommand} />);
    const circles = document.querySelectorAll('.card-face-circle');
    expect(circles).toHaveLength(3);
    expect(circles[0].classList.contains('completed')).toBe(true);
    expect(circles[1].classList.contains('fulfillable')).toBe(true);
    expect(circles[2].classList.contains('fulfillable')).toBe(false);
    fireEvent.click(circles[0]);
    fireEvent.click(circles[1]);
    expect(onCommand).toHaveBeenCalledTimes(1);
    expect(onCommand).toHaveBeenCalledWith({ type: 'CLAIM_AGENCY_SLOT', slot: 'red' });
  });
});
