import * as fs from 'fs';
import * as path from 'path';
import { GameSetup } from '../src/session/GameSetup';
import { GameSession } from '../src/session/GameSession';
import { AgencySystem } from '../src/systems/AgencySystem';
import { ProbeSystem } from '../src/systems/ProbeSystem';
import { TechnologySystem } from '../src/systems/TechnologySystem';
import { ResourceSystem } from '../src/systems/ResourceSystem';
import { ScanSystem } from '../src/systems/ScanSystem';
import { CardSystem } from '../src/systems/CardSystem';
import { ComputerSystem } from '../src/systems/ComputerSystem';
import { SpeciesSystem } from '../src/systems/SpeciesSystem';
import { TurnManager } from '../src/engine/TurnManager';
import { ScoreManager } from '../src/engine/ScoreManager';
import { parseAgencies } from '../src/core/expansionData';
import { actionCost, hasTechAbility, techMark } from '../src/core/agencyRules';
import { cloneGame } from '../src/core/cloneGame';
import { getAdjacentCells } from '../src/core/SolarSystemPosition';
import { ActionType, CardType, FreeActionType, Game, GamePhase, LifeTraceLocation, LifeTraceType, ObjectiveCategory, RevenueType, SectorType, TechnologyCategory } from '../src/core/types';
import { getPlayer, giveCard, mockFetchFromPublic, TEST_SEED } from './helpers/gameFixture';

const P1 = 'player_0';

/**
 * Partie de l'extension à 2 joueurs humains en cours de jeu : P1 a l'agence `number` (mise en place résolue par la
 * session, réservations comprises), P2 la première qu'on lui propose ; P1 joue.
 */
async function agencyGame(number: number, seed = TEST_SEED): Promise<Game> {
  const spy = mockFetchFromPublic();
  let game: Game;
  try {
    game = GameSession.start((await GameSetup.newGame([{ name: 'A', type: 'human' }, { name: 'B', type: 'human' }], { seed, expansion: true })).game).game;
  } finally {
    spy.mockRestore();
  }
  const agencyId = `agency-${number}`;
  const other = game.players[1].setupOffer!.agencyIds.find(id => id !== agencyId) ?? game.players[1].setupOffer!.agencyIds[0];
  game.players[0].setupOffer = { ...game.players[0].setupOffer!, agencyIds: [agencyId, other] };
  game.players[1].setupOffer = { ...game.players[1].setupOffer!, agencyIds: game.players[1].setupOffer!.agencyIds.map(id => (id === agencyId ? 'agency-3' : id)) };
  for (const player of game.players) {
    const offer = player.setupOffer!;
    game = GameSession.dispatch(game, player.id, { type: 'SETUP_CHOICE', agencyId: offer.agencyIds[0], quickStartIds: offer.quickStartIds.slice(0, 2) }).game;
  }
  for (let guard = 0; guard < 20 && game.phase === GamePhase.SETUP; guard++) {
    const player = game.players[game.currentPlayerIndex];
    const reserve = game.interaction?.type === 'RESERVING_CARD' ? game.interaction.count : 0;
    game = GameSession.dispatch(game, player.id, { type: 'CHOOSE', choice: { kind: 'CARDS', cardIds: player.cards.slice(0, reserve).map(c => c.id) } }).game;
  }
  expect(game.phase).toBe(GamePhase.PLAYING);
  game.currentPlayerIndex = 0;
  return game;
}

const agencyAction = (game: Game, params = {}) => GameSession.dispatch(game, P1, { type: 'AGENCY_ACTION', params });

describe('Agences (extension)', () => {
  test('chaque code des agences du CSV est traité par le moteur', () => {
    const { agencies } = parseAgencies(fs.readFileSync(path.join(__dirname, '../public/agencies/agencies_ext1.csv'), 'utf8'));
    for (const agency of agencies) {
      agency.passive.forEach(effect => expect(AgencySystem.PASSIVE_CODES).toContain(effect.type));
      if (agency.action) expect(AgencySystem.ACTION_CODES).toContain(agency.action.type);
    }
  });

  test("action gratuite : une fois par manche, de nouveau disponible avec les revenus ; refusée sans action ou sans agence", async () => {
    let game = await agencyGame(5);
    const borrow = AgencySystem.borrowableTechs(game, getPlayer(game, P1))[0];
    const first = agencyAction(game, { techId: borrow.id });
    expect(first.error).toBeUndefined();
    expect(agencyAction(first.game, { techId: borrow.id }).error).toBe('Action gratuite déjà utilisée cette manche');
    game = TurnManager.endRound(first.game);
    expect(getPlayer(game, P1).agency!.actionUsed).toBe(false);
    const xenolab = await agencyGame(9);
    expect(AgencySystem.canUseAction(xenolab, P1).reason).toBe("Votre agence n'a pas d'action gratuite");
  });

  test('revenus de l\'agence ajoutés aux revenus du joueur', async () => {
    const game = await agencyGame(1);
    const agency = AgencySystem.agencyOf(game, getPlayer(game, P1))!;
    const player = getPlayer(game, P1);
    expect(player.revenueCredits).toBeGreaterThanOrEqual(agency.revenue.credits!);
    expect(player.revenueEnergy).toBeGreaterThanOrEqual(agency.revenue.energy!);
  });

  test("7 Sentinel Probe Network : une sonde lancée par une carte (bonus) marque aussi son signal, écrit dans l'historique", async () => {
    const game = await agencyGame(7);
    getPlayer(game, P1).probes = [];
    const before = cloneGame(game);
    const signals = (g: Game) => g.board.sectors.reduce((n, sector) => n + sector.signals.filter(sig => sig.markedBy === P1).length, 0);
    const res = ResourceSystem.processBonuses({ probe: 1 }, game, P1, 'card', 'seq-card');
    expect(signals(res.updatedGame)).toBe(signals(game) + 1);
    // Une seule ligne, dans celle de la carte : le lancement et le signal de l'agence
    expect(res.logs.some(log => /^lance 1 sonde depuis la Terre et marque un signal .*grâce à "Sentinel Probe Network"$/.test(log))).toBe(true);
    expect(game).toEqual(before);
  });

  test("sonde lancée par une carte ou Observation IV : la mission « au lancement » déclenchée est annoncée sous l'action", async () => {
    const game = await agencyGame(7);
    getPlayer(game, P1).probes = [];
    getPlayer(game, P1).credits = 10;
    getPlayer(game, P1).energy = 3;
    giveCard(game, P1, '79');
    const withMission = CardSystem.playCard(game, P1, '79').updatedGame;
    const bonus = ResourceSystem.processBonuses({ probe: 1 }, withMission, P1, 'card', 'seq-card');
    expect(bonus.historyEntries.some(e => e.message === 'déclenche une mission à recouvrir' && e.sequenceId === 'seq-card')).toBe(true);
    const obs4 = ScanSystem.applyObservation4(withMission, P1, 'PROBE', 'seq-obs4');
    expect(obs4.historyEntries.some(e => e.message === 'déclenche une mission à recouvrir' && e.sequenceId === 'seq-obs4')).toBe(true);
  });

  test("7 Sentinel Probe Network : sonde lancée par Observation IV, avec son signal ; à la limite de sondes, l'énergie seule est payée", async () => {
    const game = await agencyGame(7);
    getPlayer(game, P1).probes = [];
    getPlayer(game, P1).energy = 3;
    const res = ScanSystem.applyObservation4(game, P1, 'PROBE', 'seq-obs4');
    expect(res.historyEntries.some(e => /lance 1 sonde depuis la Terre et marque un signal .*grâce à "Sentinel Probe Network" \(Observation IV\)/.test(e.message) && e.sequenceId === 'seq-obs4')).toBe(true);
    // Limite atteinte : pas de sonde, l'énergie est payée
    const full = cloneGame(res.updatedGame);
    const blocked = ScanSystem.applyObservation4(full, P1, 'PROBE', 'seq-obs4b');
    expect(getPlayer(blocked.updatedGame, P1).probes).toHaveLength(getPlayer(full, P1).probes.length);
    expect(blocked.newPendingInteractions).toEqual([]);
  });

  test("limite de sondes : 1 sonde, +1 avec Orbital Dynamics (part de l'agence rendue à part), sans modifier la partie", async () => {
    const orbital = await agencyGame(1);
    const before = cloneGame(orbital);
    expect(ProbeSystem.maxProbesInSystem(orbital, P1)).toEqual({ max: 2, agency: 1 });
    expect(orbital).toEqual(before);
    expect(ProbeSystem.maxProbesInSystem(await agencyGame(2), P1)).toEqual({ max: 1, agency: 0 });
  });

  test('1 Orbital Dynamics : une sonde de plus, puis 2 sondes avancent d\'une case chacune', async () => {
    const game = await agencyGame(1);
    const player = getPlayer(game, P1);
    // 2 sondes lancées au départ : la limite est 1 + 1
    expect(player.probes.filter(p => p.state === 'IN_SOLAR_SYSTEM' as never).length).toBeGreaterThanOrEqual(1);
    const res = agencyAction(game);
    expect(res.error).toBeUndefined();
    expect(res.game.interaction).toMatchObject({ type: 'MOVING_PROBE', count: 2, distinctProbes: [] });
    const noProbe = cloneGame(game);
    getPlayer(noProbe, P1).probes = [];
    expect(AgencySystem.canUseAction(noProbe, P1).reason).toBe('Nécessite une sonde dans le système solaire');
  });

  test('2 Fenwick : recherche à 5 Médias ; 1 Média pour une carte et son action gratuite', async () => {
    const game = await agencyGame(2);
    const player = getPlayer(game, P1);
    expect(actionCost(game, player, 'research').media).toBe(5);
    player.mediaCoverage = 5;
    expect(TechnologySystem.canResearchTech(game, P1).canResearch).toBe(true);
    const res = agencyAction(game);
    expect(getPlayer(res.game, P1).mediaCoverage).toBe(4);
    expect(res.game.interaction).toMatchObject({ type: 'ACQUIRING_CARD', triggerFreeAction: true });
    getPlayer(game, P1).mediaCoverage = 0;
    expect(AgencySystem.canUseAction(game, P1).reason).toBe('Nécessite 1 média');
  });

  test('3 Stratus Core : action gratuite des 3 cartes de la rangée, sans les défausser', async () => {
    const game = await agencyGame(3);
    const row = game.decks.cardRow.map(c => c.id);
    const res = agencyAction(game);
    expect(res.error).toBeUndefined();
    expect(res.game.decks.cardRow.map(c => c.id)).toEqual(row);
    expect(res.entries.some(e => e.message.includes("l'action gratuite des cartes de la rangée"))).toBe(true);
  });

  test('4 Deep Sky Survey : analyse sans énergie ; échange d\'une carte de la main et de la rangée', async () => {
    const game = await agencyGame(4);
    const player = getPlayer(game, P1);
    player.energy = 0;
    player.dataComputer.canAnalyze = true;
    expect(ComputerSystem.canAnalyzeData(game, P1).canAnalyze).toBe(true);
    const analyzed = GameSession.dispatch(game, P1, { type: 'ANALYZE' });
    expect(analyzed.error).toBeUndefined();
    expect(analyzed.entries[0].message).toContain('sans énergie');
    const hand = player.cards[0].id;
    const row = game.decks.cardRow[1].id;
    const swapped = agencyAction(game, { handCardId: hand, rowCardId: row });
    expect(getPlayer(swapped.game, P1).cards.map(c => c.id)).toContain(row);
    expect(swapped.game.decks.cardRow[1].id).toBe(hand);
    expect(agencyAction(game, { handCardId: 'x' }).error).toBe('Carte absente de votre main');
    expect(agencyAction(game, { rowCardId: 'x' }).error).toBe('Carte absente de la rangée');
  });

  test('5 Turing Systems : Média à la recherche Informatique ; amélioration empruntée le temps du tour', async () => {
    const game = await agencyGame(5);
    const player = getPlayer(game, P1);
    const media = player.mediaCoverage;
    const computing = TechnologySystem.acquirableTechs(game, P1).find(t => t.type === TechnologyCategory.COMPUTING)!;
    const acquired = TechnologySystem.acquireTechnology(game, P1, computing, 1);
    expect(getPlayer(acquired.updatedGame, P1).mediaCoverage).toBeGreaterThanOrEqual(media + 1);
    const tech = AgencySystem.borrowableTechs(game, player).find(t => t.id.startsWith('observation-1'))!;
    const borrowed = agencyAction(game, { techId: tech.id });
    expect(hasTechAbility(getPlayer(borrowed.game, P1), 'observation-1')).toBe(true);
    expect(getPlayer(borrowed.game, P1).technologies).toHaveLength(player.technologies.length);
    const next = TurnManager.nextPlayer(borrowed.game);
    expect(hasTechAbility(getPlayer(next, P1), 'observation-1')).toBe(false);
    expect(agencyAction(game, { techId: 'x' }).error).toBe('Technologie non empruntable');
  });

  test('5 Turing Systems : technologie empruntée marquée d\'un sablier le temps du tour, sauf si le joueur l\'a acquise', async () => {
    const start = await agencyGame(5);
    const computing = TechnologySystem.acquirableTechs(start, P1).find(t => t.type === TechnologyCategory.COMPUTING)!;
    // Une autre technologie déjà acquise ne change rien à la marque de celle qui est empruntée
    const game = TechnologySystem.acquireTechnology(start, P1, computing, 1).updatedGame;
    const tech = AgencySystem.borrowableTechs(game, getPlayer(game, P1)).find(t => t.id.startsWith('observation-1'))!;
    const before = JSON.stringify(game);
    const borrowed = agencyAction(game, { techId: tech.id });
    expect(borrowed.error).toBeUndefined();
    expect(JSON.stringify(game)).toBe(before);
    expect(techMark(getPlayer(game, P1), 'observation-1')).toBeUndefined();
    expect(techMark(getPlayer(borrowed.game, P1), 'observation-1')).toBe('borrowed');
    expect(techMark(getPlayer(borrowed.game, P1), 'observation-2')).toBeUndefined();
    expect(techMark(getPlayer(TurnManager.nextPlayer(borrowed.game), P1), 'observation-1')).toBeUndefined();

    // Acquise pendant le tour où elle est empruntée : elle est au joueur, plus de sablier
    const acquired = TechnologySystem.acquireTechnology(borrowed.game, P1, tech).updatedGame;
    expect(techMark(getPlayer(acquired, P1), 'observation-1')).toBeUndefined();
    expect(hasTechAbility(getPlayer(acquired, P1), 'observation-1')).toBe(true);
  });

  test('6 Cosmos Strategy Group : emplacements Récompense par couleur (noir : tous), libérés par l\'action', async () => {
    const game = await agencyGame(6);
    const black = game.decks.cards.find(c => c.scanSector === SectorType.BLACK && c.cost <= 1 && c.type === CardType.ACTION)
      ?? game.decks.cards.find(c => c.scanSector === SectorType.BLACK)!;
    giveCard(game, P1, black.id);
    getPlayer(game, P1).credits = 10;
    const played = GameSession.dispatch(game, P1, { type: 'PLAY_CARD', cardId: black.id });
    expect(played.error).toBeUndefined();
    // Carte noire : les trois emplacements deviennent réalisables ensemble, rien n'est gagné d'office
    expect(played.entries.some(e => e.message.includes('déclenche une mission à recouvrir'))).toBe(true);
    expect(getPlayer(played.game, P1).agency!.rewardSlots ?? []).toEqual([]);
    expect(AgencySystem.claimableSlots(played.game, P1).map(s => s.key)).toEqual(['yellow', 'red', 'blue']);
    expect(CardSystem.unclaimedMissionWarning(played.game, P1, 'PASS')).toContain('Cosmos Strategy Group');
    const again = AgencySystem.onPlayCard(played.game, getPlayer(cloneGame(played.game), P1), black);
    expect(again.triggered).toBe(false);
    // Recouvrir l'emplacement rouge : 1 Média, les deux autres du même déclencheur ne sont plus réalisables
    const media = getPlayer(played.game, P1).mediaCoverage;
    const claimed = GameSession.dispatch(played.game, P1, { type: 'CLAIM_AGENCY_SLOT', slot: 'red' });
    expect(claimed.error).toBeUndefined();
    expect(getPlayer(claimed.game, P1).mediaCoverage).toBe(media + 1);
    expect(getPlayer(claimed.game, P1).agency!.rewardSlots).toEqual(['red']);
    expect(AgencySystem.claimableSlots(claimed.game, P1)).toEqual([]);
    expect(getPlayer(played.game, P1).agency!.rewardSlots ?? []).toEqual([]);
    expect(GameSession.dispatch(claimed.game, P1, { type: 'CLAIM_AGENCY_SLOT', slot: 'blue' }).error).toBe('Emplacement Récompense non réalisable');
    expect(claimed.entries[0].message).toBe('valide un objectif de la mission "Cosmos Strategy Group" (rouge) et gagne 1 Média');
    const freed = agencyAction(claimed.game);
    expect(getPlayer(freed.game, P1).agency!.rewardSlots).toEqual([]);
    // Gagner 1 carte : au choix dans la rangée ou la pioche (pas une pioche d'office)
    expect(freed.game.interaction).toMatchObject({ type: 'ACQUIRING_CARD', count: 1, isFree: true });
    const hand = CardSystem.getHandCards(getPlayer(freed.game, P1)).length;
    const rowCard = freed.game.decks.cardRow[0];
    const taken = GameSession.dispatch(freed.game, P1, { type: 'CHOOSE', choice: { kind: 'CARD', cardId: rowCard.id } });
    expect(taken.error).toBeUndefined();
    expect(CardSystem.getHandCards(getPlayer(taken.game, P1)).map(c => c.id)).toContain(rowCard.id);
    expect(CardSystem.getHandCards(getPlayer(taken.game, P1))).toHaveLength(hand + 1);
  });

  test('7 Sentinel Probe Network : signal au lancement ; action gratuite de la carte jouée ce tour', async () => {
    const game = await agencyGame(7);
    getPlayer(game, P1).credits = 10;
    getPlayer(game, P1).probes = [];
    const launched = GameSession.dispatch(game, P1, { type: 'LAUNCH_PROBE' });
    expect(launched.entries.some(e => /^paye .* pour <strong>Lancer une sonde<\/strong> depuis la Terre et marque un signal .*grâce à "Sentinel Probe Network"$/.test(e.message))).toBe(true);
    expect(AgencySystem.canUseAction(game, P1).reason).toBe("Jouez d'abord une carte non extraterrestre en action principale ce tour");
    const card = getPlayer(game, P1).cards.find(c => c.cost <= 10)!;
    const played = GameSession.dispatch(game, P1, { type: 'PLAY_CARD', cardId: card.id });
    expect(getPlayer(played.game, P1).agency!.playedThisTurn).toBe(card.freeAction);
    // La carte jouée peut laisser un choix en cours : l'opération du moteur, directement
    const replay = cloneGame(played.game);
    getPlayer(replay, P1).agency!.playedThisTurn = 'Média';
    expect(AgencySystem.applyAction(replay, P1).error).toBeUndefined();
    expect(AgencySystem.applyAction(replay, P1).historyEntries[0].message).toBe('joue l\'action gratuite de "Sentinel Probe Network" et gagne à nouveau l\'action gratuite de la carte jouée, gagne 1 Média');
  });

  test('7 Sentinel : une carte Alien jouée ne rend pas l\'action jouable ; gain connu d\'avance pour la confirmation', async () => {
    const game = await agencyGame(7);
    const alien = { ...getPlayer(game, P1).cards[0], id: 'ET.12', freeAction: FreeActionType.MEDIA };
    const after = AgencySystem.onPlayCard(game, getPlayer(cloneGame(game), P1), alien);
    expect(after.bonus).toEqual({});
    const player = getPlayer(cloneGame(game), P1);
    AgencySystem.onPlayCard(game, player, alien);
    expect(player.agency!.playedThisTurn).toBeUndefined();
    // Carte « Déplacement » jouée sans sonde : la confirmation sait que le déplacement serait perdu ; Média à 10 : idem
    const moved = cloneGame(game);
    const mover = getPlayer(moved, P1);
    mover.agency!.playedThisTurn = FreeActionType.MOVEMENT;
    mover.probes = [];
    expect(AgencySystem.actionPreviewBonus(moved, mover)).toEqual({ movements: 1 });
    expect(ResourceSystem.lostBonusWarning(moved, P1, AgencySystem.actionPreviewBonus(moved, mover)!)).toBeTruthy();
    mover.agency!.playedThisTurn = FreeActionType.MEDIA;
    mover.mediaCoverage = 10;
    expect(ResourceSystem.lostBonusWarning(moved, P1, AgencySystem.actionPreviewBonus(moved, mover)!)).toContain('couverture médiatique');
    mover.agency!.playedThisTurn = FreeActionType.DATA;
    mover.data = 6;
    expect(ResourceSystem.lostBonusWarning(moved, P1, AgencySystem.actionPreviewBonus(moved, mover)!)).toContain('limite de données');
  });

  test('8 Mission Relay : marqueur sur le dernier emplacement des Missions, Média par carte Mission, carte et revenu', async () => {
    const game = await agencyGame(8);
    const tile = game.board.objectiveTiles.find(t => t.category === ObjectiveCategory.MISSION)!;
    expect(tile.lastMarkers).toEqual([P1]);
    expect(ScoreManager.placeObjectiveMarker(game, P1, tile.id, 25).success).toBe(false);
    const mission = game.decks.cards.find(c => c.type === CardType.TRIGGERED_MISSION)!;
    const gain = AgencySystem.onPlayCard(game, getPlayer(cloneGame(game), P1), mission);
    expect(gain.bonus.media).toBe(1);
    // Carte Mission jouée en action principale : le Média de l'agence s'ajoute à la carte
    const played = cloneGame(game);
    const handMission = giveCard(played, P1, mission.id);
    getPlayer(played, P1).credits = 10;
    getPlayer(played, P1).mediaCoverage = 0;
    const res0 = GameSession.dispatch(played, P1, { type: 'PLAY_CARD', cardId: handMission.id });
    expect(res0.entries.some(e => e.message.includes('grâce à "Mission Relay" (carte Mission jouée)'))).toBe(true);
    expect(getPlayer(played, P1).mediaCoverage).toBe(0);
    getPlayer(game, P1).mediaCoverage = 3;
    const res = agencyAction(game);
    expect(res.error).toBeUndefined();
    expect(getPlayer(res.game, P1).mediaCoverage).toBe(1);
    expect(res.entries[0].message).toBe('joue l\'action gratuite de "Mission Relay" et dépense 2 Médias pour gagner 1 carte et la ressource de son coin Revenus');
    // 1 carte au choix (rangée ou pioche), puis la ressource de son coin Revenus
    expect(res.game.interaction).toMatchObject({ type: 'ACQUIRING_CARD', count: 1, isFree: true, gainRevenueCorner: true });
    // Carte de la rangée au coin Revenus Crédit (cartes figées : remplacée dans une copie)
    const choosing = cloneGame(res.game);
    choosing.decks.cardRow[0] = { ...choosing.decks.cardRow[0], revenue: RevenueType.CREDIT };
    const rowCard = choosing.decks.cardRow[0];
    const credits = getPlayer(choosing, P1).credits;
    const taken = GameSession.dispatch(choosing, P1, { type: 'CHOOSE', choice: { kind: 'CARD', cardId: rowCard.id } });
    expect(taken.error).toBeUndefined();
    const after = getPlayer(taken.game, P1);
    expect(CardSystem.getHandCards(after).map(c => c.id)).toContain(rowCard.id);
    expect(after.credits).toBe(credits + 1);
    expect(taken.entries.some(e => /^choisit ".*" de la rangée et gagne 1 Crédit \(coin Revenus\)$/.test(e.message))).toBe(true);
    expect(getPlayer(choosing, P1).credits).toBe(credits);
  });

  test('9 Xenolab : tuile active = coût réduit, puis inactive ; une trace de sa couleur la réactive', async () => {
    const game = await agencyGame(9);
    const player = getPlayer(game, P1);
    expect(player.agency!.xenolabActive).toEqual(['launch', 'scan', 'research']);
    player.credits = 1;
    player.probes = [];
    const launched = GameSession.dispatch(game, P1, { type: 'LAUNCH_PROBE', xenolab: true });
    expect(launched.error).toBeUndefined();
    expect(getPlayer(launched.game, P1).agency!.xenolabActive).toEqual(['scan', 'research']);
    expect(ProbeSystem.canLaunchProbe(launched.game, P1, true, false, true).reason).toBe('Cette tuile Xenolab est sur sa face inactive');
    const trace = SpeciesSystem.placeLifeTrace(launched.game, 0, LifeTraceType.BLUE, P1, 'seq', LifeTraceLocation.TRIANGLE);
    expect(getPlayer(trace.updatedGame, P1).agency!.xenolabActive).toContain('launch');
    expect(actionCost(game, player, 'scan', true)).toEqual({ credits: 0, energy: 2, media: 0 });
    expect(actionCost(game, player, 'research', true).media).toBe(4);
    const other = await agencyGame(1);
    expect(ProbeSystem.canLaunchProbe(other, P1, true, false, true).reason).toBe("Vous n'avez pas de tuile Xenolab pour cette action");
  });

  test('10 Futurespan Institute : carte préparée hors main, jouée gratuitement quand le score atteint le jeton', async () => {
    const game = await agencyGame(10);
    const player = getPlayer(game, P1);
    expect(AgencySystem.canUseAction(game, P1).reason).toBe("Le jeton Futurespan n'est pas sur la piste de score");
    const card = player.cards.find(c => c.cost >= 1)!;
    // Une carte à 0 crédit ne se prépare pas (le jeton avance selon un coût de 1 à 4)
    const free = cloneGame(game);
    getPlayer(free, P1).cards = [{ ...card, id: 'zero', cost: 0 }];
    expect(AgencySystem.canPrepareCard(free, P1, 'zero').reason).toBe('Une carte qui coûte 0 crédit ne peut pas être préparée');
    expect(GameSession.dispatch(free, P1, { type: 'PREPARE_CARD', cardId: 'zero' }).error).toBe('Une carte qui coûte 0 crédit ne peut pas être préparée');
    const prepared = GameSession.dispatch(game, P1, { type: 'PREPARE_CARD', cardId: card.id });
    expect(prepared.error).toBeUndefined();
    expect(getPlayer(game, P1).cards.map(c => c.id)).toContain(card.id);
    const after = getPlayer(prepared.game, P1);
    expect(after.cards.map(c => c.id)).not.toContain(card.id);
    expect(after.agency!.futurespan!.position).toBe(AgencySystem.futurespanPosition(player.score, card.cost));
    expect(GameSession.dispatch(prepared.game, P1, { type: 'PREPARE_CARD', cardId: after.cards[0].id }).error).toBe('Une carte est déjà préparée');
    expect(GameSession.dispatch(prepared.game, P1, { type: 'PLAY_PREPARED_CARD' }).error).toContain('Le score doit atteindre');
    const advanced = agencyAction(prepared.game);
    expect(getPlayer(advanced.game, P1).agency!.futurespan!.position).toBe(after.agency!.futurespan!.position! + 3);
    // Gagner 1 carte : au choix dans la rangée ou la pioche
    expect(advanced.game.interaction).toMatchObject({ type: 'ACQUIRING_CARD', count: 1, isFree: true });
    const reached = cloneGame(prepared.game);
    getPlayer(reached, P1).score = 200;
    getPlayer(reached, P1).credits = 0;
    const played = GameSession.dispatch(reached, P1, { type: 'PLAY_PREPARED_CARD' });
    expect(played.error).toBeUndefined();
    expect(getPlayer(played.game, P1).agency!.futurespan).toEqual({});
    // Télescope spatial préparé : déplacement puis signal dans l'ordre de la carte, comme joué depuis la main (pas de menu)
    const telescope = cloneGame(reached);
    getPlayer(telescope, P1).agency!.futurespan!.card = [...telescope.decks.cards, ...telescope.decks.cardRow, ...telescope.players.flatMap(p => p.cards)].find(c => c.id === '27')!;
    const launched = ProbeSystem.launchProbe(telescope, P1, true).updatedGame;
    const ordered = GameSession.dispatch(launched, P1, { type: 'PLAY_PREPARED_CARD' });
    expect([ordered.error, ordered.game.interaction?.type]).toEqual([undefined, 'MOVING_PROBE']);
    expect(AgencySystem.futurespanPosition(10, 0)).toBe(25);
    expect(AgencySystem.futurespanPosition(10, 9)).toBe(55);
  });

  test('11 Helion Assembly : emplacement Récompense par catégorie ; technologie posée, réservation, emplacements libérés', async () => {
    const game = await agencyGame(11);
    const exploration = TechnologySystem.acquirableTechs(game, P1).find(t => t.type === TechnologyCategory.EXPLORATION)!;
    const researched = TechnologySystem.acquireTechnology(game, P1, exploration);
    expect(AgencySystem.claimableSlots(researched.updatedGame, P1).map(s => s.key)).toEqual(['exploration']);
    const energyBefore = getPlayer(researched.updatedGame, P1).energy;
    const claimed = AgencySystem.claimRewardSlot(researched.updatedGame, P1, 'exploration');
    const first = { updatedGame: claimed.updatedGame };
    expect(getPlayer(first.updatedGame, P1).agency!.rewardSlots).toEqual(['exploration']);
    expect(getPlayer(first.updatedGame, P1).energy).toBe(energyBefore + 1);
    expect(claimed.historyEntries[0].message).toContain('valide un objectif de la mission "Helion Assembly" (Exploration)');
    const energy = getPlayer(first.updatedGame, P1).energy;
    const second = AgencySystem.onResearch(first.updatedGame, getPlayer(cloneGame(first.updatedGame), P1), TechnologyCategory.EXPLORATION);
    expect(second.triggered).toBe(false);
    const parked = agencyAction(first.updatedGame, { techId: exploration.id });
    expect(parked.error).toBeUndefined();
    const player = getPlayer(parked.game, P1);
    expect(player.agency!.parkedTechIds).toEqual([exploration.id]);
    expect(player.agency!.rewardSlots).toEqual([]);
    expect(player.technologies.map(t => t.id)).toContain(exploration.id);
    expect(hasTechAbility(player, exploration.id.substring(0, exploration.id.lastIndexOf('-')))).toBe(false);
    expect(parked.game.interaction).toMatchObject({ type: 'RESERVING_CARD', count: 1 });
    expect(parked.entries[0].message).toBe(`joue l'action gratuite de "Helion Assembly" et convertit la technologie "${exploration.type} ${exploration.name}" pour gagner 1 Réservation et libère ses emplacements Récompense`);
    expect(techMark(player, exploration.id.substring(0, exploration.id.lastIndexOf('-')))).toBe('converted');
    expect(energy).toBeGreaterThan(0);
    expect(AgencySystem.canUseAction(game, P1).reason).toBe('Aucune technologie Exploration ou Observation à poser');
  });

  test('Xenolab : coûts réduits des 3 tuiles (actionCost), différents des coûts du jeu de base', async () => {
    const game = await agencyGame(9);
    const player = getPlayer(game, P1);
    expect(actionCost(game, player, 'launch', true)).toEqual({ credits: 1, energy: 0, media: 0 });
    expect(actionCost(game, player, 'scan', true)).toEqual({ credits: 0, energy: 2, media: 0 });
    expect(actionCost(game, player, 'research', true)).toEqual({ credits: 0, energy: 0, media: 4 });
    expect(actionCost(game, player, 'research')).toEqual({ credits: 0, energy: 0, media: 6 });
  });

  test('Xenolab : scan et recherche avec leur tuile ; tuile inactive refusée', async () => {
    const game = await agencyGame(9);
    const player = getPlayer(game, P1);
    player.credits = 0;
    player.energy = 2;
    player.mediaCoverage = 4;
    const scanned = GameSession.dispatch(game, P1, { type: 'SCAN', xenolab: true });
    expect(scanned.error).toBeUndefined();
    expect(scanned.entries[0].message).toContain('(tuile Xenolab)');
    expect(getPlayer(scanned.game, P1).agency!.xenolabActive).toEqual(['launch', 'research']);
    const researched = GameSession.dispatch(game, P1, { type: 'RESEARCH_TECH', xenolab: true });
    expect(researched.error).toBeUndefined();
    expect(getPlayer(researched.game, P1).mediaCoverage).toBe(0);
    const inactive = cloneGame(game);
    getPlayer(inactive, P1).agency!.xenolabActive = [];
    expect(GameSession.dispatch(inactive, P1, { type: 'SCAN', xenolab: true }).error).toBe('Cette tuile Xenolab est sur sa face inactive');
    expect(GameSession.dispatch(inactive, P1, { type: 'RESEARCH_TECH', xenolab: true }).error).toBe('Cette tuile Xenolab est sur sa face inactive');
  });

  test('robots : tuiles Xenolab et carte préparée parmi leurs actions principales ; ils jouent la carte préparée', async () => {
    const { AIBehavior } = await import('../src/ai/AIBehavior');
    const { AITurn } = await import('../src/ai/AITurn');
    const xenolab = await agencyGame(9);
    getPlayer(xenolab, P1).credits = 5;
    getPlayer(xenolab, P1).energy = 5;
    getPlayer(xenolab, P1).mediaCoverage = 5;
    getPlayer(xenolab, P1).probes = [];
    const decisions = AIBehavior.listMainActions(xenolab, getPlayer(xenolab, P1));
    expect(decisions.filter(d => (d.data as { xenolab?: boolean } | undefined)?.xenolab).length).toBeGreaterThanOrEqual(3);

    const futurespan = await agencyGame(10);
    const prepared = AgencySystem.prepareCard(futurespan, P1, getPlayer(futurespan, P1).cards[0].id).updatedGame;
    const robot = getPlayer(prepared, P1);
    robot.score = 200;
    robot.type = 'robot';
    robot.aiDifficulty = 'MEDIUM';
    expect(AIBehavior.listMainActions(prepared, robot).some(d => d.action === ActionType.PLAY_CARD && (d.data as { prepared?: boolean }).prepared)).toBe(true);
    // Le robot simule ses actions principales (carte préparée comprise) après ses actions gratuites
    let current = prepared;
    for (let i = 0; i < 15 && !getPlayer(current, P1).hasPerformedMainAction; i++) {
      const step = AITurn.playStep(current);
      if (step.kind !== 'UPDATED') break;
      current = step.updatedGame;
    }
    expect(getPlayer(current, P1).hasPerformedMainAction).toBe(true);
  });

  test('robot : recouvre aussitôt une mission de son agence (Débutant et Avancé), avec la même opération que le joueur', async () => {
    const { AITurn } = await import('../src/ai/AITurn');
    for (const level of ['EASY', 'MEDIUM'] as const) {
      const game = await agencyGame(11);
      const tech = TechnologySystem.acquirableTechs(game, P1).find(t => t.type === TechnologyCategory.COMPUTING)!;
      const researched = TechnologySystem.acquireTechnology(game, P1, tech).updatedGame;
      const robot = getPlayer(researched, P1);
      robot.type = 'robot';
      robot.aiDifficulty = level;
      const data = robot.data;
      const step = AITurn.playStep(researched);
      expect(step.kind).toBe('UPDATED');
      if (step.kind !== 'UPDATED') return;
      expect(getPlayer(step.updatedGame, P1).agency!.rewardSlots).toEqual(['computing']);
      expect(getPlayer(step.updatedGame, P1).data).toBe(data + 1);
      expect(getPlayer(researched, P1).agency!.rewardSlots ?? []).toEqual([]);
    }
  });

  test("4 Deep Sky Survey : échange refusé pour une carte absente de la main ou de la rangée", async () => {
    const game = await agencyGame(4);
    const handCardId = getPlayer(game, P1).cards[0].id;
    const rowCardId = game.decks.cardRow[0].id;
    expect(AgencySystem.canUseAction(game, P1, { handCardId: 'x', rowCardId }).reason).toBe('Carte absente de votre main');
    expect(AgencySystem.canUseAction(game, P1, { handCardId, rowCardId: 'x' }).reason).toBe('Carte absente de la rangée');
    expect(AgencySystem.canUseAction(game, P1, { handCardId, rowCardId }).canUse).toBe(true);
    const emptyRow = cloneGame(game);
    emptyRow.decks.cardRow = [];
    expect(AgencySystem.canUseAction(emptyRow, P1).reason).toBe('Nécessite une carte en main et une carte dans la rangée');
  });

  test('refus : carte à préparer absente, aucune technologie à emprunter, technologie à poser non disponible', async () => {
    const futurespan = await agencyGame(10);
    expect(AgencySystem.prepareCard(futurespan, P1, 'x').error).toBe('Carte absente de votre main');
    expect(AgencySystem.prepareCard(await agencyGame(1), P1, 'x').error).toBe("Vous n'avez pas de jeton Futurespan");
    const turing = await agencyGame(5);
    turing.board.technologyBoard.available = [];
    turing.players.forEach(p => { p.technologies = []; });
    expect(AgencySystem.canUseAction(turing, P1).reason).toBe('Aucune technologie Exploration ou Observation à emprunter');
    const helion = await agencyGame(11);
    const tech = TechnologySystem.acquirableTechs(helion, P1).find(t => t.type === TechnologyCategory.OBSERVATION)!;
    const owned = TechnologySystem.acquireTechnology(helion, P1, tech).updatedGame;
    expect(AgencySystem.canUseAction(owned, P1, { techId: 'x' }).reason).toBe('Technologie non disponible');
  });
});

/** Une case de plus pour la sonde : première case voisine où la session accepte le déplacement */
function stepProbe(game: Game, probeId: string) {
  const probe = getPlayer(game, P1).probes.find(p => p.id === probeId)!;
  for (const cell of getAdjacentCells(probe.solarPosition.disk, probe.solarPosition.sector)) {
    const res = GameSession.dispatch(game, P1, { type: 'MOVE_PROBE', probeId, disk: cell.disk, sector: cell.sector });
    if (!res.error) return res;
  }
  throw new Error('aucune case voisine accessible');
}

describe('Déplacements gratuits impossibles à utiliser', () => {
  test("Orbital Dynamics avec une seule sonde : l'action se termine après elle, déplacement restant noté inutilisé", async () => {
    const game = await agencyGame(1);
    const player = getPlayer(game, P1);
    const movable = player.probes.filter(p => ProbeSystem.hasMovablePiece({ probes: [p] }));
    expect(movable.length).toBeGreaterThanOrEqual(1);
    player.probes = player.probes.filter(p => p.id === movable[0].id || !ProbeSystem.hasMovablePiece({ probes: [p] }));
    const snapshot = JSON.stringify(game);
    const started = agencyAction(game);
    expect(started.game.interaction).toMatchObject({ type: 'MOVING_PROBE', count: 2 });
    const moved = stepProbe(started.game, movable[0].id);
    expect(moved.game.interaction?.type).not.toBe('MOVING_PROBE');
    expect(moved.entries.some(e => e.message.includes('le déplacement restant est inutilisé'))).toBe(true);
    expect(JSON.stringify(game)).toBe(snapshot);
  });

  test("Orbital Dynamics avec deux sondes : la seconde reste à déplacer", async () => {
    const game = await agencyGame(1);
    const movable = getPlayer(game, P1).probes.filter(p => ProbeSystem.hasMovablePiece({ probes: [p] }));
    if (movable.length < 2) return; // départ à 2 sondes : toujours vrai avec cette graine
    const moved = stepProbe(agencyAction(game).game, movable[0].id);
    expect(moved.game.interaction).toMatchObject({ type: 'MOVING_PROBE', count: 1, distinctProbes: [movable[0].id] });
  });

  test('gain de déplacement sans sonde : pas de choix de déplacement, message dans l\'historique', async () => {
    const game = await agencyGame(3);
    getPlayer(game, P1).probes = [];
    // processBonuses travaille sur une copie déjà faite par l'appelant
    const res = ResourceSystem.processBonuses({ movements: 2 }, cloneGame(game), P1, 'test', 'seq-test');
    expect(res.newPendingInteractions.some(i => i.type === 'MOVING_PROBE')).toBe(false);
    expect(res.logs).toContain('ne peut pas utiliser ses 2 déplacements gratuits (aucune sonde dans le système solaire)');
    const one = ResourceSystem.processBonuses({ movements: 1, media: 1 }, cloneGame(game), P1, 'test', 'seq-test');
    expect(one.logs).toContain('ne peut pas utiliser son déplacement gratuit (aucune sonde dans le système solaire)');
  });

  test("Fenwick : carte prise sans sonde, son déplacement est noté inutilisé sans choix", async () => {
    let game = await agencyGame(2);
    getPlayer(game, P1).probes = [];
    game = agencyAction(game).game;
    expect(game.interaction).toMatchObject({ type: 'ACQUIRING_CARD', triggerFreeAction: true });
    const moveCard = { ...game.decks.cardRow[0], freeAction: FreeActionType.MOVEMENT };
    game.decks.cardRow = [moveCard, ...game.decks.cardRow.slice(1)];
    const res = GameSession.dispatch(game, P1, { type: 'CHOOSE', choice: { kind: 'CARD', cardId: moveCard.id } });
    expect(res.error).toBeUndefined();
    expect(res.game.interaction?.type).not.toBe('MOVING_PROBE');
    expect((res.game.pendingInteractions ?? []).some(i => i.type === 'MOVING_PROBE')).toBe(false);
    expect(res.entries.some(e => e.message.includes('1 Déplacement, inutilisé (aucune sonde dans le système solaire)'))).toBe(true);
  });

  test('Stratus Core : gain de la rangée connu d\'avance (avertissement), et pas de déplacement sans sonde', async () => {
    const game = await agencyGame(3);
    getPlayer(game, P1).probes = [];
    game.decks.cardRow = game.decks.cardRow.map((c, i) => (i === 0 ? { ...c, freeAction: FreeActionType.MOVEMENT } : c));
    const preview = AgencySystem.actionPreviewBonus(game, getPlayer(game, P1))!;
    expect(preview.movements).toBeGreaterThanOrEqual(1);
    expect(ResourceSystem.lostBonusWarning(game, P1, preview)).toBeTruthy();
    expect(AgencySystem.actionPreviewBonus(game, getPlayer(await agencyGame(2), P1))).toBeUndefined();
    const res = agencyAction(game);
    expect(res.error).toBeUndefined();
    expect(res.game.interaction?.type).not.toBe('MOVING_PROBE');
    expect(res.entries.some(e => e.message.includes('aucune sonde dans le système solaire'))).toBe(true);
  });
});
