import { Game, HistoryEntry, InteractionState, Player, Probe, ProbeState } from '../core/types';
import { cloneGame } from '../core/cloneGame';
import { requirePlayer } from '../core/players';
import { createRotationState, getAbsoluteSectorForProbe, getAdjacentCells, getObjectPosition } from '../core/SolarSystemPosition';
import { CardSystem } from './CardSystem';
import { ResourceSystem } from './ResourceSystem';
import { ScanSystem } from './ScanSystem';

/*
 * Effets des cartes du paquet principal de l'extension lus après les gains de la carte (TRIGGER_CARD_EFFECT avec
 * `afterGains`, résolu par InteractionResolver une fois l'atterrissage, les déplacements ou la recherche faits).
 */

type AfterGainsTrigger = Extract<InteractionState, { type: 'TRIGGER_CARD_EFFECT' }>;

export interface AfterGainsResult {
  updatedGame: Game;
  historyEntries: HistoryEntry[];
  newPendingInteractions: InteractionState[];
}

/** Secteur (identifiant) d'une planète, d'Oumuamua ou de la planète d'une lune */
function bodySectorId(game: Game, bodyId: string): string | undefined {
  const planetId = game.board.planets.find(p => p.satellites?.some(s => s.id === bodyId))?.id ?? bodyId;
  const solar = game.board.solarSystem;
  const pos = getObjectPosition(planetId, solar.rotationAngleLevel1, solar.rotationAngleLevel2, solar.rotationAngleLevel3, solar.extraCelestialObjects);
  return pos ? game.board.sectors[pos.absoluteSector - 1]?.id : undefined;
}

/** Case absolue d'une pièce du système solaire (disque et secteur), pour comparer des sondes */
function cellKey(game: Game, probe: Probe): string {
  const solar = game.board.solarSystem;
  const rotationState = createRotationState(solar.rotationAngleLevel1, solar.rotationAngleLevel2, solar.rotationAngleLevel3);
  return `${probe.solarPosition.disk}${getAbsoluteSectorForProbe(probe.solarPosition, rotationState)}`;
}

/** Condition de retour en main (KEEP_CARD_IF) : EXT.1, EXT.5, EXT.14 */
export function keepCardCondition(game: Game, player: Player, condition: string | undefined, newLander: Probe | undefined): boolean {
  if (condition === 'land_landed_planet') {
    // La sonde posée par la carte est sur une planète (pas une lune) où se trouvait déjà un atterrisseur, de n'importe quel joueur
    const planet = newLander && game.board.planets.find(p => p.id === newLander.planetId);
    return !!planet && planet.landers.some(lander => lander.id !== newLander.id);
  }
  if (condition === 'probe_adjacent_earth') {
    const solar = game.board.solarSystem;
    const earth = getObjectPosition('earth', solar.rotationAngleLevel1, solar.rotationAngleLevel2, solar.rotationAngleLevel3, solar.extraCelestialObjects)!;
    const adjacent = getAdjacentCells(earth.disk, earth.absoluteSector);
    return CardSystem.probeCells(game, player).some(cell => adjacent.some(adj => adj.disk === cell.disk && adj.sector === cell.sector));
  }
  if (condition === 'opponent_probe_on_earth') {
    return game.players.some(other => other.id !== player.id && CardSystem.probeCells(game, other).some(cell => cell.planetId === 'earth'));
  }
  return false;
}

/** Une sonde du joueur est sur une case où se trouve une autre sonde, de n'importe quel joueur (EXT.38) */
export function sharesCell(game: Game, player: Player): boolean {
  const others = game.board.solarSystem.probes;
  return player.probes.some(probe => {
    const key = probe.state === ProbeState.IN_SOLAR_SYSTEM ? cellKey(game, probe) : undefined;
    return !!key && others.some(other => other.id !== probe.id && cellKey(game, other) === key);
  });
}

/** Applique l'effet d'une carte de l'extension lu après ses gains */
export function resolveAfterGains(game: Game, playerId: string, trigger: AfterGainsTrigger): AfterGainsResult {
  let updatedGame = cloneGame(game);
  const player = requirePlayer(updatedGame, playerId);
  const sequenceId = trigger.sequenceId ?? '';
  const historyEntries: HistoryEntry[] = [];
  const newPendingInteractions: InteractionState[] = [];
  const log = (message: string) => historyEntries.push({ message, playerId, sequenceId });
  const before = new Set(trigger.before ?? []);
  const newLander = player.probes.find(p => p.state === ProbeState.LANDED && !before.has(p.id));

  // Signal marqué par l'effet (sans donnée pour EXT.37), avec ses conséquences (couverture du secteur)
  const signal = (sectorId: string, noData: boolean) => {
    const res = ScanSystem.performSignalAndCover(updatedGame, playerId, sectorId, [], noData, sequenceId);
    updatedGame = res.updatedGame;
    historyEntries.push(...res.historyEntries);
    newPendingInteractions.push(...res.newPendingInteractions);
  };

  switch (trigger.effectType) {
    case 'KEEP_CARD_IF': {
      if (!keepCardCondition(updatedGame, player, trigger.target, newLander)) break;
      const index = updatedGame.decks.discardPile.findIndex(c => c.id === trigger.cardId);
      if (index === -1) break;
      const [card] = updatedGame.decks.discardPile.splice(index, 1);
      player.cards.push(card);
      log(`reprend "${card.name}" en main`);
      break;
    }
    case 'SIGNAL_IN_LANDED_SECTOR': {
      const sectorId = newLander?.planetId ? bodySectorId(updatedGame, newLander.planetId) : undefined;
      if (sectorId) signal(sectorId, false);
      else log("ne s'est pas posé : pas de signal");
      break;
    }
    case 'TECH_TILE_BONUS_TWICE': {
      const tech = player.technologies.find(t => !before.has(t.id));
      if (!tech) break;
      const res = ResourceSystem.processBonuses(tech.bonus, updatedGame, playerId, tech.id, sequenceId);
      updatedGame = res.updatedGame;
      log(`gagne à nouveau le bonus de "${tech.name}"${res.passiveGains.length > 0 ? ` : ${res.passiveGains.join(', ')}` : ''}`);
      historyEntries.push(...res.historyEntries);
      newPendingInteractions.push(...res.newPendingInteractions);
      break;
    }
    case 'SIGNAL_TOKEN_AFTER_SCAN': {
      player.signalTokens += trigger.value;
      log(`gagne ${ResourceSystem.formatResource(trigger.value, 'SIGNAL_TOKEN')}`);
      break;
    }
    case 'PV_IF_SHARED_CELL': {
      if (!sharesCell(updatedGame, player)) break;
      player.score += trigger.value;
      log(`gagne ${ResourceSystem.formatResource(trigger.value, 'PV')} (sonde sur une case avec une autre sonde)`);
      break;
    }
    case 'SIGNAL_IN_EACH_SIGNALED_SECTOR': {
      const sectorIds = updatedGame.board.sectors.filter(s => s.signals.some(sig => sig.markedBy === playerId)).map(s => s.id);
      if (sectorIds.length === 0) log("n'a aucun signal : pas de nouveau signal");
      sectorIds.forEach(id => signal(id, true));
      break;
    }
  }
  return { updatedGame, historyEntries, newPendingInteractions };
}
