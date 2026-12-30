import { isCommand } from '../src/session/commandCheck';
import { GameRoom } from '../src/session/GameRoom';
import { GameSession } from '../src/session/GameSession';
import { Command } from '../src/session/commands';
import { InteractionChoices } from '../src/engine/InteractionChoices';
import { GlyphSymbol, LifeTraceLocation, LifeTraceType } from '../src/core/types';
import { createTestGame, mockFetchFromPublic, TEST_SEED } from './helpers/gameFixture';

describe('forme des commandes reçues', () => {
  test('commandes bien formées', () => {
    const commands: Command[] = [
      { type: 'LAUNCH_PROBE' }, { type: 'SCAN', sectorId: 's1', xenolab: true }, { type: 'PASS', cardsToKeep: ['1', '2'] },
      { type: 'MOVE_PROBE', probeId: 'p', disk: 'A', sector: 8 }, { type: 'LAND', planetId: 'mars', slotIndex: 0 },
      { type: 'TRADE', spend: 'card', gain: 'credit', cardIds: ['1', '2'] }, { type: 'AGENCY_ACTION', params: { techId: 't' } },
      { type: 'DECIPHER_GLYPH', symbol: GlyphSymbol.LUNE, slotIndex: 2 },
      { type: 'CHOOSE', choice: { kind: 'LIFE_TRACE', boardIndex: 0, color: LifeTraceType.RED, slotType: LifeTraceLocation.TRIANGLE } },
      { type: 'CHOOSE', choice: { kind: 'CARD' } }, { type: 'CHOOSE', choice: { kind: 'ACCEPT', accepted: false } }, { type: 'END_TURN' },
    ];
    commands.forEach(command => expect([command.type, isCommand(JSON.parse(JSON.stringify(command)))]).toEqual([command.type, true]));
  });

  test('commandes mal formées', () => {
    [
      null, 'END_TURN', [], {}, { type: 'INCONNUE' }, { type: 'toString' }, { type: 'PASS' }, { type: 'PASS', cardsToKeep: 'abc' },
      { type: 'PASS', cardsToKeep: [1] }, { type: 'MOVE_PROBE', probeId: 'p', disk: 'Z', sector: 1 }, { type: 'MOVE_PROBE', probeId: 'p', disk: 'A', sector: 9 },
      { type: 'PLAY_CARD', cardId: 'x'.repeat(201) }, { type: 'AGENCY_ACTION', params: [] }, { type: 'CHOOSE' }, { type: 'CHOOSE', choice: { kind: 'constructor' } },
      { type: 'CHOOSE', choice: { kind: 'MENU', index: 'a' } }, { type: 'SETUP_CHOICE', agencyId: 'a' },
    ].forEach(value => expect([value, isCommand(value)]).toEqual([value, false]));
  });

  test('la salle refuse une commande mal formée sans changer la partie', async () => {
    const spy = mockFetchFromPublic();
    try {
      const room = GameRoom.create('ABCDE', 'Alice', 'tok', [{ type: 'human' }, { type: 'robot' }], ['HAL'], 0);
      await room.start(TEST_SEED);
      const before = room.game;
      expect(room.command('tok', { type: 'CHOOSE' } as Command)).toEqual({ error: 'Commande invalide', notifications: [] });
      expect(room.game).toBe(before);
    } finally {
      spy.mockRestore();
    }
  });

  test('erreur de programmation : le joueur ne voit pas son texte technique', async () => {
    const game = { ...await createTestGame(), interaction: { type: 'ACQUIRING_CARD' as const, count: 1 } };
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const broken = jest.spyOn(InteractionChoices, 'acquireCard').mockImplementation(() => { throw new TypeError('Cannot read properties of undefined'); });
    try {
      const res = GameSession.dispatch(game, 'player_0', { type: 'CHOOSE', choice: { kind: 'CARD' } });
      expect(res.error).toBe('Action impossible (erreur interne du jeu)');
      expect(res.game).toBe(game);
      expect(errorSpy).toHaveBeenCalled();
    } finally {
      broken.mockRestore();
      errorSpy.mockRestore();
    }
  });
});
