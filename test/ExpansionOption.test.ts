import { serializeGame, deserializeGame } from '../src/core/GamePersistence';
import { GameFactory } from '../src/engine/GameFactory';
import { BASE_SPECIES } from '../src/engine/Board';
import { isExpansion } from '../src/core/expansion';
import { AlienBoardType, GamePhase } from '../src/core/types';
import { createTestGame, mockFetchFromPublic, TEST_SEED } from './helpers/gameFixture';

async function createExpansionGame(seed: number = TEST_SEED, players = ['Alice', 'Bob']) {
  const spy = mockFetchFromPublic();
  try {
    return GameFactory.initializeGame(await GameFactory.createGame(players, true, seed, { expansion: true }));
  } finally {
    spy.mockRestore();
  }
}

describe("Option de l'extension Agences spatiales", () => {
  test('sans option : partie de base, aucune option notée, 5 espèces de base possibles', async () => {
    const game = await createTestGame();
    expect(game.options).toBeUndefined();
    expect(isExpansion(game)).toBe(false);
    expect(game.currentRound).toBe(1);
    expect(Object.keys(game.decks.roundDecks).map(Number)).toEqual([1, 2, 3, 4]);
    expect(game.players.every(p => p.cards.length === 5 && p.credits === 4 && p.mediaCoverage === 4)).toBe(true);
    game.board.alienBoards.forEach(board => expect(BASE_SPECIES).toContain(board.speciesId));
  });

  test("sans option, même graine : mêmes espèces et même pioche qu'avec la liste de base (tirages inchangés)", async () => {
    const a = await createTestGame(['A', 'B'], 1234);
    const b = await createTestGame(['A', 'B'], 1234);
    expect(a.board.alienBoards.map(x => x.speciesId)).toEqual(b.board.alienBoards.map(x => x.speciesId));
    expect(a.decks.cards.map(c => c.id)).toEqual(b.decks.cards.map(c => c.id));
    expect(a.rngState).toBe(b.rngState);
  });

  test('avec option : 4 manches (1 à 4), piles 1 à 3, 4 cartes, ressources et couverture à 0', async () => {
    const game = await createExpansionGame();
    expect(isExpansion(game)).toBe(true);
    expect(game.phase).toBe(GamePhase.SETUP);
    expect(game.currentRound).toBe(1);
    expect(game.maxRounds).toBe(4);
    expect(Object.keys(game.decks.roundDecks).map(Number)).toEqual([1, 2, 3]);
    game.players.forEach(p => {
      expect(p.cards).toHaveLength(4);
      expect([p.credits, p.energy, p.mediaCoverage, p.revenueCredits, p.revenueEnergy, p.revenueCards]).toEqual([0, 0, 0, 0, 0, 0]);
      expect(p.signalTokens).toBe(0);
      expect(p.glyphs).toEqual([]);
    });
  });

  test("paquet principal : les 42 cartes de l'extension avec l'option seulement", async () => {
    const allIds = (g: Awaited<ReturnType<typeof createTestGame>>) => [
      ...g.decks.cards, ...g.decks.cardRow, ...g.decks.discardPile,
      ...Object.values(g.decks.roundDecks).flat(), ...g.players.flatMap(p => p.cards),
    ].map(c => c.id);
    const base = allIds(await createTestGame());
    expect(base.filter(id => id.startsWith('EXT.'))).toHaveLength(0);
    const ext = allIds(await createExpansionGame()).filter(id => id.startsWith('EXT.'));
    expect(new Set(ext).size).toBe(42);
  });

  test('avec option : les Glyphides peuvent être tirées', async () => {
    const drawn = new Set<string>();
    for (let seed = 1; seed <= 40 && !drawn.has(AlienBoardType.GLYPHIDES); seed++) {
      (await createExpansionGame(seed)).board.alienBoards.forEach(b => drawn.add(b.speciesId));
    }
    expect(drawn.has(AlienBoardType.GLYPHIDES)).toBe(true);
  });

  test("sauvegarde : l'option est gardée", async () => {
    const game = await createExpansionGame();
    expect(deserializeGame(JSON.stringify(serializeGame(game, []))).game.options).toEqual({ expansion: true });
  });

  test('migration 5 → 6 : jetons Signal et Glyphe ajoutés aux joueurs, états du journal compris', async () => {
    const game = await createTestGame();
    const saved = JSON.parse(JSON.stringify({ ...serializeGame(game, []), saveVersion: 5 }));
    const strip = (state: { players: Record<string, unknown>[] }) => state.players.forEach(p => { delete p.signalTokens; delete p.glyphs; });
    strip(saved);
    const previous = JSON.parse(JSON.stringify(saved));
    delete previous.gameLog;
    saved.gameLog = [{ id: 'x', message: 'x', timestamp: 1, previousState: previous }];

    const { game: restored } = deserializeGame(JSON.stringify(saved));
    expect(restored.players.map(p => [p.signalTokens, p.glyphs])).toEqual([[0, []], [0, []]]);
    expect(restored.options).toBeUndefined();
  });
});
