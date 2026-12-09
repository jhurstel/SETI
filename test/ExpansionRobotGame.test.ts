import { GameSetup, SeatConfig } from '../src/session/GameSetup';
import { GameSession } from '../src/session/GameSession';
import { AITurn } from '../src/ai/AITurn';
import { AlienBoardType, Game, GamePhase } from '../src/core/types';
import { amoebaState } from '../src/core/amoeba';
import { arkhosState, padlocksOf } from '../src/core/arkhos';
import { mockFetchFromPublic } from './helpers/gameFixture';

/** Partie entre robots par la session (comme le serveur) : mise en place de l'extension comprise */
async function playExpansionGame(seats: SeatConfig[], seed: number, maxSteps = 4000, species?: AlienBoardType): Promise<Game> {
  const spy = mockFetchFromPublic();
  let game: Game;
  try {
    const setup = (await GameSetup.newGame(seats, { seed, expansion: true })).game;
    // Espèce imposée sur le plateau Alien de gauche (partie où elle est forcément en jeu)
    if (species) setup.board.alienBoards[0].speciesId = species;
    game = GameSession.start(setup).game;
  } finally {
    spy.mockRestore();
  }
  for (let steps = 0; steps < maxSteps && game.phase !== GamePhase.FINAL_SCORING; steps++) {
    const step = AITurn.playStep(game);
    if (step.kind === 'WAIT') throw new Error(`Robot bloqué (manche ${game.currentRound}, phase ${game.phase})`);
    const result = step.kind === 'END_TURN'
      ? GameSession.applyRobotStep(game, { kind: 'END_TURN_DONE', end: AITurn.endTurn(game) })
      : GameSession.applyRobotStep(game, step);
    if (result.error) throw new Error(result.error);
    game = result.game;
  }
  return game;
}

describe("Parties entre robots avec l'extension", () => {
  test.each([
    [2, 11], [3, 12], [4, 13],
  ])('%i robots Débutants jouent une partie complète en 4 manches (graine %i)', async (count, seed) => {
    const seats: SeatConfig[] = Array.from({ length: count }, (_, i) => ({ name: `R${i}`, type: 'robot', aiDifficulty: 'EASY' }));
    const game = await playExpansionGame(seats, seed);
    expect(game.phase).toBe(GamePhase.FINAL_SCORING);
    // 4 manches, numérotées 1 à 4
    expect(game.currentRound).toBe(4);
    expect(game.maxRounds).toBe(4);
    game.players.forEach(p => expect(p.agency).toBeDefined());
  }, 120000);

  test.each([[2, 21], [3, 22]])('%i robots Avancés (simulation des actions des agences) jouent une partie complète (graine %i)', async (count, seed) => {
    const seats: SeatConfig[] = Array.from({ length: count }, (_, i) => ({ name: `R${i}`, type: 'robot', aiDifficulty: 'MEDIUM' }));
    const game = await playExpansionGame(seats, seed);
    expect(game.phase).toBe(GamePhase.FINAL_SCORING);
    // Les robots ont utilisé au moins une action gratuite d'agence (historique non vérifié : état de la dernière manche)
    expect(game.players.every(p => p.agency)).toBe(true);
  }, 300000);

  test.each([['EASY', 31], ['MEDIUM', 32], ['EXPERT', 33]] as const)("robots %s avec l'Amibe en jeu : partie complète (graine %i)", async (level, seed) => {
    const seats: SeatConfig[] = Array.from({ length: 2 }, (_, i) => ({ name: `R${i}`, type: 'robot', aiDifficulty: level }));
    const game = await playExpansionGame(seats, seed, 4000, AlienBoardType.AMIBE);
    expect(game.phase).toBe(GamePhase.FINAL_SCORING);
    // L'Amibe a été découverte : ses organites sont sur le plateau
    if (game.board.alienBoards[0].isDiscovered) expect(amoebaState(game)!.slots.filter(Boolean)).toHaveLength(5);
  }, 600000);

  test.each([['EASY', 41], ['MEDIUM', 42], ['EXPERT', 43]] as const)("robots %s avec Arkhos en jeu : partie complète (graine %i)", async (level, seed) => {
    const seats: SeatConfig[] = Array.from({ length: 2 }, (_, i) => ({ name: `R${i}`, type: 'robot', aiDifficulty: level }));
    const game = await playExpansionGame(seats, seed, 4000, AlienBoardType.ARKHOS);
    expect(game.phase).toBe(GamePhase.FINAL_SCORING);
    // Arkhos découverte : 9 cartes Exploration en jeu, cadenas de 0 à 3
    if (game.board.alienBoards[0].isDiscovered) {
      const state = arkhosState(game)!;
      expect(state.deck.length + state.discard.length + state.aside.length).toBe(9);
      game.players.forEach(p => expect(padlocksOf(p)).toBeLessThanOrEqual(3));
    }
  }, 600000);
});

