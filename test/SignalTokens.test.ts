import { InteractionChoices } from '../src/engine/InteractionChoices';
import { GameSession } from '../src/session/GameSession';
import { AIController } from '../src/ai/AIController';
import { ScanSystem } from '../src/systems/ScanSystem';
import { ResourceSystem } from '../src/systems/ResourceSystem';
import { DataLoader } from '../src/core/DataLoader';
import { cloneGame } from '../src/core/cloneGame';
import { Game, GamePhase, Interaction, getInteractionLabel } from '../src/core/types';
import { addImmediateEffects } from '../src/systems/PlayCardEffects';
import { createTestGame, getPlayer } from './helpers/gameFixture';

const P1 = 'player_0';
const token = (used = 0): Interaction<'USING_SIGNAL_TOKEN'> => ({ type: 'USING_SIGNAL_TOKEN', used, sequenceId: 'seq' });

describe('Jetons Signal (extension)', () => {
  let game: Game;
  beforeEach(async () => {
    game = await createTestGame();
    getPlayer(game, P1).signalTokens = 3;
  });

  test('« Jeton Signal » se lit dans une carte et se gagne par un bonus', () => {
    expect(DataLoader['parseImmediateEffects']('1 Jeton Signal + 1 Média')).toEqual([
      { type: 'GAIN', target: 'SIGNAL_TOKEN', value: 1 }, { type: 'GAIN', target: 'MEDIA', value: 1 },
    ]);
    const before = cloneGame(game);
    const res = ResourceSystem.processBonuses({ signalToken: 2 }, cloneGame(game), P1, 'test', 'seq');
    expect(getPlayer(res.updatedGame, P1).signalTokens).toBe(5);
    expect(res.logs).toContain('gagne 2 Jetons Signal');
    expect(game).toEqual(before);
    // Effet de carte, texte d'un bonus et libellé de l'interaction
    const bonuses = {};
    addImmediateEffects([{ type: 'GAIN', target: 'SIGNAL_TOKEN', value: 1 }], bonuses);
    expect(bonuses).toEqual({ signalToken: 1 });
    expect(ResourceSystem.formatBonus({ signalToken: 1 })).toEqual(['1 Jeton Signal']);
    expect(getInteractionLabel(token())).toContain('jeton Signal');
  });

  test('un jeton défausse une carte de plus de la rangée et ouvre le choix du secteur de sa couleur, puis le jeton suivant', () => {
    const before = cloneGame(game);
    const card = game.decks.cardRow[0];
    const res = InteractionChoices.spendSignalToken(game, P1, token(), card.id);
    expect(res.error).toBeUndefined();
    expect(getPlayer(res.updatedGame, P1).signalTokens).toBe(2);
    expect(res.updatedGame.decks.cardRow.map(c => c.id)).not.toContain(card.id);
    expect(res.newPendingInteractions).toEqual([expect.objectContaining({ type: 'SELECTING_SCAN_SECTOR', color: card.scanSector, cardId: card.id })]);
    expect(res.nextInteraction).toEqual(token(1));
    expect(res.historyEntries[0].message).toBe('défausse 1 Jeton Signal');
    expect(game).toEqual(before);
  });

  test('au plus 2 jetons par action Scanner, et rien sans jeton', () => {
    const second = InteractionChoices.spendSignalToken(game, P1, token(1), game.decks.cardRow[0].id);
    expect(second.error).toBeUndefined();
    expect(second.nextInteraction).toBeUndefined();
    expect(InteractionChoices.spendSignalToken(game, P1, token(2), game.decks.cardRow[0].id).error).toBe('Au plus 2 jetons Signal par action Scanner');
    getPlayer(game, P1).signalTokens = 0;
    expect(InteractionChoices.spendSignalToken(game, P1, token(), game.decks.cardRow[0].id).error).toBe("Vous n'avez pas de jeton Signal");
  });

  test('un seul jeton : pas de jeton suivant ; carte absente refusée', () => {
    getPlayer(game, P1).signalTokens = 1;
    expect(InteractionChoices.spendSignalToken(game, P1, token(), game.decks.cardRow[0].id).nextInteraction).toBeUndefined();
    expect(InteractionChoices.spendSignalToken(game, P1, token(), 'absente').error).toBe('Carte absente de la rangée');
  });

  test("l'action Scanner (ou un effet « Scan » de carte, qui en est une) propose les jetons après la carte de la rangée", () => {
    const res = ScanSystem.performScanAction(game, false, 'seq');
    const types = res.newPendingInteractions.map(i => i.type);
    expect(types.indexOf('USING_SIGNAL_TOKEN')).toBe(types.indexOf('SELECTING_SCAN_CARD') + 1);
    getPlayer(game, P1).signalTokens = 0;
    expect(ScanSystem.performScanAction(game, false, 'seq').newPendingInteractions.map(i => i.type)).not.toContain('USING_SIGNAL_TOKEN');
  });

  test('par la session : choisir une carte ou renoncer (le joueur garde ses jetons)', () => {
    game.phase = GamePhase.PLAYING;
    game.currentPlayerIndex = 0;
    game.players[1].type = 'robot';
    const started = GameSession.start(game).game;
    const pending = { ...started, interaction: token() };
    const chosen = GameSession.dispatch(pending, P1, { type: 'CHOOSE', choice: { kind: 'CARD', cardId: started.decks.cardRow[1].id } });
    expect(chosen.error).toBeUndefined();
    expect(getPlayer(chosen.game, P1).signalTokens).toBe(2);
    expect(chosen.game.interaction?.type).toBe('SELECTING_SCAN_SECTOR');
    const skipped = GameSession.dispatch(pending, P1, { type: 'SKIP' });
    expect(skipped.error).toBeUndefined();
    expect(getPlayer(skipped.game, P1).signalTokens).toBe(3);
  });

  test('robot : simule chaque carte et le renoncement ; le niveau PASS renonce', () => {
    const robot = getPlayer(game, P1);
    robot.type = 'robot';
    robot.aiDifficulty = 'EXPERT';
    const before = cloneGame(game);
    const res = AIController.bestSignalToken(game, robot, token(), 'seq');
    expect(res.updatedGame).toBeDefined();
    expect(game).toEqual(before);
    robot.aiDifficulty = 'PASS';
    expect(AIController.bestSignalToken(game, robot, token(), 'seq').updatedGame).toBe(game);
  });
});
