import { ScanSystem } from '../src/systems/ScanSystem';
import { ProbeSystem } from '../src/systems/ProbeSystem';
import { AgencySystem } from '../src/systems/AgencySystem';
import { viewFor } from '../src/session/PlayerView';
import { cloneGame } from '../src/core/cloneGame';
import { NEUTRAL_ID } from '../src/core/expansion';
import { Game, LifeTraceType, RevenueType, SectorType } from '../src/core/types';
import { createTestGame, getPlayer } from './helpers/gameFixture';

const P1 = 'player_0';
const P2 = 'player_1';

describe('Marqueurs neutres et poses de départ (extension)', () => {
  let game: Game;
  beforeEach(async () => { game = await createTestGame(); });

  const sectorOf = (g: Game, scope: SectorType) => ScanSystem.starSector(g, scope)!;

  test("signaux de départ : posés sans récompense ni résolution ; au plus 2 neutres par secteur ; étoile inconnue ignorée", () => {
    const before = cloneGame(game);
    const p1 = getPlayer(game, P1);
    const res = ScanSystem.placeStartSignals(game, P1, SectorType.PROCYON, 2);
    expect(game).toEqual(before);
    const sector = sectorOf(res.updatedGame, SectorType.PROCYON);
    expect(sector.signals.filter(s => s.markedBy === P1)).toHaveLength(2);
    expect(getPlayer(res.updatedGame, P1)).toMatchObject({ data: p1.data, score: p1.score });
    expect(res.message).toContain('sans récompense');
    const neutral = ScanSystem.placeStartSignals(ScanSystem.placeStartSignals(game, NEUTRAL_ID, SectorType.KEPLER, 2).updatedGame, NEUTRAL_ID, SectorType.KEPLER, 1);
    expect(sectorOf(neutral.updatedGame, SectorType.KEPLER).signals.filter(s => s.markedBy === NEUTRAL_ID)).toHaveLength(2);
    expect(ScanSystem.placeStartSignals(game, P1, SectorType.RED, 1).updatedGame).toBe(game);
    // Signaux déjà marqués : les suivants vont sur les cases libres
    const twice = ScanSystem.placeStartSignals(res.updatedGame, P2, SectorType.PROCYON, 1);
    expect(sectorOf(twice.updatedGame, SectorType.PROCYON).signals.map(s => s.markedBy)).toEqual([P1, P1, P2, undefined, undefined]);
  });

  test('le neutre ne couvre jamais un secteur ; 2e, il garde un marqueur en 1re position', () => {
    const sector = sectorOf(game, SectorType.KEPLER);
    // Kepler 22 : 5 signaux ; neutre 2, P1 2 (posés après), P2 1
    const owners = [NEUTRAL_ID, NEUTRAL_ID, P1, P2, P1];
    sector.signals.forEach((s, i) => { s.marked = true; s.markedBy = owners[i]; });
    const res = ScanSystem.coverSector(game, P1, sector.id);
    expect(res.winnerId).toBe(P1);
    const after = sectorOf(res.updatedGame, SectorType.KEPLER);
    expect(after.signals[0].markedBy).toBe(NEUTRAL_ID);

    // Secteur où seul le neutre est présent : personne ne le couvre
    const lonely = cloneGame(game);
    sectorOf(lonely, SectorType.KEPLER).signals.forEach(s => { s.marked = true; s.markedBy = NEUTRAL_ID; });
    expect(ScanSystem.coverSector(lonely, P1, sector.id).winnerId).toBeUndefined();
  });

  test("orbiteur de départ : à la place du premier orbiteur, sans récompense ; neutre hors des sondes des joueurs", () => {
    const res = ProbeSystem.placeStartOrbiter(game, NEUTRAL_ID, 'mars');
    const mars = res.updatedGame.board.planets.find(p => p.id === 'mars')!;
    expect(mars.orbiters.map(o => o.ownerId)).toEqual([NEUTRAL_ID]);
    res.updatedGame.players.forEach(p => expect(p.probes).toHaveLength(0));
    const own = ProbeSystem.placeStartOrbiter(game, P1, 'venus');
    expect(getPlayer(own.updatedGame, P1).probes).toHaveLength(1);
    expect(own.message).toContain('Vénus');
    expect(ProbeSystem.placeStartOrbiter(game, P1, 'pluton').updatedGame).toBe(game);
  });

  test('traces de départ : le joueur gagne le bonus de l\'emplacement Découverte du plateau de droite, pas le neutre', () => {
    const score = getPlayer(game, P1).score;
    const own = AgencySystem.placeTop(game, P1, { lifeTrace: LifeTraceType.RED }, 'seq');
    const right = own.updatedGame.board.alienBoards[1];
    expect(right.lifeTraces.filter(t => t.playerId === P1 && t.type === LifeTraceType.RED)).toHaveLength(1);
    expect(getPlayer(own.updatedGame, P1).score).toBe(score + (game.board.alienBoards[1].firstBonus.pv ?? 0));
    const neutral = AgencySystem.placeTop(game, NEUTRAL_ID, { lifeTrace: LifeTraceType.YELLOW, signals: { sector: SectorType.SIRIUS, amount: 1 }, orbiter: 'jupiter' }, '');
    expect(neutral.updatedGame.board.alienBoards[1].lifeTraces).toEqual([expect.objectContaining({ playerId: NEUTRAL_ID, type: LifeTraceType.YELLOW })]);
    expect(neutral.messages).toHaveLength(3);
  });

  test('revenu glissé par une carte Démarrage rapide : un revenu de plus du type indiqué', () => {
    const player = getPlayer(cloneGame(game), P1);
    const before = { ...player };
    expect(AgencySystem.tuckRevenue(player, RevenueType.CREDIT)).toBe('revenus +1 Crédit');
    AgencySystem.tuckRevenue(player, RevenueType.ENERGY);
    AgencySystem.tuckRevenue(player, RevenueType.CARD);
    AgencySystem.tuckRevenue(player, RevenueType.MEDIA);
    AgencySystem.tuckRevenue(player, RevenueType.DATA);
    AgencySystem.tuckRevenue(player, RevenueType.MEDIA);
    expect([player.revenueCredits, player.revenueEnergy, player.revenueCards, player.revenueMedia, player.revenueData])
      .toEqual([before.revenueCredits + 1, before.revenueEnergy + 1, before.revenueCards + 1, 2, 1]);
  });

  test('vue en ligne : propositions et choix des autres cachés tant que tous n\'ont pas choisi ; pioche Démarrage rapide cachée', () => {
    game.expansion = { agencies: [], quickStarts: [{ id: 'Q.1', name: 'x', top: {}, bottom: {} }], quickStartCatalog: [] };
    getPlayer(game, P1).setupOffer = { agencyIds: ['a1', 'a2'], quickStartIds: ['q1', 'q2', 'q3'], chosen: { agencyId: 'a1', quickStartIds: ['q1', 'q2'] } };
    getPlayer(game, P2).setupOffer = { agencyIds: ['a3', 'a4'], quickStartIds: ['q4', 'q5', 'q6'] };
    const forP2 = viewFor(game, P2);
    expect(getPlayer(forP2, P1).setupOffer).toEqual({ agencyIds: [], quickStartIds: [], chosen: { agencyId: '', quickStartIds: [] } });
    expect(getPlayer(forP2, P2).setupOffer!.agencyIds).toEqual(['a3', 'a4']);
    expect(forP2.expansion!.quickStarts).toEqual([]);
    expect(getPlayer(viewFor(game, P1), P2).setupOffer).toEqual({ agencyIds: [], quickStartIds: [] });
    getPlayer(game, P2).setupOffer!.chosen = { agencyId: 'a3', quickStartIds: ['q4', 'q5'] };
    expect(getPlayer(viewFor(game, P2), P1).setupOffer!.chosen).toEqual({ agencyId: 'a1', quickStartIds: ['q1', 'q2'] });
  });
});
