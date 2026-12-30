import { historyKind, isSeparator, roundNumber } from '../src/core/historyKind';
import { historyTimeline } from '../src/core/historyTimeline';
import { deserializeGame, serializeGame } from '../src/core/GamePersistence';
import { findTurnUndoPoint } from '../src/core/TurnUndo';
import { HistoryEntry } from '../src/core/types';
import { TurnManager } from '../src/engine/TurnManager';
import { createTestGame } from './helpers/gameFixture';

const A = 'player_0';

describe('nature des lignes d\'historique', () => {
  test('anciennes lignes, sans `kind` : lue dans leur texte', () => {
    const kind = (message: string) => historyKind({ message });
    expect(kind('--- Tour de Alice ---')).toBe('turn');
    expect(kind('--- Manche 2 / 5 ---')).toBe('round');
    expect(kind('--- FIN DE LA MANCHE 2 ---')).toBe('roundEnd');
    expect(kind('--- DÉCOMPTE FINAL ---')).toBe('finalScoring');
    expect(kind('--- DÉBUT DE LA PARTIE ---')).toBe('note');
    expect(kind('lance une sonde')).toBeUndefined();
    expect(roundNumber({ message: '--- Manche 2 / 5 ---' })).toBe(2);
    expect(isSeparator({ message: 'découvre', kind: 'discovery' })).toBe(false);
  });

  test('textes reformulés : manches, tours, annulation et sauvegarde fonctionnent encore', async () => {
    const game = await createTestGame();
    const log: HistoryEntry[] = [
      { message: 'Round 3', kind: 'round', round: 3, playerId: '' },
      { message: 'Au tour d\'Alice', kind: 'turn', playerId: A },
      { message: 'lance une sonde', playerId: A, sequenceId: 's', mainAction: true, previousState: game },
      { message: 'La manche est finie', kind: 'roundEnd', playerId: '' },
    ];
    expect(findTurnUndoPoint(log, A)).toEqual({ state: game, keepCount: 2 });
    const reread = deserializeGame(JSON.stringify(serializeGame(game, log))).historyLog;
    expect(reread.map(e => [e.kind, e.round])).toEqual(log.map(e => [e.kind, e.round]));
    expect(historyTimeline(reread)).toEqual([
      { round: 3, entryIndex: 0, complete: true, turns: [expect.objectContaining({ playerId: A, entryIndex: 1, action: 'lance une sonde' })] },
    ]);
  });

  test('le moteur marque tous ses séparateurs', async () => {
    const game = await createTestGame();
    const passed = { ...game, players: game.players.map(p => ({ ...p, hasPassed: true })) };
    const separators = [...TurnManager.advance(game).historyEntries, ...TurnManager.advance(passed).historyEntries].filter(e => e.message.startsWith('---'));
    expect(separators.length).toBeGreaterThanOrEqual(4);
    separators.forEach(e => expect(e.kind).toBeDefined());
    expect(separators.find(e => e.kind === 'round')!.round).toBe(game.currentRound + 1);
  });
});
