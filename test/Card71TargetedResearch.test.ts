import { GameSession } from '../src/session/GameSession';
import { TechnologySystem } from '../src/systems/TechnologySystem';
import { TechnologyCategory } from '../src/core/types';
import { createTestGame, getPlayer } from './helpers/gameFixture';

const P1 = 'player_0';

describe('carte 71 « Recherche Ciblée » : 2 PV par technologie du type choisi', () => {
  test('régression : 3e technologie Exploration, 6 PV gagnés et écrits dans l\'historique', async () => {
    let game = await createTestGame();
    game.currentPlayerIndex = 0;
    const player = getPlayer(game, P1);
    player.credits = 10;
    // Deux technologies Exploration déjà acquises
    const exploration = game.board.technologyBoard.available.filter(t => t.type === TechnologyCategory.EXPLORATION);
    const owned = [exploration[0], exploration.find(t => TechnologySystem.stackId(t) !== TechnologySystem.stackId(exploration[0]))!];
    for (const tech of owned) game = TechnologySystem.acquireTechnology(game, P1, tech).updatedGame;
    const source = [game.decks.cards, game.decks.cardRow, ...Object.values(game.decks.roundDecks)].find(cards => cards.some(c => c.id === '71'))!;
    getPlayer(game, P1).cards.push(...source.splice(source.findIndex(c => c.id === '71'), 1));
    const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});

    const played = GameSession.dispatch(game, P1, { type: 'PLAY_CARD', cardId: '71' });
    expect(played.error).toBeUndefined();
    let after = played.game;
    // Rotation puis technologie au choix
    for (let i = 0; i < 3 && after.interaction?.type !== 'ACQUIRING_TECH'; i++) {
      after = GameSession.dispatch(after, P1, { type: 'SKIP' }).game;
    }
    expect(after.interaction?.type).toBe('ACQUIRING_TECH');
    const tech = TechnologySystem.acquirableTechs(after, P1, { categories: [TechnologyCategory.EXPLORATION] })
      .find(t => !owned.some(o => TechnologySystem.stackId(o) === TechnologySystem.stackId(t)))!;
    const scoreBefore = getPlayer(after, P1).score;
    const chosen = GameSession.dispatch(after, P1, { type: 'CHOOSE', choice: { kind: 'TECH', techId: tech.id } });
    logSpy.mockRestore();
    expect(chosen.error).toBeUndefined();

    expect(getPlayer(chosen.game, P1).score).toBe(scoreBefore + 6 + (tech.bonus.pv ?? 0));
    expect(chosen.entries.some(e => e.message.includes('6 PV'))).toBe(true);
    // La partie reçue n'est pas modifiée
    expect(getPlayer(after, P1).score).toBe(scoreBefore);
  });
});
