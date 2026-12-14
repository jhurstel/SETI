import { findHistoryCard } from '../src/ui/historyCards';
import { createTestGame, getPlayer } from './helpers/gameFixture';
import { cloneGame } from '../src/core/cloneGame';

describe('Carte citée par l\'historique (findHistoryCard)', () => {
  test('retrouve une carte de la main, de la rangée, et la carte préparée par Futurespan (hors de la main)', async () => {
    const game = await createTestGame();
    const player = getPlayer(game, game.players[0].id);
    expect(findHistoryCard(game, player.cards[0].name)).toBe(player.cards[0]);
    expect(findHistoryCard(game, game.decks.cardRow[0].name)).toBe(game.decks.cardRow[0]);
    const prepared = cloneGame(game);
    const card = { ...game.decks.cards[0], name: 'Carte préparée' };
    getPlayer(prepared, player.id).agency = { id: 'agency-10', actionUsed: false, futurespan: { position: 20, card } };
    expect(findHistoryCard(prepared, 'Carte préparée')).toBe(card);
    expect(findHistoryCard(game, 'Carte inconnue')).toBeUndefined();
  });
});
