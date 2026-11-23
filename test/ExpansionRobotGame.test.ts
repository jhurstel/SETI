import { GameSetup, SeatConfig } from '../src/session/GameSetup';
import { GameSession } from '../src/session/GameSession';
import { AITurn } from '../src/ai/AITurn';
import { Game, GamePhase } from '../src/core/types';
import { mockFetchFromPublic } from './helpers/gameFixture';

/** Partie entre robots par la session (comme le serveur) : mise en place de l'extension comprise */
async function playExpansionGame(seats: SeatConfig[], seed: number, maxSteps = 4000): Promise<Game> {
  const spy = mockFetchFromPublic();
  let game: Game;
  try {
    game = GameSession.start((await GameSetup.newGame(seats, { seed, expansion: true })).game).game;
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
    expect(game.currentRound).toBe(5);
    game.players.forEach(p => expect(p.agency).toBeDefined());
  }, 120000);
});
