import { GameSetup, SeatConfig } from '../src/session/GameSetup';
import { GameSession } from '../src/session/GameSession';
import { AgencySystem } from '../src/systems/AgencySystem';
import { AIController } from '../src/ai/AIController';
import { cloneGame } from '../src/core/cloneGame';
import { NEUTRAL_ID } from '../src/core/expansion';
import { Game, GamePhase } from '../src/core/types';
import { getPlayer, mockFetchFromPublic, TEST_SEED } from './helpers/gameFixture';

async function newExpansionGame(seats: SeatConfig[], seed = TEST_SEED): Promise<Game> {
  const spy = mockFetchFromPublic();
  try {
    const { game } = await GameSetup.newGame(seats, { seed, expansion: true });
    return GameSession.start(game).game;
  } finally {
    spy.mockRestore();
  }
}

const HUMAN_AND_ROBOT: SeatConfig[] = [{ name: 'Alice', type: 'human' }, { name: 'HAL', type: 'robot', aiDifficulty: 'EXPERT' }];

describe("Mise en place de l'extension", () => {
  test("chacun reçoit 2 agences et 3 cartes Démarrage rapide ; les robots choisissent aussitôt, l'humain attend", async () => {
    const game = await newExpansionGame(HUMAN_AND_ROBOT);
    expect(game.phase).toBe(GamePhase.SETUP);
    game.players.forEach(p => {
      expect(p.setupOffer!.agencyIds).toHaveLength(2);
      expect(p.setupOffer!.quickStartIds).toHaveLength(3);
    });
    const offered = game.players.flatMap(p => p.setupOffer!.quickStartIds);
    expect(new Set(offered).size).toBe(6);
    expect(getPlayer(game, 'player_1').setupOffer!.chosen).toBeDefined();
    expect(getPlayer(game, 'player_0').setupOffer!.chosen).toBeUndefined();
    expect(game.interaction).toBeUndefined();
    expect(AgencySystem.playersToChoose(game).map(p => p.id)).toEqual(['player_0']);
  });

  test('à 2 joueurs : 4 cartes neutres posent leurs marqueurs avant les choix', async () => {
    const game = await newExpansionGame(HUMAN_AND_ROBOT);
    const neutralSignals = game.board.sectors.flatMap(s => s.signals).filter(s => s.markedBy === NEUTRAL_ID).length;
    const neutralOrbiters = game.board.planets.flatMap(p => p.orbiters).filter(o => o.ownerId === NEUTRAL_ID).length;
    const neutralTraces = game.board.alienBoards.flatMap(b => b.lifeTraces).filter(t => t.playerId === NEUTRAL_ID).length;
    expect(neutralSignals + neutralOrbiters + neutralTraces).toBeGreaterThan(0);
    game.board.sectors.forEach(s => expect(s.signals.filter(x => x.markedBy === NEUTRAL_ID).length).toBeLessThanOrEqual(2));
    expect(game.expansion!.quickStarts).toHaveLength(21 - 4 - 6);
  });

  test('à 3 joueurs : aucun marqueur neutre', async () => {
    const game = await newExpansionGame([...HUMAN_AND_ROBOT, { name: 'R2', type: 'robot', aiDifficulty: 'EASY' }]);
    expect(game.board.sectors.flatMap(s => s.signals).some(s => s.markedBy === NEUTRAL_ID)).toBe(false);
    expect(game.expansion!.quickStarts).toHaveLength(21 - 9);
  });

  test('choix refusés : agence ou carte non proposée, nombre de cartes, choix déjà fait, hors mise en place', async () => {
    const game = await newExpansionGame(HUMAN_AND_ROBOT);
    const offer = getPlayer(game, 'player_0').setupOffer!;
    const choose = (agencyId: string, quickStartIds: string[], g = game) => GameSession.dispatch(g, 'player_0', { type: 'SETUP_CHOICE', agencyId, quickStartIds });
    expect(choose('agency-x', offer.quickStartIds.slice(0, 2)).error).toBe('Agence non proposée');
    expect(choose(offer.agencyIds[0], offer.quickStartIds.slice(0, 1)).error).toBe('Choisissez 2 cartes Démarrage rapide');
    expect(choose(offer.agencyIds[0], [offer.quickStartIds[0], offer.quickStartIds[0]]).error).toBe('Choisissez 2 cartes Démarrage rapide');
    expect(choose(offer.agencyIds[0], [offer.quickStartIds[0], 'Q.99']).error).toBe('Carte Démarrage rapide non proposée');
    expect(GameSession.dispatch(game, 'player_1', { type: 'SETUP_CHOICE', agencyId: 'x', quickStartIds: [] }).error).toBe('Mise en place déjà choisie');
    expect(choose(offer.agencyIds[0], offer.quickStartIds.slice(0, 2), { ...game, phase: GamePhase.PLAYING }).error).toBe('La mise en place est terminée');
    const noOffer = cloneGame(game);
    delete getPlayer(noOffer, 'player_0').setupOffer;
    expect(choose(offer.agencyIds[0], offer.quickStartIds.slice(0, 2), noOffer).error).toBe("Pas de mise en place de l'extension pour ce joueur");
  });

  test("choix de l'humain : résolution dans l'ordre du tour, agence attribuée, réservations de l'agence, puis la partie commence", async () => {
    const game = await newExpansionGame(HUMAN_AND_ROBOT);
    const before = cloneGame(game);
    const offer = getPlayer(game, 'player_0').setupOffer!;
    const res = GameSession.dispatch(game, 'player_0', { type: 'SETUP_CHOICE', agencyId: offer.agencyIds[0], quickStartIds: offer.quickStartIds.slice(0, 2) });
    expect(res.error).toBeUndefined();
    expect(game).toEqual(before);
    let current = res.game;
    current.players.forEach(p => expect(p.agency).toBeDefined());
    expect(res.entries.some(e => e.message.includes("choisit l'agence"))).toBe(true);
    expect(res.entries.some(e => e.message.startsWith('utilise la carte Démarrage rapide "Q.'))).toBe(true);
    // Réservations : celles de l'agence, pour chaque joueur à son tour (robots par AITurn)
    for (let guard = 0; guard < 20 && current.phase === GamePhase.SETUP; guard++) {
      const player = current.players[current.currentPlayerIndex];
      if (player.type === 'human' && current.interaction?.type === 'RESERVING_CARD') {
        const cardIds = player.cards.slice(0, current.interaction.count).map(c => c.id);
        current = GameSession.dispatch(current, player.id, { type: 'CHOOSE', choice: { kind: 'CARDS', cardIds } }).game;
      } else {
        const { AITurn } = await import('../src/ai/AITurn');
        current = GameSession.applyRobotStep(current, AITurn.playStep(current)).game;
      }
    }
    expect(current.phase).toBe(GamePhase.PLAYING);
    current.players.forEach(p => {
      const agency = AgencySystem.agencyOf(current, p)!;
      expect(p.reservedCards).toHaveLength(agency.reservations);
      expect(p.revenueCredits).toBeGreaterThanOrEqual(agency.revenue.credits ?? 0);
    });
  });

  test("carte Démarrage rapide à revenu glissé (Q.20) : revenu augmenté et ressource gagnée aussitôt ; historique court", async () => {
    const game = await newExpansionGame(HUMAN_AND_ROBOT);
    const human = getPlayer(game, 'player_0');
    human.setupOffer = { ...human.setupOffer!, quickStartIds: ['Q.20', 'Q.16', human.setupOffer!.quickStartIds[2]] };
    const data = human.data;
    const revenueData = human.revenueData ?? 0;
    const before = cloneGame(game);
    const res = GameSession.dispatch(game, 'player_0', { type: 'SETUP_CHOICE', agencyId: human.setupOffer!.agencyIds[0], quickStartIds: ['Q.20', 'Q.16'] });
    expect(res.error).toBeUndefined();
    expect(game).toEqual(before);
    const after = getPlayer(res.game, 'player_0');
    // Revenu de l'agence choisie (tirée au hasard) + 1 Donnée glissée
    const agencyData = AgencySystem.agencyOf(res.game, after)!.revenue.data ?? 0;
    expect(after.revenueData).toBe(revenueData + agencyData + 1);
    expect(after.data).toBeGreaterThanOrEqual(data + 1);
    const entry = res.entries.find(e => e.message.startsWith('utilise la carte Démarrage rapide "Q.20"'))!;
    expect(entry.message).toContain('orbiteur autour de Neptune');
    expect(entry.message).toContain('revenu +1');
  });

  test("robot : il attend la résolution de la mise en place avant de réserver", async () => {
    const game = await newExpansionGame([{ name: 'A', type: 'human' }, { name: 'B', type: 'robot', aiDifficulty: 'EASY' }]);
    const { AITurn } = await import('../src/ai/AITurn');
    expect(AITurn.playStep({ ...game, currentPlayerIndex: 1 }).kind).toBe('WAIT');
  });

  test('robot : choix simulé parmi les combinaisons proposées ; Débutant au hasard, PASS la première', async () => {
    const game = await newExpansionGame([{ name: 'A', type: 'human' }, { name: 'B', type: 'human' }]);
    const robot = { ...getPlayer(game, 'player_0'), type: 'robot' as const, aiDifficulty: 'PASS' as const };
    const offer = robot.setupOffer!;
    expect(AIController.bestSetupChoice(game, robot)).toEqual({ agencyId: offer.agencyIds[0], quickStartIds: offer.quickStartIds.slice(0, 2) });
    const easy = AIController.bestSetupChoice(game, { ...robot, aiDifficulty: 'EASY' });
    expect(offer.agencyIds).toContain(easy.agencyId);
    const expert = AIController.bestSetupChoice(game, { ...robot, aiDifficulty: 'EXPERT' });
    expect(AgencySystem.canChooseSetup(game, robot.id, expert.agencyId, expert.quickStartIds).canChoose).toBe(true);
  });
});
