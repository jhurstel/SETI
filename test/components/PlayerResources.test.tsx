/** @jest-environment jsdom */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { PlayerResources } from '../../src/ui/player/PlayerResources';
import * as fs from 'fs';
import * as path from 'path';
import { GameSetup } from '../../src/session/GameSetup';
import { DataLoader } from '../../src/core/DataLoader';
import { Bonus, Player, QuickStartCard, RevenueType } from '../../src/core/types';
import { TEST_SEED } from '../helpers/gameFixture';

/** Joueur d'une vraie partie (cartes lues sur disque : pas de fetch sous jsdom) */
async function testPlayer(): Promise<Player> {
  DataLoader.setReader(async p => fs.readFileSync(path.resolve(__dirname, '../../public', p), 'utf8'));
  const { game } = await GameSetup.newGame([{ name: 'Ada', type: 'human' }, { name: 'HAL', type: 'robot' }], { seed: TEST_SEED });
  return game.players[0];
}

/** Tuile des revenus survolée : contenu de son infobulle, rendu à part */
async function revenueTooltip(player: Player, expansion: boolean, startRevenue: Bonus, tuckedQuickStarts: QuickStartCard[] = []): Promise<HTMLElement> {
  let content: React.ReactNode = null;
  render(<PlayerResources player={player} expansion={expansion} startRevenue={startRevenue} tuckedQuickStarts={tuckedQuickStarts} handCount={0} isRobot={false} isCurrentTurn
    isInteractiveMode={false} onDirectTradeAction={() => {}} onTradeCardAction={() => {}} onBuyCardAction={() => {}}
    setActiveTooltip={() => {}} showInteractiveTooltip={(_e, node) => { content = node; }} scheduleTooltipClose={() => {}} />);
  fireEvent.mouseEnter(screen.getByLabelText('Revenus'));
  return render(<>{content}</>).container;
}

/** Nombre de cartes réservées affiché sur la tuile */
const screenTile = () => screen.getByLabelText('Revenus').querySelector('.seti-revenue-count')!;

describe('tuile des revenus du plateau joueur', () => {
  test("extension : revenus de l'agence, puis ceux des cartes réservées (plusieurs réservations du même type)", async () => {
    // Agence à 2 Crédits, 1 Énergie, 1 Carte, 1 Donnée de revenus ; 2 cartes à revenu Crédit et 1 à revenu Donnée réservées
    const player: Player = { ...(await testPlayer()), revenueCredits: 4, revenueEnergy: 1, revenueCards: 1, revenueData: 2, revenueMedia: 0, reservedCards: [] };
    const tooltip = await revenueTooltip(player, true, { credits: 2, energy: 1, card: 1, data: 1 });
    expect(tooltip.textContent).toContain("2 de l'agence + 2 réservés");
    expect(tooltip.textContent).toContain("1 de l'agence + 1 réservé");
    expect(tooltip.textContent).not.toContain('de départ');
  });

  test('extension : une carte Démarrage rapide à revenu compte avec les cartes réservées', async () => {
    const tucked: QuickStartCard = { id: 'Q.20', name: '1 Orbiteur Neptune', top: { orbiter: 'neptune' }, bottom: {}, revenueTuck: RevenueType.DATA };
    const player: Player = { ...(await testPlayer()), revenueData: 2, reservedCards: [] };
    const tooltip = await revenueTooltip(player, true, { data: 1 }, [tucked]);
    expect(tooltip.textContent).toContain('Cartes réservées (1)');
    expect(tooltip.textContent).toContain('Démarrage rapide "Q.20"');
    expect(screenTile().textContent).toContain('1');
  });

  test('jeu de base : revenus de la carte Revenus de départ', async () => {
    const player: Player = { ...(await testPlayer()), revenueCredits: 4 };
    const tooltip = await revenueTooltip(player, false, { credits: 3, energy: 1, card: 1 });
    expect(tooltip.textContent).toContain('3 de départ + 1 réservé');
  });
});
