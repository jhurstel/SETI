import { AIController } from '../src/ai/AIController';
import { DEFAULT_WEIGHTS } from '../src/ai/AIEvaluator';
import { CardValue } from '../src/ai/CardValue';
import { DataLoader } from '../src/core/DataLoader';
import { createRotationState, getAdjacentCells, getCell, getObjectPosition, getVisibleLevel, levelAngle, rotateSector } from '../src/core/SolarSystemPosition';
import { Card, DiskName, FreeActionType, Game, InteractionState, Probe, ProbeState, RevenueType, SectorNumber, TechnologyCategory } from '../src/core/types';
import { freeActionTimes, playCardWarning, revenueGain } from '../src/core/expansionCards';
import { getInteractionLabel } from '../src/core/types';
import { keepCardCondition, resolveAfterGains } from '../src/systems/ExpansionCardEffects';
import { ProbeSystem } from '../src/systems/ProbeSystem';
import { ResourceSystem } from '../src/systems/ResourceSystem';
import { InteractionChoices } from '../src/engine/InteractionChoices';
import { ScoreManager } from '../src/engine/ScoreManager';
import { GameSession } from '../src/session/GameSession';
import { CardSystem } from '../src/systems/CardSystem';
import { probeCells } from '../src/core/missionConditions';
import { ScanSystem } from '../src/systems/ScanSystem';
import { TechnologySystem } from '../src/systems/TechnologySystem';
import { createTestGame, getPlayer, mockFetchFromPublic } from './helpers/gameFixture';

/** Cartes du paquet principal de l'extension (main_ext1.csv) : effets nouveaux, joués par la session et par les robots */

const P1 = 'player_0';
const P2 = 'player_1';
let EXT: Card[];

beforeAll(async () => {
  const spy = mockFetchFromPublic();
  EXT = await DataLoader.loadCards('cards/main_ext1.csv');
  spy.mockRestore();
});

const ext = (n: number): Card => EXT.find(c => c.id === `EXT.${n}`)!;

const rotation = (game: Game) => {
  const s = game.board.solarSystem;
  return createRotationState(s.rotationAngleLevel1, s.rotationAngleLevel2, s.rotationAngleLevel3);
};

/** Case absolue d'un objet du système solaire */
const cellOf = (game: Game, objectId: string): { disk: DiskName; sector: SectorNumber } => {
  const s = game.board.solarSystem;
  const pos = getObjectPosition(objectId, s.rotationAngleLevel1, s.rotationAngleLevel2, s.rotationAngleLevel3, s.extraCelestialObjects)!;
  return { disk: pos.disk, sector: pos.absoluteSector as SectorNumber };
};

/** Sonde d'un joueur posée sur une case absolue (position relative à l'anneau visible, comme le moteur) */
const placeProbe = (game: Game, ownerId: string, cell: { disk: DiskName; sector: SectorNumber }, id = `probe-${ownerId}-${cell.disk}${cell.sector}`): Probe => {
  const r = rotation(game);
  const level = getVisibleLevel(cell.disk, cell.sector, r, game.board.solarSystem.extraCelestialObjects);
  const probe: Probe = {
    id, ownerId, position: { x: 0, y: 0 }, state: ProbeState.IN_SOLAR_SYSTEM, isOrbiter: false, isLander: false,
    solarPosition: { disk: cell.disk, sector: rotateSector(cell.sector, -levelAngle(r, level)), level },
  };
  getPlayer(game, ownerId).probes.push(probe);
  game.board.solarSystem.probes.push({ ...probe });
  return probe;
};

/** Orbiteur d'un joueur sur une planète */
const placeOrbiter = (game: Game, ownerId: string, planetId: string): Probe => {
  const probe: Probe = { id: `orbiter-${ownerId}-${planetId}`, ownerId, position: { x: 0, y: 0 }, state: ProbeState.IN_ORBIT, isOrbiter: true, isLander: false, planetId, solarPosition: { disk: 'A', sector: 1, level: 0 } };
  getPlayer(game, ownerId).probes.push(probe);
  game.board.planets.find(p => p.id === planetId)!.orbiters.push({ ...probe });
  return probe;
};

/** Atterrisseur d'un joueur posé sur une planète */
const placeLander = (game: Game, ownerId: string, planetId: string): Probe => {
  const probe: Probe = { id: `lander-${ownerId}-${planetId}`, ownerId, position: { x: 0, y: 0 }, state: ProbeState.LANDED, isOrbiter: false, isLander: true, planetId, solarPosition: { disk: 'A', sector: 1, level: 0 } };
  getPlayer(game, ownerId).probes.push(probe);
  game.board.planets.find(p => p.id === planetId)!.landers.push({ ...probe });
  return probe;
};

/** Signal du joueur marqué dans un secteur (premier emplacement libre) */
const markSignal = (game: Game, playerId: string, sectorIndex: number) => {
  const sector = game.board.sectors[sectorIndex];
  sector.signals = sector.signals.map(s => s);
  const index = sector.signals.findIndex(s => !s.marked);
  sector.signals[index] = { ...sector.signals[index], marked: true, markedBy: playerId };
};

const ownSignals = (game: Game, sectorIndex: number, playerId = P1) => game.board.sectors[sectorIndex].signals.filter(s => s.markedBy === playerId).length;

/** Joue une carte de l'extension par la session (main du joueur, 10 crédits) */
const play = (game: Game, n: number) => {
  const player = getPlayer(game, P1);
  player.cards.push(ext(n));
  player.credits = Math.max(player.credits, 10);
  player.hasPerformedMainAction = false;
  const res = GameSession.dispatch(game, P1, { type: 'PLAY_CARD', cardId: `EXT.${n}` });
  expect(res.error).toBeUndefined();
  return res;
};
const choose = (game: Game, choice: Parameters<typeof GameSession.dispatch>[2] & { type: 'CHOOSE' } extends { choice: infer C } ? C : never) => {
  const res = GameSession.dispatch(game, P1, { type: 'CHOOSE', choice });
  expect(res.error).toBeUndefined();
  return res.game;
};
/** Menu des gains : choisit l'option de ce type d'interaction */
const pick = (game: Game, type: InteractionState['type']) => {
  const menu = game.interaction as Extract<InteractionState, { type: 'CHOOSING_BONUS_ACTION' }>;
  return choose(game, { kind: 'MENU', index: menu.choices.findIndex(c => !c.done && c.state.type === type) });
};
const skip = (game: Game) => GameSession.dispatch(game, P1, { type: 'SKIP' }).game;
const inHand = (game: Game, n: number) => getPlayer(game, P1).cards.some(c => c.id === `EXT.${n}`);
const discarded = (game: Game, n: number) => game.decks.discardPile.some(c => c.id === `EXT.${n}`);
const messages = (res: { entries: { message: string }[] }) => res.entries.map(e => e.message).join('\n');

/** Résout une file d'interactions pour le robot P1 */
const robot = (game: Game, queue: InteractionState[]) => AIController.processInteractionQueue(game, queue, 'seq', getPlayer(game, P1));

let game: Game;
beforeEach(async () => {
  game = await createTestGame();
  game.currentPlayerIndex = 0;
});

describe('Lecture des cartes', () => {
  test('identifiants EXT.1 à EXT.42, gains existants et codes nouveaux lus', () => {
    expect(EXT.map(c => c.id)).toEqual(Array.from({ length: 42 }, (_, i) => `EXT.${i + 1}`));
    expect(ext(3).immediateEffects).toEqual([{ type: 'GAIN', target: 'SIGNAL_TOKEN', value: 3 }]);
    expect(ext(30).immediateEffects).toContainEqual({ type: 'ACTION', target: 'ORBIT', value: 1 });
    expect(ext(34).immediateEffects).toEqual([{ type: 'GAIN', target: 'RESERVATION', value: 1 }]);
    expect(ext(8).passiveEffects).toEqual([{ type: 'SCORE_PER_RESERVE', target: 'data', value: 3 }]);
    expect(ext(22).passiveEffects).toEqual([{ type: 'SIGNAL_IN_SECTOR_WITH', target: '3', value: 2 }, { type: 'NO_DATA', value: true }]);
    expect(ext(17).passiveEffects).toEqual([{ type: 'SPEND_CREDITS_FOR', value: 2 }]);
    expect(ext(1).passiveEffects).toEqual([{ type: 'KEEP_CARD_IF', target: 'land_landed_planet', value: 1 }]);
    expect(ext(2).passiveEffects).toEqual([{ type: 'REVEAL_SYMBOL_CARDS_FOR_BONUS', value: true }]);
    expect(ext(21).permanentEffects.map(e => e.type)).toEqual(['GAIN_ON_VISIT_ORBITED', 'GAIN_ON_VISIT_ORBITED']);
    expect(ext(33).permanentEffects.map(e => e.type)).toEqual(['GAIN_ON_PASS']);
    expect(CardSystem.parseRewards(['signaltoken', '1'])).toEqual({ signalToken: 1 });
  });
});

describe('Conditions de mission (EXT.7, 9, 11, 16, 28, 35, 41, 42)', () => {
  const met = (mission: string) => CardSystem.evaluateMission(game, P1, mission);

  test('Sondes Jumelles : 2 sondes sur 2 planètes différentes, Terre exclue', () => {
    placeProbe(game, P1, cellOf(game, 'earth'));
    placeProbe(game, P1, cellOf(game, 'mars'));
    expect(met('GAIN_IF_PROBES_ON_PLANETS:2:credit:2')).toBeNull();
    placeProbe(game, P1, cellOf(game, 'venus'));
    const snapshot = JSON.stringify(game);
    expect(met('GAIN_IF_PROBES_ON_PLANETS:2:credit:2')).toEqual({ credits: 2 });
    expect(JSON.stringify(game)).toBe(snapshot);
  });

  test('Lunar Crater Radio Telescope : 3 couvertures du joueur', () => {
    game.board.sectors[0].coveredBy = [P1, P1];
    expect(met('GAIN_IF_COVERED:any3:media:3')).toBeNull();
    game.board.sectors[3].coveredBy = [P2, P1];
    expect(met('GAIN_IF_COVERED:any3:media:3')).toEqual({ media: 3 });
  });

  test("Sonde Psyche : une sonde sur un champ d'astéroïdes, où qu'il soit", () => {
    expect(met('GAIN_IF_PROBE_ON_ANY_ASTEROID:pv:3:energy:2')).toBeNull();
    const r = rotation(game);
    const disks: DiskName[] = ['A', 'B', 'C', 'D', 'E'];
    const asteroid = disks.flatMap(disk => Array.from({ length: 8 }, (_, i) => ({ disk, sector: (i + 1) as SectorNumber })))
      .find(cell => getCell(cell.disk, cell.sector, r, game.board.solarSystem.extraCelestialObjects)?.hasAsteroid)!;
    placeProbe(game, P1, asteroid);
    expect(met('GAIN_IF_PROBE_ON_ANY_ASTEROID:pv:3:energy:2')).toEqual({ pv: 3, energy: 2 });
  });

  test('Astronaut Training Experience et Restructuration : ressources à zéro', () => {
    const player = getPlayer(game, P1);
    player.mediaCoverage = 1;
    expect(met('GAIN_IF_ZERO:media:pv:2:media:1')).toBeNull();
    player.mediaCoverage = 0;
    expect(met('GAIN_IF_ZERO:media:pv:2:media:1')).toEqual({ pv: 2, media: 1 });
    player.credits = 0; player.energy = 0;
    expect(met('GAIN_IF_ZERO:credits&energy&hand:media:2:anycard:1')).toBeNull();
    player.cards = [];
    expect(met('GAIN_IF_ZERO:credits&energy&hand:media:2:anycard:1')).toEqual({ media: 2, anycard: 1 });
  });

  test("Archives des Exoplanètes : 12 données entre la réserve et l'ordinateur", () => {
    const player = getPlayer(game, P1);
    player.data = 5;
    const slots = Object.values(player.dataComputer.slots).slice(0, 6);
    slots.forEach(slot => { player.dataComputer.slots[slot.id] = { ...slot, filled: true }; });
    expect(met('GAIN_IF_DATA_TOTAL:12:energy:1')).toBeNull();
    player.data = 6;
    expect(met('GAIN_IF_DATA_TOTAL:12:energy:1')).toEqual({ energy: 1 });
  });

  test('Etude des Exoplanètes : un signal dans un secteur de chaque couleur', () => {
    const colors = [...new Set(game.board.sectors.map(s => s.color))];
    colors.slice(0, -1).forEach(color => markSignal(game, P1, game.board.sectors.findIndex(s => s.color === color)));
    expect(met('GAIN_IF_SIGNAL_COLORS:pv:4')).toBeNull();
    markSignal(game, P1, game.board.sectors.findIndex(s => s.color === colors[colors.length - 1]));
    expect(met('GAIN_IF_SIGNAL_COLORS:pv:4')).toEqual({ pv: 4 });
  });

  test('Réseau LOFAR : un signal ou une couverture dans chacun des secteurs', () => {
    game.board.sectors.slice(1).forEach((_, i) => markSignal(game, P1, i + 1));
    expect(met('GAIN_IF_EVERY_SECTOR:pv:8')).toBeNull();
    game.board.sectors[0].coveredBy = [P1];
    expect(met('GAIN_IF_EVERY_SECTOR:pv:8')).toEqual({ pv: 8 });
  });

  test('Astronaut Training Experience jouée : mission réclamée une seule fois quand la condition est remplie', () => {
    let state = play(game, 16).game;
    const mission = getPlayer(state, P1).missions.find(m => m.cardId === 'EXT.16')!;
    getPlayer(state, P1).mediaCoverage = 0;
    const res = GameSession.dispatch(state, P1, { type: 'CLAIM_MISSION', missionId: mission.id, requirementId: mission.requirements[0].id! });
    expect(res.error).toBeUndefined();
    state = res.game;
    expect(getPlayer(state, P1).mediaCoverage).toBe(1);
  });
});

describe('Missions déclenchables (EXT.21, EXT.33)', () => {
  test("Ravitaillement Orbital : visite d'une planète où le joueur a un orbiteur", () => {
    let state = play(game, 21).game;
    placeOrbiter(state, P1, 'mars');
    const mars = cellOf(state, 'mars');
    const from = getAdjacentCells(mars.disk, mars.sector)[0];
    const probe = placeProbe(state, P1, { disk: from.disk as DiskName, sector: from.sector as SectorNumber });
    getPlayer(state, P1).energy = 5;
    const res = GameSession.dispatch(state, P1, { type: 'MOVE_PROBE', probeId: probe.id, disk: mars.disk, sector: mars.sector });
    expect(res.error).toBeUndefined();
    state = res.game;
    expect(getPlayer(state, P1).missions.find(m => m.cardId === 'EXT.21')!.fulfillableRequirementIds).toHaveLength(1);
  });

  test('Ravitaillement Orbital : sans orbiteur sur la planète visitée, rien', () => {
    let state = play(game, 21).game;
    const mars = cellOf(state, 'mars');
    const from = getAdjacentCells(mars.disk, mars.sector)[0];
    const probe = placeProbe(state, P1, { disk: from.disk as DiskName, sector: from.sector as SectorNumber });
    getPlayer(state, P1).energy = 5;
    state = GameSession.dispatch(state, P1, { type: 'MOVE_PROBE', probeId: probe.id, disk: mars.disk, sector: mars.sector }).game;
    expect(getPlayer(state, P1).missions.find(m => m.cardId === 'EXT.21')!.fulfillableRequirementIds).toHaveLength(0);
  });

  test('Lancement Retardé : passer propose le cercle de la mission, réclamé pour 1 sonde', () => {
    let state = play(game, 33).game;
    getPlayer(state, P1).hasPerformedMainAction = false;
    const keep = CardSystem.getHandCards(getPlayer(state, P1)).slice(0, 4).map(c => c.id);
    const before = getPlayer(state, P1).probes.length;
    const res = GameSession.dispatch(state, P1, { type: 'PASS', cardsToKeep: keep });
    expect(res.error).toBeUndefined();
    state = res.game;
    expect(state.interaction?.type).toBe('CHOOSING_MISSION_REQUIREMENT');
    const offer = state.interaction as Extract<InteractionState, { type: 'CHOOSING_MISSION_REQUIREMENT' }>;
    state = choose(state, { kind: 'MISSION', missionId: offer.options[0].missionId, requirementId: offer.options[0].requirementId });
    expect(getPlayer(state, P1).probes.length).toBe(before + 1);
  });
});

describe('Décomptes de fin de partie (EXT.8, 10, 31, 39)', () => {
  test('réserve de données et de médias, planètes avec atterrisseurs ou orbiteurs (pas les lunes)', () => {
    const player = getPlayer(game, P1);
    player.playedCards = [ext(8), ext(10), ext(31), ext(39)];
    player.data = 2;
    player.mediaCoverage = 6;
    const lander = (planetId: string, id: string): Probe => ({ id, ownerId: P1, position: { x: 0, y: 0 }, state: ProbeState.LANDED, isOrbiter: false, isLander: true, planetId, solarPosition: { disk: 'A', sector: 1, level: 0 } });
    const mars = game.board.planets.find(p => p.id === 'mars')!;
    mars.landers = [lander('mars', 'l1'), lander('mars', 'l2')];
    game.board.planets.find(p => p.id === 'venus')!.orbiters = [{ ...lander('venus', 'o1'), state: ProbeState.IN_ORBIT }];
    game.board.planets.find(p => p.id === 'jupiter')!.satellites![0].landers = [lander('io', 'l3')];
    const snapshot = JSON.stringify(game);
    // 2 × 3 (données) + 6 × 1 (médias) + 1 × 6 (Mars : 2 atterrisseurs) + 2 × 2 (Mars, Vénus ; la lune ne compte pas)
    expect(ScoreManager.calculateFinalScore(game, P1).missionEndGame).toBe(6 + 6 + 6 + 4);
    expect(JSON.stringify(game)).toBe(snapshot);
  });
});

describe('Gains calculés au moment de jouer', () => {
  test('Meilleurs Panneaux Solaires : 1 énergie par sonde dans l\'espace si 0 énergie, sinon rien (signalé)', () => {
    placeProbe(game, P1, cellOf(game, 'mars'));
    placeProbe(game, P1, cellOf(game, 'venus'));
    getPlayer(game, P1).energy = 0;
    expect(getPlayer(play(game, 27).game, P1).energy).toBe(2);
    getPlayer(game, P1).energy = 1;
    const res = play(game, 27);
    expect(getPlayer(res.game, P1).energy).toBe(1);
    expect(messages(res)).toContain("a encore de l'énergie : la carte ne rapporte rien");
  });

  test('Orbiteur Akatsuki : 1 donnée par technologie Informatique, puis une mise en orbite', () => {
    const tech = game.board.technologyBoard.categorySlots!.find(s => s.category === TechnologyCategory.COMPUTING)!.technologies[0];
    getPlayer(game, P1).technologies = [{ ...tech }];
    getPlayer(game, P1).data = 0;
    placeProbe(game, P1, cellOf(game, 'mars'));
    const state = play(game, 30).game;
    expect(getPlayer(state, P1).data).toBe(1);
    expect(state.interaction?.type).toBe('ORBITING_PROBE');
    const orbited = choose(state, { kind: 'PLANET', planetId: 'mars' });
    expect(getPlayer(orbited, P1).probes.some(p => p.state === ProbeState.IN_ORBIT && p.planetId === 'mars')).toBe(true);
  });

  test('Investissement du Secteur Privé : 1 carte par technologie du type le plus possédé', () => {
    const slots = game.board.technologyBoard.categorySlots!;
    const of = (category: TechnologyCategory, i: number) => ({ ...slots.find(s => s.category === category)!.technologies[i] });
    getPlayer(game, P1).technologies = [of(TechnologyCategory.EXPLORATION, 0), of(TechnologyCategory.EXPLORATION, 1), of(TechnologyCategory.OBSERVATION, 0)];
    const hand = CardSystem.getHandCards(getPlayer(game, P1)).length;
    const state = play(game, 34).game;
    // Main : la carte jouée sort, 2 cartes piochées ; puis la réservation
    expect(CardSystem.getHandCards(getPlayer(state, P1))).toHaveLength(hand + 2);
    expect(state.interaction?.type).toBe('RESERVING_CARD');
  });

  test('Recherche sous Contrat : média à 0, technologie déjà recherchée par un autre joueur', () => {
    getPlayer(game, P1).mediaCoverage = 5;
    const res = play(game, 18);
    expect(getPlayer(res.game, P1).mediaCoverage).toBe(0);
    expect(messages(res)).toContain('perd 5 Médias');
  });

  test('Concours d\'Idées MUREP : main défaussée, puis 1 média et 2 cartes', () => {
    const before = CardSystem.getHandCards(getPlayer(game, P1)).map(c => c.id);
    const state = play(game, 32).game;
    const hand = CardSystem.getHandCards(getPlayer(state, P1));
    expect(hand).toHaveLength(2);
    expect(hand.some(c => before.includes(c.id))).toBe(false);
    expect(before.every(id => state.decks.discardPile.some(c => c.id === id))).toBe(true);
  });

  test('Manœuvre de Survol : 3 PV tout de suite si 2 planètes déjà visitées ce tour-ci, sinon au déplacement', () => {
    getPlayer(game, P1).visitedPlanetsThisTurn = ['earth', 'mars'];
    const score = getPlayer(game, P1).score;
    expect(getPlayer(play(game, 12).game, P1).score).toBe(score + 3);
    getPlayer(game, P1).visitedPlanetsThisTurn = ['earth'];
    let state = play(game, 12).game;
    expect(getPlayer(state, P1).activeBuffs.some(b => b.type === 'VISIT_DISTINCT_PLANETS')).toBe(true);
    const mars = cellOf(state, 'mars');
    const from = getAdjacentCells(mars.disk, mars.sector)[0];
    const probe = placeProbe(state, P1, { disk: from.disk as DiskName, sector: from.sector as SectorNumber });
    state = GameSession.dispatch(state, P1, { type: 'MOVE_PROBE', probeId: probe.id, disk: mars.disk, sector: mars.sector }).game;
    expect(getPlayer(state, P1).score).toBeGreaterThanOrEqual(score + 3);
    expect(getPlayer(state, P1).activeBuffs.some(b => b.type === 'VISIT_DISTINCT_PLANETS')).toBe(false);
  });
});

describe('Effets lus après les gains de la carte', () => {
  test('Atterrisseur Réutilisable : pose sur une planète avec un atterrisseur (adversaire) → la carte revient en main', () => {
    placeProbe(game, P1, cellOf(game, 'mars'));
    placeLander(game, P2, 'mars');
    let state = play(game, 1).game;
    expect(state.interaction?.type).toBe('LANDING_PROBE');
    // La trace de vie de Mars passe avant l'effet de la carte : le robot la place
    getPlayer(state, P1).type = 'robot';
    const res = GameSession.dispatch(state, P1, { type: 'CHOOSE', choice: { kind: 'PLANET', planetId: 'mars' } });
    state = res.game;
    expect(inHand(state, 1)).toBe(true);
    expect(discarded(state, 1)).toBe(false);
    expect(messages(res)).toContain('reprend "Atterrisseur Réutilisable" en main');
  });

  test('Atterrisseur Réutilisable : un orbiteur mais pas d\'atterrisseur → défaussée', () => {
    placeProbe(game, P1, cellOf(game, 'mars'));
    placeOrbiter(game, P2, 'mars');
    const played = play(game, 1).game;
    getPlayer(played, P1).type = 'robot';
    const state = choose(played, { kind: 'PLANET', planetId: 'mars' });
    expect(inHand(state, 1)).toBe(false);
    expect(discarded(state, 1)).toBe(true);
  });

  test("Mission d'Entretien : sonde adjacente à la Terre après le déplacement → en main ; sinon défaussée", () => {
    const earth = cellOf(game, 'earth');
    const adjacent = getAdjacentCells(earth.disk, earth.sector)[0];
    const withProbe = structuredClone(game);
    placeProbe(withProbe, P1, { disk: adjacent.disk as DiskName, sector: adjacent.sector as SectorNumber });
    expect(inHand(skip(play(withProbe, 5).game), 5)).toBe(true);
    const without = skip(play(game, 5).game);
    expect(inHand(without, 5)).toBe(false);
  });

  test('Lanceur Réutilisable : un autre joueur a une sonde sur Terre → en main', () => {
    expect(inHand(play(game, 14).game, 14)).toBe(false);
    placeProbe(game, P2, cellOf(game, 'earth'));
    expect(inHand(play(game, 14).game, 14)).toBe(true);
  });

  test("Diffusion en Direct de l'Atterrissage : signal dans le secteur de la planète où la sonde s'est posée", () => {
    placeProbe(game, P1, cellOf(game, 'mars'));
    const sectorIndex = cellOf(game, 'mars').sector - 1;
    const before = ownSignals(game, sectorIndex);
    let state = pick(play(game, 6).game, 'LANDING_PROBE');
    getPlayer(state, P1).type = 'robot';
    state = choose(state, { kind: 'PLANET', planetId: 'mars' });
    expect(ownSignals(state, sectorIndex)).toBe(before + 1);
  });

  test('Ingénierie Itérative : le bonus de la tuile acquise est gagné une deuxième fois', () => {
    let state = play(game, 15).game;
    while (state.interaction && state.interaction.type !== 'ACQUIRING_TECH') {
      state = state.interaction.type === 'CHOOSING_BONUS_ACTION' ? choose(state, { kind: 'MENU', index: 0 }) : skip(state);
    }
    const tech = TechnologySystem.acquirableTechs(state, P1, {}).find(t => (t.bonus.pv ?? 0) > 0 && t.type !== TechnologyCategory.COMPUTING)!;
    const score = getPlayer(state, P1).score;
    const res = GameSession.dispatch(state, P1, { type: 'CHOOSE', choice: { kind: 'TECH', techId: tech.id } });
    expect(res.error).toBeUndefined();
    expect(getPlayer(res.game, P1).score).toBeGreaterThanOrEqual(score + 2 * tech.bonus.pv!);
    expect(messages(res)).toContain('gagne à nouveau le bonus');
  });

  test('Rendez-vous Spatial : 3 PV si une sonde du joueur partage sa case avec une autre sonde', () => {
    const cell = cellOf(game, 'venus');
    placeProbe(game, P1, cell);
    const score = getPlayer(game, P1).score;
    expect(getPlayer(skip(play(game, 38).game), P1).score).toBe(score);
    placeProbe(game, P2, cell);
    expect(getPlayer(skip(play(game, 38).game), P1).score).toBe(score + 3);
  });
});

describe('Signaux sans donnée (EXT.22, EXT.37)', () => {
  test('Satellite TESS : 2 signaux dans un secteur où le joueur a 3 signaux, sans donnée', () => {
    [0, 0, 0, 2].forEach(i => markSignal(game, P1, i));
    getPlayer(game, P1).data = 0;
    let state = pick(play(game, 22).game, 'SELECTING_SCAN_SECTOR');
    expect(state.interaction).toMatchObject({ type: 'SELECTING_SCAN_SECTOR', minOwnSignals: 3, noData: true });
    expect(GameSession.dispatch(state, P1, { type: 'CHOOSE', choice: { kind: 'SECTOR', sectorId: game.board.sectors[2].id } }).error).toContain('au moins 3 signaux');
    state = choose(state, { kind: 'SECTOR', sectorId: game.board.sectors[0].id });
    if (state.interaction?.type === 'CHOOSING_BONUS_ACTION') state = pick(state, 'SELECTING_SCAN_SECTOR');
    state = choose(state, { kind: 'SECTOR', sectorId: game.board.sectors[0].id });
    expect(ownSignals(state, 0)).toBeGreaterThanOrEqual(5);
    expect(getPlayer(state, P1).data).toBe(0);
  });

  test('Satellite TESS : aucun secteur avec 3 signaux → signaux perdus (historique)', () => {
    const res = play(game, 22);
    expect(res.game.interaction).toBeUndefined();
    expect(messages(res)).toContain('perd 2 signaux');
  });

  test('Satellite Pandora : 1 signal dans chaque secteur où le joueur a un signal, sans donnée', () => {
    [1, 4].forEach(i => markSignal(game, P1, i));
    getPlayer(game, P1).data = 0;
    const state = play(game, 37).game;
    expect([ownSignals(state, 1), ownSignals(state, 4), ownSignals(state, 0)]).toEqual([2, 2, 0]);
    expect(getPlayer(state, P1).data).toBe(0);
  });

  test("Satellite Pandora sans signal : rien, l'historique le dit", () => {
    expect(messages(play(game, 37))).toContain("n'a aucun signal");
  });
});

describe('Cartes à choix (EXT.2, 17, 19, 20, 28, 29)', () => {
  const card = (id: string, freeAction: FreeActionType, revenue = RevenueType.CREDIT): Card => ({ ...ext(40), id, name: id, freeAction, revenue });

  test('Satellites TDRS : le symbole choisi, 1 gain par carte de la main qui le porte (cartes révélées)', () => {
    getPlayer(game, P1).cards = [card('a', FreeActionType.MEDIA), card('b', FreeActionType.MEDIA), card('c', FreeActionType.DATA)];
    getPlayer(game, P1).mediaCoverage = 0;
    const state = play(game, 2).game;
    expect(state.interaction?.type).toBe('CHOOSING_FREE_ACTION_SYMBOL');
    const snapshot = JSON.stringify(state);
    const res = InteractionChoices.revealSymbolCards(state, P1, state.interaction as never, 0);
    expect(JSON.stringify(state)).toBe(snapshot);
    expect(getPlayer(res.updatedGame, P1).mediaCoverage).toBe(2);
    expect(getPlayer(res.updatedGame, P1).cards.filter(c => c.isRevealed).map(c => c.id)).toEqual(['a', 'b']);
    expect(InteractionChoices.revealSymbolCards(state, P1, state.interaction as never, 5).error).toBeDefined();
    expect(getPlayer(choose(state, { kind: 'MENU', index: 0 }), P1).mediaCoverage).toBe(2);
    expect(getPlayer(robot(state, [state.interaction!]).updatedGame, P1).mediaCoverage).toBe(2);
  });

  test('Couverture Médiatique Payante : 2 crédits dépensés → 4 PV et 4 médias', () => {
    const state = play(game, 17).game;
    getPlayer(state, P1).credits = 3;
    getPlayer(state, P1).mediaCoverage = 0;
    const score = getPlayer(state, P1).score;
    const after = choose(state, { kind: 'MENU', index: 2 });
    expect([getPlayer(after, P1).credits, getPlayer(after, P1).score - score, getPlayer(after, P1).mediaCoverage]).toEqual([1, 4, 4]);
    expect(InteractionChoices.spendCredits(state, P1, state.interaction as never, 4).error).toBeDefined();
    expect(getPlayer(choose(state, { kind: 'MENU', index: 0 }), P1).credits).toBe(3);
    expect(getPlayer(robot(state, [state.interaction!]).updatedGame, P1).credits).toBeLessThanOrEqual(3);
  });

  test('Nouvelle Mission : orbiteur retiré, sonde sur la case de la planète (hors limite) ; sans orbiteur, signalé', () => {
    expect(messages(play(game, 19))).toContain("n'a aucun orbiteur");
    placeOrbiter(game, P1, 'mars');
    const state = play(game, 19).game;
    expect(state.interaction?.type).toBe('ORBITER_TO_PROBE');
    expect(GameSession.dispatch(state, P1, { type: 'CHOOSE', choice: { kind: 'PLANET', planetId: 'venus' } }).error).toBeDefined();
    const after = choose(state, { kind: 'PLANET', planetId: 'mars' });
    const probe = getPlayer(after, P1).probes.find(p => p.id === 'orbiter-player_0-mars')!;
    expect(probe.state).toBe(ProbeState.IN_SOLAR_SYSTEM);
    expect(probeCells(after, getPlayer(after, P1)).some(cell => cell.planetId === 'mars')).toBe(true);
    expect(after.board.planets.find(p => p.id === 'mars')!.orbiters).toHaveLength(0);
    expect(after.board.solarSystem.probes.some(p => p.id === probe.id)).toBe(true);
    expect(getPlayer(robot(state, [state.interaction!]).updatedGame, P1).probes.find(p => p.id === probe.id)!.state).toBe(ProbeState.IN_SOLAR_SYSTEM);
  });

  test('Mission Accomplie : carte non extraterrestre défaussée, son action gratuite 3 fois', () => {
    getPlayer(game, P1).cards = [card('d', FreeActionType.DATA), { ...card('alien', FreeActionType.DATA), id: 'ET.1' }];
    getPlayer(game, P1).data = 0;
    const state = play(game, 20).game;
    expect(state.interaction?.type).toBe('DISCARDING_FOR_TRIPLE_ACTION');
    expect(GameSession.dispatch(state, P1, { type: 'CHOOSE', choice: { kind: 'CARD', cardId: 'ET.1' } }).error).toBeDefined();
    const after = choose(state, { kind: 'CARD', cardId: 'd' });
    expect(getPlayer(after, P1).data).toBe(3);
    expect(after.decks.discardPile.some(c => c.id === 'd')).toBe(true);
    expect(getPlayer(robot(state, [state.interaction!]).updatedGame, P1).data).toBe(3);
  });

  test('Restructuration : cartes défaussées pour leur revenu, puis mission remplie avec 0 crédit, 0 énergie et main vide', () => {
    getPlayer(game, P1).cards = [card('c1', FreeActionType.DATA, RevenueType.CREDIT), card('e1', FreeActionType.DATA, RevenueType.ENERGY)];
    let state = play(game, 28).game;
    getPlayer(state, P1).credits = 0;
    getPlayer(state, P1).energy = 0;
    expect(state.interaction?.type).toBe('DISCARDING_FOR_REVENUES');
    const snapshot = JSON.stringify(state);
    const res = InteractionChoices.discardForRevenues(state, P1, state.interaction as never, ['c1', 'e1']);
    expect(JSON.stringify(state)).toBe(snapshot);
    expect([getPlayer(res.updatedGame, P1).credits, getPlayer(res.updatedGame, P1).energy]).toEqual([1, 1]);
    expect(InteractionChoices.discardForRevenues(state, P1, state.interaction as never, ['x']).error).toBeDefined();
    state = choose(state, { kind: 'CARDS', cardIds: [] });
    const mission = getPlayer(state, P1).missions.find(m => m.cardId === 'EXT.28')!;
    expect(CardSystem.isRequirementClaimable(state, P1, mission, mission.requirements[0].id!)).toBe(false);
    getPlayer(state, P1).cards = [];
    expect(CardSystem.isRequirementClaimable(state, P1, mission, mission.requirements[0].id!)).toBe(true);
    expect(robot(res.updatedGame, [{ type: 'DISCARDING_FOR_REVENUES' }]).updatedGame).toBeDefined();
  });

  test('Mission Abandonnée : mission sans cercle recouvert reprise en main, ses cercles retirés, 2 données', () => {
    expect(messages(play(game, 29))).toContain("n'a aucune mission non accomplie");
    let state = play(game, 23).game;
    getPlayer(state, P1).data = 0;
    const buffs = getPlayer(state, P1).permanentBuffs.length;
    state = play(state, 29).game;
    expect(state.interaction?.type).toBe('TAKING_BACK_MISSION');
    const mission = getPlayer(state, P1).missions.find(m => m.cardId === 'EXT.23')!;
    const after = choose(state, { kind: 'MISSION', missionId: mission.id });
    expect(inHand(after, 23)).toBe(true);
    expect(getPlayer(after, P1).missions.some(m => m.cardId === 'EXT.23')).toBe(false);
    expect(getPlayer(after, P1).permanentBuffs.length).toBe(buffs - 2);
    expect(getPlayer(after, P1).data).toBe(2);
    expect(InteractionChoices.takeBackMission(state, P1, state.interaction as never, 'inconnue').error).toBeDefined();
    expect(inHand(robot(state, [state.interaction!]).updatedGame, 23)).toBe(true);
  });

  test('ScanSystem : un secteur avec trop peu de signaux est refusé pour EXT.22', () => {
    expect(ScanSystem.validateScanSectorSelection(game, P1, { type: 'SELECTING_SCAN_SECTOR', color: game.board.sectors[0].color, minOwnSignals: 3 }, game.board.sectors[0].id).valid).toBe(false);
  });
});

describe('Avertissement avant de jouer une carte qui ne rapporterait rien', () => {
  test("EXT.27 avec de l'énergie ou sans sonde, EXT.19 sans orbiteur, EXT.20 sans autre carte, EXT.29 sans mission", () => {
    const player = getPlayer(game, P1);
    player.energy = 1;
    expect(playCardWarning(game, player, ext(27))).toContain("encore de l'énergie");
    player.energy = 0;
    expect(playCardWarning(game, player, ext(27))).toContain('aucune sonde');
    placeProbe(game, P1, cellOf(game, 'mars'));
    expect(playCardWarning(game, player, ext(27))).toBeNull();
    expect(playCardWarning(game, player, ext(19))).toContain('aucun orbiteur');
    placeOrbiter(game, P1, 'venus');
    expect(playCardWarning(game, player, ext(19))).toBeNull();
    player.cards = [ext(20)];
    expect(playCardWarning(game, player, ext(20))).toContain('aucune autre carte');
    player.cards = [ext(20), ext(40)];
    expect(playCardWarning(game, player, ext(20))).toBeNull();
    player.missions = [];
    expect(playCardWarning(game, player, ext(29))).toContain('aucune mission');
    expect(playCardWarning(game, player, ext(3))).toBeNull();
  });

  test('aperçu des gains : mise en orbite (EXT.30) et réservation (EXT.34)', () => {
    expect(CardSystem.previewImmediateBonuses(ext(30))).toMatchObject({ orbit: 1, media: 1 });
    expect(CardSystem.previewImmediateBonuses(ext(34))).toMatchObject({ revenue: 1 });
  });
});

describe("Robots : valeur des cartes de l'extension", () => {
  test('chaque effet calculé compte dans la valeur de la carte jouée (positif ou négatif)', () => {
    const without = (card: Card) => CardValue.playGain({ ...card, passiveEffects: [] }, DEFAULT_WEIGHTS);
    const positive = [1, 2, 5, 6, 12, 14, 15, 17, 19, 20, 22, 27, 29, 30, 34, 37, 38];
    positive.forEach(n => expect(CardValue.playGain(ext(n), DEFAULT_WEIGHTS)).toBeGreaterThan(without(ext(n))));
    [18, 32].forEach(n => expect(CardValue.playGain(ext(n), DEFAULT_WEIGHTS)).toBeLessThan(without(ext(n))));
    // Effet sans valeur propre (le choix suit la main) : la valeur ne change pas
    expect(CardValue.playGain(ext(28), DEFAULT_WEIGHTS)).toBe(without(ext(28)));
  });
});

describe('Cas limites', () => {
  test('revenu Donnée ou Média gagné une fois ; condition de retour inconnue : fausse', () => {
    expect(revenueGain({ ...ext(1), revenue: RevenueType.DATA })).toEqual({ data: 1 });
    expect(revenueGain({ ...ext(1), revenue: RevenueType.MEDIA })).toEqual({ media: 1 });
    expect(keepCardCondition(game, getPlayer(game, P1), 'inconnue', undefined)).toBe(false);
  });

  test('libellés des interactions des cartes à choix', () => {
    const states: InteractionState[] = [
      { type: 'CHOOSING_FREE_ACTION_SYMBOL' }, { type: 'SPENDING_CREDITS', pv: 2, media: 2 }, { type: 'ORBITER_TO_PROBE' },
      { type: 'DISCARDING_FOR_TRIPLE_ACTION', times: 3 }, { type: 'DISCARDING_FOR_REVENUES' }, { type: 'TAKING_BACK_MISSION', reward: { data: 2 } },
    ];
    states.forEach(state => expect(getInteractionLabel(state)).not.toBe(''));
  });

  test('Mission Accomplie sans carte à défausser : la carte ne rapporte rien (historique)', () => {
    getPlayer(game, P1).cards = [];
    const res = play(game, 20);
    expect(res.game.interaction).toBeUndefined();
    expect(messages(res)).toContain('aucune carte à défausser');
  });

  test('revenu sans ressource : rien ; orbiteur affiché dans un gain', () => {
    expect(revenueGain({ ...ext(1), revenue: RevenueType.UNDEFINED })).toEqual({});
    expect(freeActionTimes(FreeActionType.EXPLORATION_MINOR, 3)).toBeUndefined();
    expect(ResourceSystem.formatBonus({ orbit: 1 })).toEqual(['1 Orbiteur']);
  });

  test('effets lus après les gains : carte déjà hors de la défausse, aucune technologie nouvelle → rien', () => {
    placeProbe(game, P2, cellOf(game, 'earth'));
    const keep = resolveAfterGains(game, P1, { type: 'TRIGGER_CARD_EFFECT', effectType: 'KEEP_CARD_IF', value: 1, target: 'opponent_probe_on_earth', cardId: 'EXT.14', afterGains: true });
    expect(keep.historyEntries).toEqual([]);
    const techIds = getPlayer(game, P1).technologies.map(t => t.id);
    const twice = resolveAfterGains(game, P1, { type: 'TRIGGER_CARD_EFFECT', effectType: 'TECH_TILE_BONUS_TWICE', value: 1, before: techIds, afterGains: true });
    expect(twice.historyEntries).toEqual([]);
  });

  test("Nouvelle Mission : planète sans orbiteur du joueur → erreur de programmation", () => {
    expect(() => ProbeSystem.orbiterToProbe(game, P1, 'mars', 'seq')).toThrow("Impossible de retirer l'orbiteur.");
  });

  test('mise en orbite annoncée sans sonde sur une planète : avertissement', () => {
    expect(ResourceSystem.lostBonusWarning(game, P1, { orbit: 1 })).toContain('mise en orbite');
  });
});

describe('Chaque carte : jouée par la session, coût payé, partie reçue intacte', () => {
  test.each(Array.from({ length: 42 }, (_, i) => i + 1))('EXT.%i', n => {
    const card = ext(n);
    const player = getPlayer(game, P1);
    player.cards.push(card);
    player.credits = 10;
    player.hasPerformedMainAction = false;
    const snapshot = JSON.stringify(game);
    const res = GameSession.dispatch(game, P1, { type: 'PLAY_CARD', cardId: card.id });
    expect(res.error).toBeUndefined();
    expect(JSON.stringify(game)).toBe(snapshot);
    const after = getPlayer(res.game, P1);
    // EXT.17 dépense des crédits dans sa fenêtre : seul le coût de la carte est payé ici
    expect(after.credits).toBe(10 - card.cost);
    expect(after.hasPerformedMainAction).toBe(true);
    expect(CardSystem.getHandCards(after).some(c => c.id === card.id)).toBe(false);
  });
});

describe('Cas particuliers carte par carte', () => {
  test('EXT.1 : atterrisseur déjà présent, même le sien, sur une planète ; une lune ne compte pas', () => {
    const player = getPlayer(game, P1);
    const own = placeLander(game, P1, 'mars');
    const newLander = { ...own, id: 'nouveau' };
    game.board.planets.find(p => p.id === 'mars')!.landers.push(newLander);
    expect(keepCardCondition(game, player, 'land_landed_planet', newLander)).toBe(true);
    // Seul atterrisseur de la planète : la carte est défaussée
    const alone = placeLander(game, P1, 'venus');
    expect(keepCardCondition(game, player, 'land_landed_planet', alone)).toBe(false);
    // Sur une lune (Io), même avec un autre atterrisseur : pas une planète
    const io = { ...own, id: 'io-1', planetId: 'io' };
    game.board.planets.find(p => p.id === 'jupiter')!.satellites![0].landers = [{ ...own, id: 'io-0', planetId: 'io' }, io];
    expect(keepCardCondition(game, player, 'land_landed_planet', io)).toBe(false);
    expect(keepCardCondition(game, player, 'land_landed_planet', undefined)).toBe(false);
  });

  test('EXT.2 : aucune carte de la main ne porte le symbole choisi → rien, aucune carte révélée', () => {
    getPlayer(game, P1).cards = [{ ...ext(40), id: 'x', freeAction: FreeActionType.DATA }];
    getPlayer(game, P1).mediaCoverage = 0;
    const state = play(game, 2).game;
    const res = InteractionChoices.revealSymbolCards(state, P1, state.interaction as never, 0);
    expect(getPlayer(res.updatedGame, P1).mediaCoverage).toBe(0);
    expect(getPlayer(res.updatedGame, P1).cards.some(c => c.isRevealed)).toBe(false);
  });

  test('EXT.3 et EXT.4 : jetons Signal gagnés (3 ; 1 et un déplacement)', () => {
    const tokens = getPlayer(game, P1).signalTokens;
    expect(getPlayer(play(game, 3).game, P1).signalTokens).toBe(tokens + 3);
    const four = play(game, 4).game;
    expect(getPlayer(four, P1).signalTokens).toBe(tokens + 1);
  });

  test('EXT.13 : le jeton Signal arrive après le scan (il ne peut pas servir à ce scan)', () => {
    const tokens = getPlayer(game, P1).signalTokens;
    let state = play(game, 13).game;
    // Scan en cours : pas encore de jeton
    expect(state.interaction).toBeDefined();
    expect(getPlayer(state, P1).signalTokens).toBe(tokens);
    getPlayer(state, P1).type = 'robot';
    state = robot(state, [state.interaction!, ...(state.pendingInteractions ?? [])]).updatedGame;
    expect(getPlayer(state, P1).signalTokens).toBe(tokens + 1);
  });

  test('EXT.14 : sa propre sonde sur Terre ne compte pas, la carte est défaussée', () => {
    placeProbe(game, P1, cellOf(game, 'earth'));
    const player = getPlayer(game, P1);
    expect(keepCardCondition(game, player, 'opponent_probe_on_earth', undefined)).toBe(false);
    placeProbe(game, P2, cellOf(game, 'earth'));
    expect(keepCardCondition(game, player, 'opponent_probe_on_earth', undefined)).toBe(true);
  });

  test('EXT.18 : aucune technologie recherchée par un autre joueur → la carte ne propose aucune tuile', () => {
    getPlayer(game, P2).technologies = [];
    const state = play(game, 18).game;
    expect(getPlayer(state, P1).mediaCoverage).toBe(0);
    let current = state;
    while (current.interaction && current.interaction.type !== 'ACQUIRING_TECH') {
      current = current.interaction.type === 'CHOOSING_BONUS_ACTION' ? choose(current, { kind: 'MENU', index: 0 }) : skip(current);
    }
    if (current.interaction?.type === 'ACQUIRING_TECH') {
      const tech = TechnologySystem.acquirableTechs(current, P1, {})[0];
      expect(GameSession.dispatch(current, P1, { type: 'CHOOSE', choice: { kind: 'TECH', techId: tech.id } }).error).toBeDefined();
    }
    expect(getPlayer(current, P1).technologies).toHaveLength(0);
  });

  test('EXT.23 : lancer une sonde prépare les deux cercles (1 carte, 3 PV)', () => {
    let state = play(game, 23).game;
    getPlayer(state, P1).hasPerformedMainAction = false;
    getPlayer(state, P1).credits = 5;
    const res = GameSession.dispatch(state, P1, { type: 'LAUNCH_PROBE' });
    expect(res.error).toBeUndefined();
    state = res.game;
    expect(getPlayer(state, P1).missions.find(m => m.cardId === 'EXT.23')!.fulfillableRequirementIds).toHaveLength(2);
  });

  test.each([
    [24, TechnologyCategory.EXPLORATION, TechnologyCategory.OBSERVATION],
    [25, TechnologyCategory.OBSERVATION, TechnologyCategory.EXPLORATION],
    [26, TechnologyCategory.COMPUTING, TechnologyCategory.EXPLORATION],
  ])('EXT.%i : une technologie du bon type prépare un cercle ; une autre, rien', (n, right, wrong) => {
    const research = (state: Game, category: TechnologyCategory) => {
      getPlayer(state, P1).hasPerformedMainAction = false;
      getPlayer(state, P1).mediaCoverage = 10;
      const tech = TechnologySystem.acquirableTechs(state, P1, { categories: [category] })[0];
      let res = GameSession.dispatch(state, P1, { type: 'RESEARCH_TECH', techId: tech.id });
      expect(res.error).toBeUndefined();
      if (res.game.interaction?.type === 'SELECTING_COMPUTER_SLOT') res = GameSession.dispatch(res.game, P1, { type: 'CHOOSE', choice: { kind: 'COMPUTER_COLUMN', column: 1 } });
      return res.game;
    };
    const played = play(game, n).game;
    const circles = (state: Game) => getPlayer(state, P1).missions.find(m => m.cardId === `EXT.${n}`)!.fulfillableRequirementIds.length;
    expect(circles(research(played, wrong))).toBe(0);
    expect(circles(research(played, right))).toBe(1);
  });

  test('EXT.30 : sans technologie Informatique, aucune donnée', () => {
    getPlayer(game, P1).technologies = [];
    getPlayer(game, P1).data = 0;
    expect(getPlayer(play(game, 30).game, P1).data).toBe(0);
  });

  test('EXT.32 : main vide → seulement 1 média et 2 cartes', () => {
    getPlayer(game, P1).cards = [];
    getPlayer(game, P1).mediaCoverage = 0;
    const state = play(game, 32).game;
    expect(CardSystem.getHandCards(getPlayer(state, P1))).toHaveLength(2);
    expect(getPlayer(state, P1).mediaCoverage).toBe(1);
  });

  test('EXT.34 : types à égalité → 1 carte par technologie du type (pas la somme) ; aucune technologie → 0', () => {
    const slots = game.board.technologyBoard.categorySlots!;
    const of = (category: TechnologyCategory) => ({ ...slots.find(s => s.category === category)!.technologies[0] });
    getPlayer(game, P1).technologies = [of(TechnologyCategory.EXPLORATION), of(TechnologyCategory.OBSERVATION)];
    const hand = CardSystem.getHandCards(getPlayer(game, P1)).length;
    expect(CardSystem.getHandCards(getPlayer(play(game, 34).game, P1))).toHaveLength(hand + 1);
    // play() a mis la carte dans la main de la partie reçue : elle y est encore, d'où la main de départ + 1
    getPlayer(game, P1).technologies = [];
    expect(CardSystem.getHandCards(getPlayer(play(game, 34).game, P1))).toHaveLength(hand + 1);
  });

  test('EXT.38 : seule sur sa case → pas de PV', () => {
    placeProbe(game, P1, cellOf(game, 'mars'));
    const score = getPlayer(game, P1).score;
    let state = play(game, 38).game;
    getPlayer(state, P1).type = 'robot';
    state = robot(state, [state.interaction!, ...(state.pendingInteractions ?? [])].filter(Boolean)).updatedGame;
    expect(getPlayer(state, P1).score).toBe(score);
  });

  test.each([
    [7, (g: Game) => { placeProbe(g, P1, cellOf(g, 'mars')); placeProbe(g, P1, cellOf(g, 'venus')); }, (p: ReturnType<typeof getPlayer>) => p.credits, 2],
    [9, (g: Game) => { g.board.sectors[0].coveredBy = [P1]; g.board.sectors[1].coveredBy = [P1]; g.board.sectors[2].coveredBy = [P1]; }, (p: ReturnType<typeof getPlayer>) => p.mediaCoverage, 3],
    [35, (g: Game) => { getPlayer(g, P1).data = 6; Object.values(getPlayer(g, P1).dataComputer.slots).slice(0, 6).forEach(s => { getPlayer(g, P1).dataComputer.slots[s.id] = { ...s, filled: true }; }); }, (p: ReturnType<typeof getPlayer>) => p.energy, 1],
    [42, (g: Game) => { g.board.sectors.forEach((_, i) => markSignal(g, P1, i)); }, (p: ReturnType<typeof getPlayer>) => p.score, 8],
  ])('EXT.%i : mission réclamée quand sa condition est remplie, refusée avant', (n, fulfil, read, gain) => {
    let state = play(game, n).game;
    // Gains de la carte (rotation, technologie, sonde, scan…) résolus d'abord par le robot
    if (state.interaction) {
      getPlayer(state, P1).type = 'robot';
      state = robot(state, [state.interaction, ...(state.pendingInteractions ?? [])]).updatedGame;
      state = { ...state, interaction: undefined, pendingInteractions: [] } as Game;
      getPlayer(state, P1).type = 'human';
    }
    const mission = getPlayer(state, P1).missions.find(m => m.cardId === `EXT.${n}`)!;
    const requirementId = mission.requirements[0].id!;
    const claim = (s: Game) => GameSession.dispatch(s, P1, { type: 'CLAIM_MISSION', missionId: mission.id, requirementId });
    const claimable = (s: Game) => CardSystem.isRequirementClaimable(s, P1, getPlayer(s, P1).missions.find(m => m.id === mission.id)!, requirementId);
    expect(claimable(state)).toBe(false);
    getPlayer(state, P1).mediaCoverage = Math.min(getPlayer(state, P1).mediaCoverage, 5);
    fulfil(state);
    expect(claimable(state)).toBe(true);
    const before = read(getPlayer(state, P1));
    const res = claim(state);
    expect(res.error).toBeUndefined();
    state = res.game;
    expect(read(getPlayer(state, P1)) - before).toBe(gain);
    // Cercle recouvert : la mission ne se réclame plus
    expect(getPlayer(state, P1).missions.find(m => m.id === mission.id)?.completedRequirementIds ?? [requirementId]).toContain(requirementId);
  });
});
