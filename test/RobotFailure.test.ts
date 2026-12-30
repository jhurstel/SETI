import { computeEndTurn, computeStep } from '../src/ai/robotCompute';
import { AITurn } from '../src/ai/AITurn';
import { cloneGame } from '../src/core/cloneGame';
import { Game, GamePhase } from '../src/core/types';
import { TurnManager } from '../src/engine/TurnManager';
import { PassAction } from '../src/actions/PassAction';
import { GameRoom } from '../src/session/GameRoom';
import { GameSession } from '../src/session/GameSession';
import { createTestGame, getPlayer, mockFetchFromPublic, TEST_SEED } from './helpers/gameFixture';

const ROBOT = 'player_1';
const fail = () => { throw new Error('panne'); };

describe('robot en erreur : son tour se termine, la partie continue', () => {
  let game: Game;
  let errorSpy: jest.SpyInstance;

  beforeEach(async () => {
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    game = cloneGame(await createTestGame());
    game.phase = GamePhase.PLAYING;
    game.currentPlayerIndex = 1;
    game.interaction = undefined;
    game.pendingInteractions = [];
    getPlayer(game, ROBOT).type = 'robot';
  });
  afterEach(() => { jest.restoreAllMocks(); });

  test('étape impossible à calculer : le robot passe', () => {
    const before = structuredClone(game);
    jest.spyOn(AITurn, 'playStep').mockImplementation(fail);
    const { step, rngState } = computeStep(game);
    expect(step).toEqual({ kind: 'FAILED' });
    const res = GameSession.applyRobotStep(game, step, rngState);
    expect(res.error).toBeUndefined();
    expect(getPlayer(res.game, ROBOT).hasPassed).toBe(true);
    expect(res.game.currentPlayerIndex).not.toBe(1);
    expect(res.entries.some(e => e.message.includes('passe son tour'))).toBe(true);
    expect(errorSpy).toHaveBeenCalled();
    expect(game).toEqual(before);
  });

  test('étape refusée par la session : le robot passe au lieu de bloquer la partie', () => {
    const res = GameSession.applyRobotStep(game, { kind: 'PASS', cardsToKeep: ['inconnue'] });
    expect(res.error).toBeUndefined();
    expect(getPlayer(res.game, ROBOT).hasPassed).toBe(true);
  });

  test('passe en erreur aussi : joueur suivant, le robot a passé pour la manche', () => {
    jest.spyOn(PassAction.prototype, 'execute').mockImplementation(fail);
    const res = GameSession.applyRobotStep(game, { kind: 'FAILED' });
    expect(res.error).toBeUndefined();
    expect(getPlayer(res.game, ROBOT).hasPassed).toBe(true);
    expect(res.game.currentPlayerIndex).not.toBe(1);
    expect(getPlayer(game, ROBOT).hasPassed).toBe(false);
  });

  test('action principale déjà faite : son tour se termine sans passer pour la manche', () => {
    getPlayer(game, ROBOT).hasPerformedMainAction = true;
    const res = GameSession.applyRobotStep(game, { kind: 'FAILED' });
    expect(res.error).toBeUndefined();
    expect(getPlayer(res.game, ROBOT).hasPassed).toBe(false);
    expect(res.game.currentPlayerIndex).not.toBe(1);
  });

  test('mise en place : le robot est sauté, sans passer pour la première manche', () => {
    game.phase = GamePhase.SETUP;
    game.firstPlayerIndex = 1;
    const before = structuredClone(game);
    const res = GameSession.applyRobotStep(game, { kind: 'FAILED' });
    expect(res.error).toBeUndefined();
    expect(res.game.currentPlayerIndex).not.toBe(1);
    expect(res.game.phase).toBe(GamePhase.SETUP);
    expect(getPlayer(res.game, ROBOT).hasPassed).toBe(false);
    expect(getPlayer(res.game, ROBOT).cards).toHaveLength(getPlayer(game, ROBOT).cards.length);
    expect(res.entries).toEqual([]);
    expect(game).toEqual(before);
  });

  test('rien ne marche : l\'erreur est rendue et la partie inchangée', () => {
    jest.spyOn(TurnManager, 'advance').mockImplementation(fail);
    jest.spyOn(PassAction.prototype, 'execute').mockImplementation(fail);
    const res = GameSession.applyRobotStep(game, { kind: 'FAILED' });
    expect(res.error).toBe('panne');
    expect(res.game).toBe(game);
  });

  test('fin de tour impossible à calculer : joueur suivant, sans les paliers', () => {
    jest.spyOn(AITurn, 'endTurn').mockImplementation(fail);
    const { end, rngState } = computeEndTurn(game);
    const res = GameSession.applyRobotStep(game, { kind: 'END_TURN_DONE', end }, rngState);
    expect(res.error).toBeUndefined();
    expect(res.game.currentPlayerIndex).not.toBe(1);
    expect(res.entries.some(e => e.message.startsWith('--- Tour de'))).toBe(true);
  });
});

describe('GameRoom : lancement et robot en panne', () => {
  test('deux lancements en même temps : une seule partie, un seul historique', async () => {
    const fetchSpy = mockFetchFromPublic();
    try {
      const make = () => GameRoom.create('ABCDE', 'Alice', 'tok', [{ type: 'human' }, { type: 'robot' }], ['HAL'], 0);
      const single = make();
      await single.start(TEST_SEED);
      const room = make();
      await Promise.all([room.start(TEST_SEED), room.start(TEST_SEED + 1)]);
      expect(room.log.map(e => e.message)).toEqual(single.log.map(e => e.message));
      expect(room.game!.seed).toBe(TEST_SEED);
      // Pas au robot de jouer : rien à forcer
      expect(room.forceRobotTurn()).toEqual({ played: false, notifications: [] });
      room.game = { ...room.game!, currentPlayerIndex: 1, interaction: undefined, pendingInteractions: [] };
      expect(room.forceRobotTurn().played).toBe(true);
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
