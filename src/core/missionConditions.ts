import { AlienBoardType, Game, LifeTraceLocation, LifeTraceType, Player, ProbeState, SectorType, TechnologyCategory } from './types';
import { calculateReachableCells, createRotationState, getAbsoluteSectorForProbe, getAdjacentCells, getCell, getObjectPosition } from './SolarSystemPosition';
import { handCards } from './hand';

/*
 * Conditions des missions conditionnelles (GAIN_IF_…) qui se lisent dans la partie sans passer par les systèmes de règles.
 * Les autres (présence sur une planète, capsule…) sont dans CardSystem.
 */

/** Une condition à vérifier : pour quel joueur, et la cible écrite dans la mission (couleur, planète, quantité…) */
export interface MissionQuery {
  game: Game;
  player: Player;
  target: string | undefined;
}

export type MissionCondition = (query: MissionQuery) => boolean;

const TRACE_COLORS: Record<string, LifeTraceType> = { red: LifeTraceType.RED, blue: LifeTraceType.BLUE, yellow: LifeTraceType.YELLOW };

/** Couleur de trace de vie d'une cible (« red », « blue », « yellow ») */
const traceColor = (target = ''): LifeTraceType | undefined => TRACE_COLORS[target];

/** Secteurs à couvrir par couleur : deux fois, une seule pour le noir */
const COVERED_COLORS: Record<string, { color: SectorType; required: number }> = {
  red: { color: SectorType.RED, required: 2 },
  blue: { color: SectorType.BLUE, required: 2 },
  yellow: { color: SectorType.YELLOW, required: 2 },
  black: { color: SectorType.BLACK, required: 1 },
};

const MAIN_PLANETS = ['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'];

/** Distance à la Terre (en déplacements) à partir de laquelle une sonde est dans l'espace lointain */
const DEEP_SPACE_DISTANCE = 5;

/** Une trace de chaque couleur */
export function hasAllTraceColors(traces: { type: LifeTraceType }[]): boolean {
  return [LifeTraceType.RED, LifeTraceType.YELLOW, LifeTraceType.BLUE].every(color => traces.some(t => t.type === color));
}

/** Plateaux Alien où le joueur a marqué une trace de chaque couleur */
export function boardsWithAllTraceColors(game: Game, playerId: string): number[] {
  return game.board.alienBoards
    .map((board, index) => (hasAllTraceColors(board.lifeTraces.filter(t => t.playerId === playerId)) ? index : -1))
    .filter(index => index !== -1);
}

function rotationOf(game: Game) {
  const solar = game.board.solarSystem;
  return createRotationState(solar.rotationAngleLevel1, solar.rotationAngleLevel2, solar.rotationAngleLevel3);
}

function earthPosition(game: Game) {
  const solar = game.board.solarSystem;
  return getObjectPosition('earth', solar.rotationAngleLevel1, solar.rotationAngleLevel2, solar.rotationAngleLevel3, solar.extraCelestialObjects)!;
}

/** Cases du système solaire où sont les sondes du joueur (dans l'espace, pas en orbite ni posées) */
export function probeCells(game: Game, player: Player): { disk: string; sector: number; planetId?: string; hasAsteroid?: boolean; hasComet?: boolean }[] {
  const rotationState = rotationOf(game);
  return player.probes.flatMap(p => {
    if (p.state !== ProbeState.IN_SOLAR_SYSTEM || !p.solarPosition) return [];
    const absSector = getAbsoluteSectorForProbe(p.solarPosition, rotationState);
    const cell = getCell(p.solarPosition.disk, absSector, rotationState, game.board.solarSystem.extraCelestialObjects);
    return [{ disk: p.solarPosition.disk, sector: absSector, planetId: cell?.planetId, hasAsteroid: cell?.hasAsteroid, hasComet: cell?.hasComet }];
  });
}

/** Données posées dans l'ordinateur du joueur */
export function computerData(player: Player): number {
  return Object.values(player.dataComputer.slots).filter(slot => slot.filled).length;
}

/** Secteurs où le joueur a marqué un signal */
const signaledSectors = ({ game, player }: MissionQuery) => game.board.sectors.filter(s => s.signals.some(sig => sig.markedBy === player.id));

/** Couvertures de ce secteur par le joueur */
const coversOf = (sector: { coveredBy: string[] }, player: Player) => sector.coveredBy.filter(id => id === player.id).length;

export const MISSION_CONDITIONS: Record<string, MissionCondition> = {
  GAIN_IF_3_LANDERS: ({ player }) => player.probes.filter(p => p.state === ProbeState.LANDED && p.planetId && MAIN_PLANETS.includes(p.planetId)).length >= 3,
  GAIN_IF_2_ORBITERS: ({ player }) => player.probes.filter(p => p.state === ProbeState.IN_ORBIT).length >= 2,
  GAIN_IF_COVERED: ({ game, player, target = '' }) => {
    const { sectors } = game.board;
    if (target === 'same') return sectors.some(s => coversOf(s, player) >= 2);
    // EXT.9 : 3 couvertures du joueur, tous secteurs confondus
    if (target === 'any3') return sectors.reduce((n, s) => n + coversOf(s, player), 0) >= 3;
    const wanted = COVERED_COLORS[target];
    return !!wanted && sectors.filter(s => s.color === wanted.color).reduce((n, s) => n + coversOf(s, player), 0) >= wanted.required;
  },
  GAIN_IF_4_SIGNALS: query => signaledSectors(query).length >= 4,
  GAIN_IF_8_MEDIA: ({ player }) => player.mediaCoverage >= 8,
  GAIN_IF_50_PV: ({ player }) => player.score >= 50,
  GAIN_IF_LIFETRACE_BOTH_SPECIES: ({ game, player, target }) => {
    const type = traceColor(target);
    return !!type && [0, 1].every(index => game.board.alienBoards[index].lifeTraces.some(t => t.type === type && t.playerId === player.id));
  },
  GAIN_IF_3_LIFETRACES: ({ game, player, target }) => {
    // Carte 102 : 3 traces de couleurs différentes pour une même espèce
    if (target === 'different') return boardsWithAllTraceColors(game, player.id).length > 0;
    const type = traceColor(target);
    return !!type && player.lifeTraces.filter(t => t.type === type).length >= 3;
  },
  GAIN_IF_PROBE_IN_DEEP_SPACE: ({ game, player }) => {
    const earth = earthPosition(game);
    const reachable = calculateReachableCells(earth.disk, earth.absoluteSector, 100, rotationOf(game), true);
    return probeCells(game, player).some(cell => (reachable.get(`${cell.disk}${cell.sector}`)?.movements ?? 0) >= DEEP_SPACE_DISTANCE);
  },
  GAIN_IF_PROBE_ON_COMET: ({ game, player }) => probeCells(game, player).some(cell => cell.hasComet),
  GAIN_IF_PROBE_ON_ASTEROID: ({ game, player }) => {
    // Champ d'astéroïdes adjacent à la Terre
    const earth = earthPosition(game);
    const adjacent = getAdjacentCells(earth.disk, earth.absoluteSector);
    return probeCells(game, player).some(cell => cell.hasAsteroid && adjacent.some(adj => adj.disk === cell.disk && adj.sector === cell.sector));
  },
  GAIN_IF_EMPTY_HAND: ({ player }) => handCards(player).length === 0,
  // Une planète a à la fois un orbiteur et un atterrisseur du joueur
  GAIN_IF_ORBITER_AND_LANDER: ({ game, player }) => game.board.planets.some(p =>
    p.orbiters.some(o => o.ownerId === player.id) && p.landers.some(l => l.ownerId === player.id)),
  GAIN_IF_3_TECH_OBS: ({ player }) => player.technologies.filter(t => t.type === TechnologyCategory.OBSERVATION).length >= 3,

  // --- Espèces ---

  // ET.21 : une trace de vie Oumuamua posée sur un emplacement payé en Tokens
  GAIN_IF_PAY_FOR_LIFETRACE: ({ game, player }) => {
    const board = game.board.alienBoards.find(b => b.speciesId === AlienBoardType.OUMUAMUA);
    const species = game.species.find(s => s.name === AlienBoardType.OUMUAMUA);
    return !!board && !!species && board.lifeTraces.some(t => {
      if (t.playerId !== player.id || t.location !== LifeTraceLocation.SPECIES || t.slotIndex === undefined) return false;
      const slots = t.type === LifeTraceType.RED ? species.fixedSlots.redlifetrace : t.type === LifeTraceType.YELLOW ? species.fixedSlots.yellowlifetrace : species.fixedSlots.bluelifetrace;
      return (slots[t.slotIndex]?.token ?? 0) < 0;
    });
  },
  // ET.22 : un atterrisseur du joueur sur la planète (Oumuamua compris)
  GAIN_IF_LANDER: ({ game, player, target }) => {
    const planet = target === 'oumuamua'
      ? game.species.find(s => s.name === AlienBoardType.OUMUAMUA)?.planet
      : game.board.planets.find(p => p.id === target);
    return !!planet?.landers.some(l => l.ownerId === player.id);
  },
  // ET.23 : au moins 3 Tokens (la récompense en dépense 2)
  GAIN_IF_3_TOKEN: ({ player }) => (player.tokens || 0) >= 3,

  // --- Cartes de l'extension ---

  // EXT.7 : des sondes dans l'espace sur <cible> planètes différentes, Terre exclue
  GAIN_IF_PROBES_ON_PLANETS: ({ game, player, target }) =>
    new Set(probeCells(game, player).map(cell => cell.planetId).filter(id => id && id !== 'earth')).size >= Number(target),
  // EXT.11 : une sonde sur un champ d'astéroïdes, où qu'il soit
  GAIN_IF_PROBE_ON_ANY_ASTEROID: ({ game, player }) => probeCells(game, player).some(cell => cell.hasAsteroid),
  // EXT.16 (media), EXT.28 (credits&energy&hand) : chaque ressource citée à zéro
  GAIN_IF_ZERO: ({ player, target = '' }) => {
    const amounts: Record<string, number> = { media: player.mediaCoverage, credits: player.credits, energy: player.energy, hand: handCards(player).length };
    return target.split('&').every(key => amounts[key] === 0);
  },
  // EXT.35 : données de la réserve et de l'ordinateur
  GAIN_IF_DATA_TOTAL: ({ player, target }) => player.data + computerData(player) >= Number(target),
  // EXT.41 : un signal du joueur dans un secteur jaune, un rouge, un bleu et un noir
  GAIN_IF_SIGNAL_COLORS: query => {
    const colors = new Set(signaledSectors(query).map(s => s.color));
    return [SectorType.YELLOW, SectorType.RED, SectorType.BLUE, SectorType.BLACK].every(c => colors.has(c));
  },
  // EXT.42 : dans chaque secteur, un signal du joueur ou une couverture par le joueur
  GAIN_IF_EVERY_SECTOR: ({ game, player }) => game.board.sectors.every(s => s.coveredBy.includes(player.id) || s.signals.some(sig => sig.markedBy === player.id)),
};
