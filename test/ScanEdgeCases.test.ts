import { ScanSystem } from '../src/systems/ScanSystem';
import { createRotationState, getObjectPosition } from '../src/core/SolarSystemPosition';
import { Game, GamePhase, Mission, SectorType } from '../src/core/types';
import { GameSession } from '../src/session/GameSession';
import { createTestGame, getPlayer } from './helpers/gameFixture';

const P1 = 'player_0';
const P2 = 'player_1';

/** Mission « déclenchable » du joueur, avec son buff permanent */
function addTriggeredMission(game: Game, buffType: string): void {
  const player = getPlayer(game, P1);
  player.missions.push({ id: 'm', cardId: 'c', name: 'Mission test', description: '', ownerId: P1, requirements: [{ id: 'r', type: buffType, value: `${buffType}:pv:1` }], completedRequirementIds: [], fulfillableRequirementIds: [], completed: false } as Mission);
  player.permanentBuffs.push({ type: buffType, value: `${buffType}:pv:1`, id: 'r', source: 'Mission test' });
}

describe('Scan et couverture de secteur : cas limites', () => {
  let game: Game;

  beforeEach(async () => {
    game = await createTestGame();
    game.currentPlayerIndex = 0;
  });

  /** Marque tous les signaux d'un secteur : les premiers pour P1, `others` derniers pour P2 */
  const fill = (sectorIndex: number, others = 0) => {
    const sector = game.board.sectors[sectorIndex];
    sector.signals.forEach((s, i) => Object.assign(s, { marked: true, markedBy: i >= sector.signals.length - others ? P2 : P1 }));
    return sector;
  };

  test('refus : joueur inconnu, scan sans crédits, secteur inconnu', () => {
    expect(() => ScanSystem.canScanSector(game, 'inconnu')).toThrow('Joueur introuvable');
    getPlayer(game, P1).credits = 0;
    expect(() => ScanSystem.scanSector(game, P1, game.board.sectors[0].id)).toThrow();
    expect(ScanSystem.scanSector(game, P1, 'inconnu', false).logs).toEqual([]);
  });

  test('couverture sans secteur ou sans signal : rien', () => {
    const sector = game.board.sectors[0];
    expect(ScanSystem.coverSector(game, P1, 'inconnu').logs).toEqual([]);
    expect(ScanSystem.coverSector(game, P1, sector.id).logs).toEqual([]);
  });

  test('couverture : chaque joueur présent gagne 1 Média, le gagnant le bonus de sa carte (consommé)', () => {
    const sector = fill(0, 1);
    game.players.forEach(p => { p.mediaCoverage = 0; });
    getPlayer(game, P1).activeBuffs.push(
      { type: 'BONUS_IF_COVERED', target: 'energy', value: 1, source: 'Carte 45' },
      { type: 'BONUS_IF_COVERED', target: 'draw', value: 1, source: 'Carte 46' },
      { type: 'BONUS_IF_COVERED', target: 'data', value: 2, source: 'Carte 47' },
    );
    const before = JSON.stringify(game);

    const res = ScanSystem.coverSector(game, P1, sector.id);

    expect(res.winnerId).toBe(P1);
    expect(res.bonuses).toEqual(expect.objectContaining({ energy: 1, card: 1, data: 2 }));
    expect(res.updatedGame.players.map(p => p.mediaCoverage)).toEqual([1, 1]);
    expect(res.sharedLogs?.[0]).toContain('les joueurs présents');
    expect(getPlayer(res.updatedGame, P1).activeBuffs.some(b => b.type === 'BONUS_IF_COVERED')).toBe(false);
    expect(res.updatedGame.board.sectors[0].coveredBy).toEqual([P1]);
    expect(JSON.stringify(game)).toBe(before);
  });

  test('couverture par un adversaire : le bonus de carte du gagnant ne profite pas au joueur qui scanne', () => {
    const sector = game.board.sectors[1];
    sector.signals.forEach(s => Object.assign(s, { marked: true, markedBy: P2 }));
    getPlayer(game, P2).activeBuffs.push({ type: 'BONUS_IF_COVERED', target: 'energy', value: 1, source: 'Carte 45' });

    const res = ScanSystem.coverSector(game, P1, sector.id);

    expect(res.winnerId).toBe(P2);
    expect(res.bonuses.energy).toBeUndefined();
    expect(res.sharedLogs?.[0]).toContain('le joueur présent');
  });

  test.each([
    [SectorType.RED, 'GAIN_ON_RED_SIGNAL'],
    [SectorType.YELLOW, 'GAIN_ON_YELLOW_SIGNAL'],
    [SectorType.BLUE, 'GAIN_ON_BLUE_SIGNAL'],
  ])('mission « signal %s » : signalée comme à recouvrir', (color, buffType) => {
    addTriggeredMission(game, buffType);
    const sector = game.board.sectors.find(s => s.color === color)!;

    const res = ScanSystem.performSignalAndCover(game, P1, sector.id, [], false, 's');

    expect(res.historyEntries.some(e => e.message === 'déclenche une mission à recouvrir')).toBe(true);
  });

  describe('validateScanSectorSelection', () => {
    test('secteur inconnu', () => {
      expect(ScanSystem.validateScanSectorSelection(game, P1, { type: 'SELECTING_SCAN_SECTOR', color: SectorType.RED }, 'inconnu'))
        .toEqual({ valid: false, error: 'Secteur introuvable' });
    });

    test('secteur d\'une planète : seulement celui où elle se trouve', () => {
      const s = game.board.solarSystem;
      const r = createRotationState(s.rotationAngleLevel1 || 0, s.rotationAngleLevel2 || 0, s.rotationAngleLevel3 || 0);
      const mars = getObjectPosition('mars', r.level1Angle, r.level2Angle, r.level3Angle, s.extraCelestialObjects)!;
      const scan = { type: 'SELECTING_SCAN_SECTOR' as const, color: SectorType.MARS };
      const marsSector = `sector_${mars.absoluteSector}`;
      const other = game.board.sectors.find(sec => sec.id !== marsSector)!.id;

      expect(ScanSystem.validateScanSectorSelection(game, P1, scan, marsSector).valid).toBe(true);
      expect(ScanSystem.validateScanSectorSelection(game, P1, scan, other).valid).toBe(false);
    });
  });
});

describe('bonus Observation II à IV : disponibilité et renoncement', () => {
  test('chaque option impossible donne sa raison ; possible : rien', async () => {
    const game = await createTestGame();
    const p = getPlayer(game, 'player_0');
    Object.assign(p, { mediaCoverage: 0, energy: 0, cards: [], probes: [] });
    expect(ScanSystem.observationAvailability(game, 'player_0')).toEqual({
      obs2: 'Aucun Média à défausser', obs3: 'Aucune carte en main', obs4Probe: 'Énergie insuffisante', obs4Move: 'Aucune sonde dans le système solaire',
    });
    const full = await createTestGame();
    Object.assign(getPlayer(full, 'player_0'), { mediaCoverage: 2, energy: 2 });
    const available = ScanSystem.observationAvailability(full, 'player_0');
    expect([available.obs2, available.obs3, available.obs4Probe]).toEqual([undefined, undefined, undefined]);
  });

  test('menu des récompenses : Observation III grisée sans carte en main, IV seulement sans énergie ni sonde', async () => {
    const game = await createTestGame();
    const p = getPlayer(game, 'player_0');
    Object.assign(p, { mediaCoverage: 1, energy: 0, cards: [], probes: [] });
    const reason = (type: 'CHOOSING_OBS2_ACTION' | 'CHOOSING_OBS3_ACTION' | 'CHOOSING_OBS4_ACTION') => ScanSystem.observationUnavailable(game, 'player_0', { type, sequenceId: 's' });
    expect(reason('CHOOSING_OBS2_ACTION')).toBeUndefined();
    expect(reason('CHOOSING_OBS3_ACTION')).toBe('Aucune carte en main');
    expect(reason('CHOOSING_OBS4_ACTION')).toBe('Énergie insuffisante ; aucune sonde dans le système solaire');
    // Une seule des deux conditions suffit
    p.energy = 2;
    expect(reason('CHOOSING_OBS4_ACTION')).toBeUndefined();
    expect(ScanSystem.observationUnavailable(game, 'player_0', { type: 'SELECTING_SCAN_CARD', sequenceId: 's' })).toBeUndefined();
  });

  test("Observation IV : le joueur peut y renoncer (SKIP), sans rien gagner", async () => {
    const game = await createTestGame();
    game.phase = GamePhase.PLAYING;
    game.currentPlayerIndex = 0;
    const interaction = { type: 'CHOOSING_OBS4_ACTION' as const, sequenceId: 'seq' };
    const before = getPlayer(game, 'player_0');
    const res = GameSession.dispatch({ ...game, interaction }, 'player_0', { type: 'SKIP' });
    expect(res.error).toBeUndefined();
    expect(res.game.interaction?.type).not.toBe('CHOOSING_OBS4_ACTION');
    expect(getPlayer(res.game, 'player_0').energy).toBe(before.energy);
  });
});
