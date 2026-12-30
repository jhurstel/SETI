import { effectNumber, effectString } from '../core/cardEffects';
import { SpeciesSystem } from './SpeciesSystem';
import { actionCost, missingCostReason, xenolabRefusal } from '../core/agencyRules';
import { AgencySystem } from './AgencySystem';
import { hasTechAbility } from '../core/agencyRules';
import { cloneGame } from '../core/cloneGame';
import { Game, Sector, Bonus, SignalType, GAME_CONSTANTS, InteractionState, ProbeState, HistoryEntry, SectorType, RuleCheck } from '../core/types';
import { getObjectPosition, createRotationState, calculateAbsolutePosition, getAbsoluteSectorForProbe } from '../core/SolarSystemPosition';
import { ResourceSystem } from './ResourceSystem';
import { anomalySectors } from '../core/anomalies';
import { ProbeSystem } from './ProbeSystem';
import { CardSystem } from './CardSystem';
import { uniqueId } from '../core/ids';
import { requirePlayer } from '../core/players';
import { MAX_NEUTRAL_SIGNALS, NEUTRAL_ID } from '../core/expansion';
import { playerText } from '../core/historyText';

type ScanSectorSelection = Extract<InteractionState, { type: 'SELECTING_SCAN_SECTOR' }>;
/** Contrainte posée aux signaux suivants de la même séquence (voir ScanSystem.scanFollowUp) */
export type ScanFollowUp = Pick<ScanSectorSelection, 'usedProbeIds' | 'sectorId'>;

/** Planète désignée par une couleur de scan */
const PLANET_SCOPES: Partial<Record<SectorType, string>> = {
  [SectorType.MERCURY]: 'mercury',
  [SectorType.MARS]: 'mars',
  [SectorType.JUPITER]: 'jupiter',
  [SectorType.SATURN]: 'saturn',
  [SectorType.EARTH]: 'earth',
};

/** Couleur de secteur visée par les cartes « PV par secteur » (SCORE_PER_SECTOR) */
const SECTOR_COLOR_TARGETS: Record<string, SectorType> = { red: SectorType.RED, blue: SectorType.BLUE, yellow: SectorType.YELLOW, black: SectorType.BLACK };

/** Missions déclenchées par un signal, selon la couleur du secteur */
const SIGNAL_TRIGGERS: Partial<Record<SectorType, string>> = {
  [SectorType.YELLOW]: 'GAIN_ON_YELLOW_SIGNAL',
  [SectorType.RED]: 'GAIN_ON_RED_SIGNAL',
  [SectorType.BLUE]: 'GAIN_ON_BLUE_SIGNAL',
};

/** Nom (partiel) de chaque étoile dans le nom de son secteur du plateau */
const STAR_NAMES: Partial<Record<SectorType, string>> = {
  [SectorType.VEGA]: 'Véga', [SectorType.PICTORIS]: 'Pictoris', [SectorType.KEPLER]: 'Kepler', [SectorType.VIRGINIS]: 'Virginis',
  [SectorType.BARNARD]: 'Barnard', [SectorType.PROXIMA]: 'Proxima', [SectorType.PROCYON]: 'Procyon', [SectorType.SIRIUS]: 'Sirius',
};

export class ScanSystem {
  /**
   * Vérifie si un joueur peut scanner un secteur
   */
  static canScanSector(
    game: Game,
    playerId: string,
    checkCost: boolean = true,
    xenolab: boolean = false
  ): RuleCheck<'canScan'> {
    const player = requirePlayer(game, playerId);

    // Tuile Xenolab (extension) : coût réduit, si elle est active
    const xenolabReason = xenolab ? xenolabRefusal(player, 'scan') : undefined;
    if (xenolabReason) return { canScan: false, reason: xenolabReason };
    // Vérifier les ressources
    const costReason = checkCost ? missingCostReason(player, actionCost(game, player, 'scan', xenolab)) : undefined;
    if (costReason) return { canScan: false, reason: costReason };

    return { canScan: true };
  }

  /**
   * Récupère un secteur par son ID (plateau ou espèce)
   */
  static getSectorById(game: Game, sectorId: string): Sector | undefined {
    let sector = game.board.sectors.find(s => s.id === sectorId);
    if (!sector) {
      for (const s of game.species) {
        if (s.sector && s.sector.id === sectorId) {
          sector = s.sector;
          break;
        }
      }
    }
    return sector;
  }

  /**
   * Scanne un secteur
   */
  static scanSector(game: Game, playerId: string, sectorId: string, checkCost: boolean = true, noData: boolean = false): {
    updatedGame: Game;
    logs: string[];
    bonuses: Bonus;
    /** Part de `bonuses` déjà annoncée dans `logs` avec sa carte (« gagne 2 PV (Bonus "…") ») : à ne pas répéter */
    sourcedBonuses: Bonus;
  } {
    const validation = this.canScanSector(game, playerId, checkCost);
    if (!validation.canScan) {
      throw new Error(validation.reason);
    }

    const updatedGame = cloneGame(game);
    const sector = this.getSectorById(updatedGame, sectorId);
    if (!sector) {
      return { updatedGame, logs: [], bonuses: {}, sourcedBonuses: {} };
    }

    const logs: string[] = [];
    const bonuses: Bonus = {};
    const sourcedBonuses: Bonus = {};
    const player = updatedGame.players.find(p => p.id === playerId);

    // Find first available signal
    const signal = sector.signals.find(s => !s.marked);
    if (signal) {
      signal.marked = true;
      signal.markedBy = playerId;

      logs.push(`marque un signal ${sector.color} dans le secteur ${sector.name}`);

      // Base gain: 1 Data (if type is DATA)
      if (signal.type === SignalType.DATA) {
        if (noData) {
          logs.push(`sans gagner de Donnée`);
        } else {
          bonuses.data = 1;
        }
      }

      // Signal bonus: 2PV
      if (signal.bonus) {
        if (signal.bonus.pv) bonuses.pv = (bonuses.pv || 0) + signal.bonus.pv;
      }

      // Traitement des buffs actifs (SCORE_PER_SECTOR)
      if (player) {
        player.activeBuffs.forEach((buff) => {
          if (buff.type === 'SCORE_PER_SECTOR') {
            if (SECTOR_COLOR_TARGETS[buff.target ?? ''] === sector.color) {
              bonuses.pv = (bonuses.pv || 0) + effectNumber(buff);
              sourcedBonuses.pv = (sourcedBonuses.pv || 0) + effectNumber(buff);
              logs.push(`gagne ${ResourceSystem.formatResource(effectNumber(buff), 'PV')} (Bonus "${buff.source}")`);
            }
          }
        });

        // Carte 50 (SCORE_IF_UNIQUE) : PV pour chaque secteur différent où le joueur marque un signal,
        // une seule fois par secteur (les secteurs déjà récompensés sont notés sur le buff)
        player.activeBuffs = player.activeBuffs.map(buff => {
          if (buff.type !== 'SCORE_IF_UNIQUE' || buff.rewardedSectors?.includes(sector.id)) return buff;
          bonuses.pv = (bonuses.pv || 0) + effectNumber(buff);
          sourcedBonuses.pv = (sourcedBonuses.pv || 0) + effectNumber(buff);
          logs.push(`gagne ${ResourceSystem.formatResource(effectNumber(buff), 'PV')} (Bonus "${buff.source}")`);
          return { ...buff, rewardedSectors: [...(buff.rewardedSectors ?? []), sector.id] };
        });
      }
    } else {
      logs.push(`tente de scanner le secteur ${sector.id} mais il est plein`);
    }

    return { updatedGame, logs, bonuses, sourcedBonuses };
  }

  /** Secteur d'une étoile (signal « Kepler 22 »…, cartes Démarrage rapide) ; undefined pour une autre portée */
  static starSector(game: Game, scope: SectorType): Sector | undefined {
    const name = STAR_NAMES[scope];
    return name ? game.board.sectors.find(s => s.name.includes(name)) : undefined;
  }

  /**
   * Signaux de départ (cartes Démarrage rapide, extension) : marqués dans le secteur de l'étoile sans aucune récompense
   * (ni donnée, ni PV, ni résolution du secteur). `ownerId` : un joueur ou le neutre (au plus 2 marqueurs neutres par
   * secteur). Rend le message de l'historique (sans le nom du joueur).
   */
  static placeStartSignals(game: Game, ownerId: string, scope: SectorType, amount: number): { updatedGame: Game; message: string } {
    const updatedGame = cloneGame(game);
    const sector = this.starSector(updatedGame, scope);
    if (!sector) return { updatedGame: game, message: '' };
    const allowed = ownerId === NEUTRAL_ID ? Math.max(0, MAX_NEUTRAL_SIGNALS - sector.signals.filter(s => s.markedBy === NEUTRAL_ID).length) : amount;
    let placed = 0;
    for (const signal of sector.signals) {
      if (placed >= Math.min(amount, allowed)) break;
      if (signal.marked) continue;
      signal.marked = true;
      signal.markedBy = ownerId;
      placed++;
    }
    return { updatedGame, message: `${placed} ${placed > 1 ? 'signaux' : 'signal'} ${sector.color} dans ${sector.name}` };
  }

  /**
   * Vérifie si un secteur est couvert
   */
  static isSectorCovered(game: Game, sectorId: string): boolean {
    const sector = this.getSectorById(game, sectorId)!;
    return sector.signals.filter(s => s.type === SignalType.DATA).every(s => s.marked);
  }

  /**
   * Récompense de la prochaine couverture d'un secteur pour le joueur majoritaire : celle de la première couverture
   * tant que le secteur n'a jamais été couvert, puis celle des couvertures suivantes
   */
  static nextCoverBonus(sector: Sector): Bonus {
    return sector.isCovered ? sector.nextBonus : sector.firstBonus;
  }

  /**
   * Couvre un secteur
   */
  static coverSector(game: Game, playerId: string, sectorId: string): {
    updatedGame: Game;
    /** Gains du gagnant (le premier élément est « couvre le secteur … ») */
    logs: string[];
    /** Gains communs à tous les joueurs présents dans le secteur (Média, ou Token pour Oumuamua) */
    sharedLogs?: string[];
    bonuses: Bonus;
    /** Part de `bonuses` déjà annoncée dans `logs` avec sa carte (« gagne 1 Énergie (Bonus "…") ») : à ne pas répéter */
    sourcedBonuses?: Bonus;
    winnerId?: string;
    newPendingInteractions: { interaction: InteractionState, playerId: string }[];
  } {
    let updatedGame = cloneGame(game);
    const sector = this.getSectorById(updatedGame, sectorId);
    if (!sector) {
      return { updatedGame, logs: [], bonuses: {}, newPendingInteractions: [] };
    }

    const logs: string[] = [];
    const sharedLogs: string[] = [];
    const bonuses: Bonus = {};
    const sourcedBonuses: Bonus = {};
    const newPendingInteractions: { interaction: InteractionState, playerId: string }[] = [];
    const majorities = this.calculateMajorities(sector);
    // Marqueurs neutres (extension) : comptés comme un autre joueur, mais le neutre ne couvre jamais le secteur
    const winnerId = majorities.find(m => m.playerId !== NEUTRAL_ID)?.playerId;
    if (!winnerId) {
      return { updatedGame, logs: [], bonuses: {}, newPendingInteractions: [] };
    }

    let winner = updatedGame.players.find(p => p.id === winnerId);
    if (winner) {
      logs.push(`couvre le secteur ${sector.name}`);

      // Appliquer les bonus au gagnant
      const sectorBonus = this.nextCoverBonus(sector);
      if (sectorBonus) {
        if (winnerId === playerId) {
          if (sectorBonus.pv) bonuses.pv = (bonuses.pv || 0) + sectorBonus.pv;
          if (sectorBonus.lifetraces) bonuses.lifetraces = [...(bonuses.lifetraces || []), ...sectorBonus.lifetraces];
        } else {
          const res = ResourceSystem.processBonuses(sectorBonus, updatedGame, winnerId, 'sector_cover_passive', '');
          updatedGame = res.updatedGame;
          res.logs.forEach(l => logs.push(`${playerText(winnerId, winner!.name)} ${l}`));
          winner = updatedGame.players.find(p => p.id === winnerId);
          if (res.newPendingInteractions.length > 0) {
            res.newPendingInteractions.forEach(i => {
              newPendingInteractions.push({ interaction: i, playerId: winnerId });
            });
          }
        }
      }

      // Bonus de Média (Chaque joueur présent gagne 1 Média) ou Token pour Oumuamua
      const uniquePlayersIds = new Set(sector.signals.map(s => s.markedBy).filter(id => id) as string[]);
      const mediaWinners: string[] = [];

      uniquePlayersIds.forEach(pId => {
        const p = updatedGame.players.find(pl => pl.id === pId);
        if (p) {
          if (sector.id === 'oumuamua') {
            p.tokens = (p.tokens || 0) + 1;
            mediaWinners.push(playerText(p.id, p.name));
          } else {
            p.mediaCoverage = Math.min(p.mediaCoverage + 1, GAME_CONSTANTS.MAX_MEDIA_COVERAGE);
            mediaWinners.push(playerText(p.id, p.name));
          }
        }
      });

      if (mediaWinners.length > 0) {
        let winnersText = mediaWinners[0];
        if (mediaWinners.length > 1) {
          const last = mediaWinners[mediaWinners.length - 1];
          const others = mediaWinners.slice(0, -1);
          winnersText = `${others.join(', ')} et ${last}`;
        }
        const resource = sector.id === 'oumuamua' ? '1 Token' : ResourceSystem.formatResource(1, 'MEDIA');
        sharedLogs.push(`${mediaWinners.length > 1 ? 'les joueurs présents' : 'le joueur présent'} (${winnersText}) ${mediaWinners.length > 1 ? 'gagnent chacun' : 'gagne'} ${resource}`);
      }

      // Bonus BONUS_IF_COVERED (Cartes 45, 46, 47)
      const buffsToTrigger = winner!.activeBuffs.filter(buff => buff.type === 'BONUS_IF_COVERED');
      buffsToTrigger.forEach(buff => {
        if (winnerId === playerId) {
          if (buff.target === 'energy') {
            bonuses.energy = (bonuses.energy || 0) + effectNumber(buff);
            sourcedBonuses.energy = (sourcedBonuses.energy || 0) + effectNumber(buff);
            logs.push(`gagne ${ResourceSystem.formatResource(effectNumber(buff), 'ENERGY')} (Bonus "${buff.source}")`);
          } else if (buff.target === 'draw') {
            bonuses.card = (bonuses.card || 0) + effectNumber(buff);
            logs.push(`gagne ${ResourceSystem.formatResource(effectNumber(buff), 'DRAW')} (Bonus "${buff.source}")`);
          } else if (buff.target === 'data') {
            bonuses.data = (bonuses.data || 0) + effectNumber(buff);
            sourcedBonuses.data = (sourcedBonuses.data || 0) + effectNumber(buff);
            logs.push(`gagne ${ResourceSystem.formatResource(effectNumber(buff), 'DATA')} (Bonus "${buff.source}")`);
          }
        }
      });

      if (buffsToTrigger.length > 0) {
        winner!.activeBuffs = winner!.activeBuffs.filter(buff => buff.type !== 'BONUS_IF_COVERED');
      }

      // Marquer le secteur comme couvert
      sector.isCovered = true;
      sector.coveredBy.push(winnerId);
      // Glyphides (extension) : le joueur qui couvre le secteur prend son jeton Glyphe
      const glyph = SpeciesSystem.takeGlyph(updatedGame, winnerId, 'onSectors', sectorId);
      if (glyph) logs.push(winnerId === playerId ? glyph : `${playerText(winnerId, winner!.name)} ${glyph}`);

      // Reset signals
      // Le gagnant (1er) retire ses marqueurs.
      // Le 2ème (ou les 2èmes ex-aequo) place un marqueur en 1ère position.
      // Les autres (3ème et plus) retirent leurs marqueurs.

      let secondPlaceWinnerId: string | null = null;

      if (sector.id !== 'oumuamua' && majorities.length > 1) {
        const secondPlaceCandidates = majorities.slice(1);
        const secondPlaceCount = secondPlaceCandidates[0].count;

        const tiedSecondPlacePlayers = secondPlaceCandidates.filter(p => p.count === secondPlaceCount).map(p => p.playerId);

        if (tiedSecondPlacePlayers.length > 1) {
          // Tie-breaker for second place: last one to place a marker among the tied players wins.
          for (let i = sector.signals.length - 1; i >= 0; i--) {
            const s = sector.signals[i];
            if (s.marked && s.markedBy && tiedSecondPlacePlayers.includes(s.markedBy)) {
              secondPlaceWinnerId = s.markedBy;
              break;
            }
          }
        } else if (tiedSecondPlacePlayers.length === 1) {
          secondPlaceWinnerId = tiedSecondPlacePlayers[0];
        }
      }

      sector.signals.forEach(s => {
        s.marked = false;
        s.markedBy = undefined;
      });

      // Place markers for the second place winner
      if (secondPlaceWinnerId) {
        const secondPlaceEntry = majorities.find(p => p.playerId === secondPlaceWinnerId);
        if (secondPlaceEntry) {
          sector.signals[0].marked = true;
          sector.signals[0].markedBy = secondPlaceWinnerId;
        }
      }
    }
    return { updatedGame, logs, sharedLogs, bonuses, sourcedBonuses, winnerId, newPendingInteractions };
  }

  /**
   * Calcule les majorités dans un secteur et retourne une liste triée des joueurs.
   */
  static calculateMajorities(sector: Sector): { playerId: string; count: number }[] {
    const counts = new Map<string, number>();
    sector.signals.forEach(signal => {
      if (signal.marked && signal.markedBy) {
        const count = counts.get(signal.markedBy) || 0;
        counts.set(signal.markedBy, count + 1);
      }
    });

    if (counts.size === 0) {
      return [];
    }

    // Convertir la map en tableau
    const sortedPlayers = Array.from(counts.entries()).map(([playerId, count]) => ({ playerId, count }));

    // Trier par nombre de marqueurs (décroissant)
    sortedPlayers.sort((a, b) => b.count - a.count);

    // Gérer les égalités pour la première place : le dernier à avoir posé gagne
    if (sortedPlayers.length > 1 && sortedPlayers[0].count === sortedPlayers[1].count) {
      const maxCount = sortedPlayers[0].count;
      const tiedPlayers = sortedPlayers.filter(p => p.count === maxCount).map(p => p.playerId);

      for (let i = sector.signals.length - 1; i >= 0; i--) {
        const s = sector.signals[i];
        if (s.marked && s.markedBy && tiedPlayers.includes(s.markedBy)) {
          const winner = s.markedBy;
          // Mettre le gagnant en première position
          const winnerIndex = sortedPlayers.findIndex(p => p.playerId === winner);
          if (winnerIndex > 0) {
            const winnerData = sortedPlayers.splice(winnerIndex, 1)[0];
            sortedPlayers.unshift(winnerData);
          }
          break;
        }
      }
    }

    return sortedPlayers;
  }

  // Helper pour effectuer une séquence de scan complète
  static performScanAction(game: Game, isBonus: boolean = false, sequenceId?: string, scanSectorId?: string, xenolab: boolean = false): { updatedGame: Game, historyEntries: HistoryEntry[], newPendingInteractions: InteractionState[] } {
    // Initier la séquence
    let updatedGame = cloneGame(game);
    if (!sequenceId) sequenceId = `scan-${uniqueId()}`;
    const historyEntries: HistoryEntry[] = [];
    const newPendingInteractions: InteractionState[] = [];
    const currentPlayer = updatedGame.players[updatedGame.currentPlayerIndex];
    const hasObs1 = hasTechAbility(currentPlayer, 'observation-1');
    const hasObs2 = hasTechAbility(currentPlayer, 'observation-2');
    const hasObs3 = hasTechAbility(currentPlayer, 'observation-3');
    const hasObs4 = hasTechAbility(currentPlayer, 'observation-4');

    // Payer le coût
    if (!isBonus) {
      const cost = actionCost(updatedGame, currentPlayer, 'scan', xenolab);
      currentPlayer.credits -= cost.credits;
      currentPlayer.energy -= cost.energy;
      if (xenolab) AgencySystem.flipXenolabTile(currentPlayer, 'scan');
      const paid = [cost.credits ? ResourceSystem.formatResource(cost.credits, 'CREDIT') : '', cost.energy ? ResourceSystem.formatResource(cost.energy, 'ENERGY') : ''].filter(Boolean).join(' et ');
      historyEntries.push({ message: `paye ${paid}${xenolab ? ' (tuile Xenolab)' : ''} pour <strong>Scanner un secteur</strong>`, playerId: currentPlayer.id, sequenceId });
    } else {
      historyEntries.push({ message: `gagne l'action <strong>Scanner un secteur</strong>`, playerId: currentPlayer.id, sequenceId });
    }

    // Missions « après avoir effectué l'action Scanner un secteur » (ex: Temps de Télescope).
    // Déclenchées par l'action elle-même : les signaux gagnés en récompense ne les relancent pas
    if (CardSystem.processMissionBuffs(currentPlayer, buff => buff.type === 'GAIN_ON_SCAN')) {
      historyEntries.push({ message: 'déclenche une mission à recouvrir', playerId: currentPlayer.id, sequenceId });
    }

    // 1. Signal depuis la Terre
    if (scanSectorId) {
      const res = this.performSignalAndCover(updatedGame, currentPlayer.id, scanSectorId, [], false, sequenceId);
      updatedGame = res.updatedGame;
      historyEntries.push(...res.historyEntries);
      newPendingInteractions.push(...res.newPendingInteractions);
    } else {
      const solarSystem = game.board.solarSystem;
      const earthPos = getObjectPosition('earth', solarSystem.rotationAngleLevel1, solarSystem.rotationAngleLevel2, solarSystem.rotationAngleLevel3, solarSystem.extraCelestialObjects);
      if (earthPos) {
        const earthSector = game.board.sectors[earthPos.absoluteSector - 1];
        if (hasObs1) {
          newPendingInteractions.push({ type: 'SELECTING_SCAN_SECTOR', color: earthSector.color, sequenceId, adjacents: true })
        } else {
          const res = this.performSignalAndCover(updatedGame, currentPlayer.id, earthSector.id, [], false, sequenceId);
          updatedGame = res.updatedGame;
          historyEntries.push(...res.historyEntries);
          newPendingInteractions.push(...res.newPendingInteractions);
        }
      }
    }

    // 2. Signal depuis la rangée de carte
    newPendingInteractions.push({ type: 'SELECTING_SCAN_CARD', sequenceId })
    // Jetons Signal (extension) : seulement pendant l'action Scanner, après le signal de la rangée
    if (currentPlayer.signalTokens > 0) newPendingInteractions.push({ type: 'USING_SIGNAL_TOKEN', used: 0, sequenceId });

    // 3. Signal depuis Mercure
    const available = this.observationAvailability(updatedGame, currentPlayer.id);
    if (hasObs2) {
      if (!available.obs2) {
        newPendingInteractions.push({ type: 'CHOOSING_OBS2_ACTION', sequenceId });
      } else {
        historyEntries.push({ message: "ne peut pas utiliser Observation II (manque de Média)", playerId: currentPlayer.id, sequenceId });
      }
    }

    // 4. Signal depuis carte de la main (Obs3)
    if (hasObs3) {
      if (!available.obs3) {
        newPendingInteractions.push({ type: 'CHOOSING_OBS3_ACTION', sequenceId });
      } else {
        historyEntries.push({ message: "ne peut pas utiliser Observation III (manque de cartes en main)", playerId: currentPlayer.id, sequenceId });
      }
    }

    // 5. Lancer une Sonde pour 1 Energie ou 1 Déplacement
    if (hasObs4) {
      if (!available.obs4Probe || !available.obs4Move) {
        newPendingInteractions.push({ type: 'CHOOSING_OBS4_ACTION', sequenceId });
      } else {
        historyEntries.push({ message: "ne peut pas utiliser Observation IV (conditions non remplies)", playerId: currentPlayer.id, sequenceId });
      }
    }

    return { updatedGame, historyEntries, newPendingInteractions };
  }

  // Helper pour effectuer un scan et potentiellement une couverture de secteur
  static performSignalAndCover(
    gameToUpdate: Game,
    playerId: string,
    sectorId: string,
    initialLogs: string[] = [],
    noData: boolean = false,
    sequenceId: string
  ): { updatedGame: Game, historyEntries: HistoryEntry[], newPendingInteractions: InteractionState[] } {
    let updatedGame = gameToUpdate;
    const historyEntries: HistoryEntry[] = [];
    const scanLogs: string[] = [...initialLogs];

    const newPendingInteractions: InteractionState[] = [];
    // Secteur déjà plein (résolution en attente) : un signal sur l'emplacement en pointillé ne le résout pas une 2e fois
    const alreadyFull = ScanSystem.isSectorCovered(updatedGame, sectorId);

    // 1. Scan
    const scanResult = ScanSystem.scanSector(updatedGame, playerId, sectorId, false, noData);
    updatedGame = scanResult.updatedGame;
    scanLogs.push(...scanResult.logs);

    // 2. Process scan bonuses
    if (scanResult.bonuses) {
      const bonusRes = ResourceSystem.processBonuses(scanResult.bonuses, updatedGame, playerId, 'scan', sequenceId);
      updatedGame = bonusRes.updatedGame;
      scanLogs.push(...ResourceSystem.logsWithout(bonusRes.logs, scanResult.bonuses, scanResult.sourcedBonuses));
      historyEntries.push(...bonusRes.historyEntries);
      newPendingInteractions.push(...bonusRes.newPendingInteractions);
    }

    // Traitement des missions conditionnelles (GAIN_ON_<couleur>_SIGNAL).
    // GAIN_ON_SCAN est traité par performScanAction : une fois par action Scanner, pas à chaque signal
    const player = updatedGame.players.find(p => p.id === playerId);
    if (player) {
      const sector = this.getSectorById(updatedGame, sectorId);
      const hasFulfillable = CardSystem.processMissionBuffs(player, buff => {
        return !!sector && buff.type === SIGNAL_TRIGGERS[sector.color];
      });
      if (hasFulfillable) {
        historyEntries.push({ message: 'déclenche une mission à recouvrir', playerId, sequenceId});
      }
    }

    // Gains d'une carte pour un signal marqué sur Oumuamua pendant son action (ET.21 : chaque signal, ET.22 : le premier)
    if (sectorId === 'oumuamua') {
      const signalBuffs = requirePlayer(updatedGame, playerId).activeBuffs.filter(buff => buff.type === 'OUMUAMUA_SIGNAL_BONUS' && buff.sequenceId === sequenceId);
      for (const buff of signalBuffs) {
        const reward = CardSystem.parseRewards(effectString(buff).split(':'));
        const res = ResourceSystem.processBonuses(reward, updatedGame, playerId, 'scan', sequenceId);
        updatedGame = res.updatedGame;
        historyEntries.push({ message: `gagne ${ResourceSystem.formatBonus(reward).join(', ')} ("${buff.source}")`, playerId, sequenceId });
        if (buff.target === 'first') {
          const player = requirePlayer(updatedGame, playerId);
          player.activeBuffs = player.activeBuffs.filter(b => !(b.type === buff.type && b.source === buff.source && b.sequenceId === buff.sequenceId));
        }
      }
    }

    // 3. Le signal qui remplit le secteur demande sa résolution (une seule, à la fin des actions en cours)
    if (!alreadyFull && ScanSystem.isSectorCovered(updatedGame, sectorId)) {
      scanLogs.push(`complète le secteur`);
      historyEntries.push({ message: scanLogs.join(', '), playerId, sequenceId });
      newPendingInteractions.push({ type: 'RESOLVING_SECTOR', sectorId, sequenceId });
    } else {
      // 6. Log scan only
      historyEntries.push({ message: scanLogs.join(', '), playerId, sequenceId });
    }

    return { updatedGame, historyEntries, newPendingInteractions };
  };

  /**
   * Vérifie qu'un secteur peut être choisi pour une interaction SELECTING_SCAN_SECTOR :
   * couleur ou planète demandée, Oumuamua, secteurs adjacents à la Terre, sonde présente (onlyProbes).
   * Renvoie la sonde retenue quand l'interaction exige une sonde.
   */
  static validateScanSectorSelection(
    game: Game,
    playerId: string,
    interaction: ScanSectorSelection,
    sectorId: string
  ): { valid: boolean; error?: string; usedProbeId?: string } {
    const sector = this.getSectorById(game, sectorId);
    const player = game.players.find(p => p.id === playerId);
    if (!sector || !player) return { valid: false, error: 'Secteur introuvable' };
    // Signaux suivants d'une carte « N signaux dans un secteur où se trouve l'une de vos sondes » (28, 88, 118)
    if (interaction.sectorId && sector.id !== interaction.sectorId) {
      return { valid: false, error: 'Les signaux de cette carte vont dans le même secteur.' };
    }
    // EXT.22 : un secteur où le joueur a déjà au moins N signaux (le premier signal fixe le secteur des suivants)
    if (interaction.minOwnSignals && !interaction.sectorId && sector.signals.filter(s => s.markedBy === playerId).length < interaction.minOwnSignals) {
      return { valid: false, error: `Choisissez un secteur où vous avez au moins ${interaction.minOwnSignals} signaux.` };
    }

    const solarSystem = game.board.solarSystem;
    const extraObjects = solarSystem.extraCelestialObjects || [];
    const rotationState = createRotationState(solarSystem.rotationAngleLevel1, solarSystem.rotationAngleLevel2, solarSystem.rotationAngleLevel3);
    const oumuamua = extraObjects.find(o => o.id === 'oumuamua');
    const oumuamuaSector = oumuamua ? calculateAbsolutePosition(oumuamua, rotationState, extraObjects).absoluteSector : undefined;
    // Numéro du secteur du plateau (pour Oumuamua : le secteur où il se trouve)
    const sectorNumber = sector.id.startsWith('sector_') ? parseInt(sector.id.replace('sector_', '')) : oumuamuaSector;

    const isAdjacentToEarth = (sectorNum: number | undefined) => {
      if (!interaction.adjacents || sectorNum === undefined) return false;
      const earthPos = getObjectPosition('earth', rotationState.level1Angle, rotationState.level2Angle, rotationState.level3Angle, extraObjects)!;
      const diff = Math.abs(earthPos.absoluteSector - sectorNum);
      return diff <= 1 || diff === 7;
    };

    // Couleur
    const color = interaction.color;
    if (color !== SectorType.ANY && color !== SectorType.PROBE) {
      let isColorValid = sector.color === color;
      if (!isColorValid && sector.id === 'oumuamua' && oumuamuaSector !== undefined) {
        // Oumuamua est valide s'il se trouve dans un secteur de la couleur demandée
        isColorValid = color === SectorType.OUMUAMUA || game.board.sectors[oumuamuaSector - 1]?.color === color;
      }
      if (!isColorValid && color === SectorType.ANOMALY) {
        // Secteur d'une anomalie : la position de l'anomalie compte, pas la couleur du secteur ni celle du jeton
        isColorValid = sectorNumber !== undefined && sector.id !== 'oumuamua' && anomalySectors(game).has(sectorNumber);
      }
      if (!isColorValid && color === SectorType.OUMUAMUA) {
        isColorValid = sectorNumber !== undefined && sectorNumber === oumuamuaSector;
      }
      const planetId = PLANET_SCOPES[color];
      if (!isColorValid && planetId) {
        const planetPos = getObjectPosition(planetId, rotationState.level1Angle, rotationState.level2Angle, rotationState.level3Angle, extraObjects);
        isColorValid = !!planetPos && planetPos.absoluteSector === sectorNumber;
      }
      if (!isColorValid && !isAdjacentToEarth(sectorNumber)) {
        return { valid: false, error: color === SectorType.ANOMALY ? 'Sélectionnez un secteur qui contient une anomalie.' : `Couleur incorrecte. Sélectionnez un secteur ${color}.` };
      }
    }

    // Sonde présente dans le secteur (carte 120…)
    if (!interaction.onlyProbes) return { valid: true };

    const candidateProbes = interaction.anyProbe ? solarSystem.probes : player.probes;
    // Une capsule de spécimen (Mascamites) compte comme une sonde : elle se déplace et se comporte comme une sonde
    const validProbes = candidateProbes.filter(p => {
      if (!ScanSystem.isSignalPiece(p)) return false;
      // Oumuamua fait partie du secteur où il se trouve : une sonde de ce secteur (sur sa case ou non) compte
      // (numéro absolu : une case d'anneau tourné ne se compare pas à la position relative d'Oumuamua)
      return sectorNumber !== undefined && getAbsoluteSectorForProbe(p.solarPosition, rotationState) === sectorNumber;
    });
    // Carte 30 (sondes de tous les joueurs) : une sonde ne sert qu'une fois dans la même séquence
    const availableProbes = validProbes.filter(p => !(interaction.usedProbeIds || []).includes(p.id));
    if (availableProbes.length === 0) {
      if (validProbes.length > 0) return { valid: false, error: 'Cette sonde a déjà été sélectionnée pour cette action.' };
      return { valid: false, error: interaction.anyProbe ? 'Choisissez un secteur avec une sonde.' : 'Choisissez un secteur avec une de vos sondes.' };
    }
    return { valid: true, usedProbeId: availableProbes[0].id };
  }

  /**
   * Résout le choix d'un secteur pour une interaction SELECTING_SCAN_SECTOR (joueur humain et robots) :
   * défausse de la carte utilisée (rangée, pioche ou main), signal et couverture,
   * signaux dans les secteurs voisins (markAdjacents), reprise de la carte (keepCardIfOnly, carte 120).
   */
  static resolveScanSectorSelection(
    game: Game,
    playerId: string,
    interaction: ScanSectorSelection,
    sectorId: string,
    sequenceId: string
  ): { updatedGame: Game, historyEntries: HistoryEntry[], newPendingInteractions: InteractionState[], scanFollowUp?: ScanFollowUp, error?: string } {
    const validation = this.validateScanSectorSelection(game, playerId, interaction, sectorId);
    if (!validation.valid) {
      return { updatedGame: game, historyEntries: [], newPendingInteractions: [], error: validation.error };
    }
    const sector = this.getSectorById(game, sectorId)!;

    let updatedGame = cloneGame(game);
    const historyEntries: HistoryEntry[] = [];
    const newPendingInteractions: InteractionState[] = [];
    const initialLogs: string[] = [];

    if (interaction.cardId) {
      let cardProcessed = interaction.cardProcessed || false;
      if (cardProcessed && interaction.message) initialLogs.push(interaction.message);

      // Carte de la rangée
      if (!cardProcessed) {
        const { updatedGame: gameAfterRowDiscard, discardedCard } = CardSystem.discardFromRow(updatedGame, interaction.cardId);
        if (discardedCard) {
          updatedGame = gameAfterRowDiscard;
          initialLogs.push(`utilise "${discardedCard.name}" de la rangée`);
          cardProcessed = true;
        }
      }

      // Sinon, carte de la pioche, puis de la main
      const sources = [
        { cards: updatedGame.decks.cards, label: 'de la pioche' },
        { cards: updatedGame.players.find(p => p.id === playerId)?.cards || [], label: 'de la main' },
      ];
      for (const source of sources) {
        if (cardProcessed) break;
        const cardIndex = source.cards.findIndex(c => c.id === interaction.cardId);
        if (cardIndex !== -1) {
          const removedCard = source.cards.splice(cardIndex, 1)[0];
          updatedGame.decks.discardPile.push(removedCard);
          initialLogs.push(`utilise "${removedCard.name}" ${source.label}`);
          cardProcessed = true;
        }
      }
    }

    const signal = (targetSectorId: string, logs: string[]) => {
      const res = this.performSignalAndCover(updatedGame, playerId, targetSectorId, logs, interaction.noData, sequenceId);
      updatedGame = res.updatedGame;
      historyEntries.push(...res.historyEntries.map(e => ({ ...e, sequenceId })));
      newPendingInteractions.push(...res.newPendingInteractions);
    };

    signal(sector.id, initialLogs);

    if (interaction.markAdjacents && sector.id.startsWith('sector_')) {
      const sectorNumber = parseInt(sector.id.replace('sector_', ''));
      const prevSectorNum = sectorNumber === 1 ? 8 : sectorNumber - 1;
      const nextSectorNum = sectorNumber === 8 ? 1 : sectorNumber + 1;
      signal(updatedGame.board.sectors[prevSectorNum - 1].id, []);
      signal(updatedGame.board.sectors[nextSectorNum - 1].id, []);
    }

    // Carte 120 : reprendre la carte si c'est le seul signal du joueur dans le secteur
    if (interaction.keepCardIfOnly && interaction.cardId) {
      const updatedSector = this.getSectorById(updatedGame, sector.id);
      const playerSignals = updatedSector ? updatedSector.signals.filter(s => s.markedBy === playerId) : [];
      const discardPile = updatedGame.decks.discardPile || [];
      const cardIndex = discardPile.findIndex(c => c.id === interaction.cardId);
      const player = updatedGame.players.find(p => p.id === playerId);
      if (playerSignals.length === 1 && cardIndex !== -1 && player) {
        const card = discardPile.splice(cardIndex, 1)[0];
        player.cards.push(card);
        historyEntries.push({ message: `récupère "${card.name}" en main (Condition remplie)`, playerId, sequenceId });
      }
    }

    return { updatedGame, historyEntries, newPendingInteractions, scanFollowUp: this.scanFollowUp(interaction, sector.id, validation.usedProbeId) };
  }

  /** Pièce qui désigne un secteur pour un signal « secteur d'une de vos sondes » : sonde ou capsule dans le système solaire */
  static isSignalPiece(probe: { state: ProbeState; solarPosition?: unknown }): boolean {
    return (probe.state === ProbeState.IN_SOLAR_SYSTEM || probe.state === ProbeState.CAPSULE) && !!probe.solarPosition;
  }

  /**
   * Un signal « secteur d'une de vos sondes » peut être posé : le joueur a une sonde ou une capsule dans le système
   * solaire (`anyProbe`, carte 30 : celles de n'importe quel joueur) ; sinon le signal est perdu
   */
  static canPlaceProbeSignal(game: Game, playerId: string, anyProbe = false): boolean {
    const pieces = anyProbe ? game.board.solarSystem.probes : requirePlayer(game, playerId).probes;
    return pieces.some(p => this.isSignalPiece(p));
  }

  /**
   * Contrainte des signaux suivants de la même carte « secteur d'une sonde » :
   * carte 30 (une sonde par signal) : la sonde utilisée est retirée ; sinon (27, 28, 88, 118…) : tous dans le même secteur.
   */
  static scanFollowUp(interaction: ScanSectorSelection, sectorId: string, usedProbeId: string | undefined): ScanFollowUp | undefined {
    if (interaction.minOwnSignals) return { sectorId };
    if (!interaction.onlyProbes) return undefined;
    if (interaction.anyProbe) return { usedProbeIds: [...(interaction.usedProbeIds || []), usedProbeId!] };
    return { sectorId };
  }

  /**
   * Observation II : payer 1 Média pour marquer un signal dans le secteur de Mercure
   */
  /**
   * Bonus des technologies Observation II à IV possibles maintenant : pour chaque option, la raison qui l'empêche, ou
   * undefined si elle est possible (fenêtres de choix : option grisée avec sa raison ; création des choix du scan)
   */
  static observationAvailability(game: Game, playerId: string): { obs2?: string; obs3?: string; obs4Probe?: string; obs4Move?: string } {
    const player = requirePlayer(game, playerId);
    const launch = ProbeSystem.canLaunchProbe(game, playerId, false);
    return {
      obs2: player.mediaCoverage < 1 ? 'Aucun Média à défausser' : undefined,
      obs3: CardSystem.getHandCards(player).length === 0 ? 'Aucune carte en main' : undefined,
      obs4Probe: player.energy < 1 ? 'Énergie insuffisante' : !launch.canLaunch ? (launch.reason || 'Lancement impossible') : undefined,
      obs4Move: player.probes.some(p => p.state === ProbeState.IN_SOLAR_SYSTEM) ? undefined : 'Aucune sonde dans le système solaire',
    };
  }

  /**
   * Raison pour laquelle un bonus Observation du menu des récompenses ne peut plus servir (grisé) : Observation II sans
   * Média, III sans carte en main, IV sans énergie ni sonde (une seule des deux suffit) ; undefined sinon
   */
  static observationUnavailable(game: Game, playerId: string, state: InteractionState): string | undefined {
    const available = this.observationAvailability(game, playerId);
    if (state.type === 'CHOOSING_OBS2_ACTION') return available.obs2;
    if (state.type === 'CHOOSING_OBS3_ACTION') return available.obs3;
    if (state.type === 'CHOOSING_OBS4_ACTION' && available.obs4Probe && available.obs4Move) return `${available.obs4Probe} ; ${available.obs4Move.charAt(0).toLowerCase()}${available.obs4Move.slice(1)}`;
    return undefined;
  }

  static applyObservation2(game: Game, playerId: string, sequenceId: string): { updatedGame: Game, historyEntries: HistoryEntry[], newPendingInteractions: InteractionState[], error?: string } {
    const player = game.players.find(p => p.id === playerId);
    if (!player || player.mediaCoverage < 1) {
      return { updatedGame: game, historyEntries: [], newPendingInteractions: [], error: 'Média insuffisant pour utiliser Observation II' };
    }
    const solarSystem = game.board.solarSystem;
    const mercuryPos = getObjectPosition('mercury', solarSystem.rotationAngleLevel1, solarSystem.rotationAngleLevel2, solarSystem.rotationAngleLevel3, solarSystem.extraCelestialObjects)!;

    const updatedGame = cloneGame(game);
    updatedGame.players.find(p => p.id === playerId)!.mediaCoverage -= 1;
    const mercurySector = updatedGame.board.sectors[mercuryPos.absoluteSector - 1];
    const res = this.performSignalAndCover(updatedGame, playerId, mercurySector.id, ['paye 1 Média pour utiliser Observation II'], false, sequenceId);
    return {
      updatedGame: res.updatedGame,
      historyEntries: res.historyEntries.map(e => ({ ...e, sequenceId })),
      newPendingInteractions: res.newPendingInteractions.map(i => ({ ...i, sequenceId })),
    };
  }

  /**
   * Observation IV : payer 1 Énergie pour lancer une sonde, ou gagner 1 déplacement
   */
  static applyObservation4(game: Game, playerId: string, choice: 'PROBE' | 'MOVE', sequenceId: string): { updatedGame: Game, historyEntries: HistoryEntry[], newPendingInteractions: InteractionState[], error?: string } {
    if (choice === 'MOVE') {
      return {
        updatedGame: game,
        historyEntries: [{ message: 'choisit de gagner 1 déplacement (Observation IV)', playerId, sequenceId }],
        newPendingInteractions: [{ type: 'MOVING_PROBE', count: 1, sequenceId }],
      };
    }

    const player = game.players.find(p => p.id === playerId);
    if (!player || player.energy < 1) {
      return { updatedGame: game, historyEntries: [], newPendingInteractions: [], error: 'Énergie insuffisante pour utiliser Observation IV' };
    }
    let updatedGame = cloneGame(game);
    updatedGame.players.find(p => p.id === playerId)!.energy -= 1;
    const historyEntries: HistoryEntry[] = [{ message: 'paye 1 Énergie pour utiliser Observation IV (Lancement de sonde)', playerId, sequenceId }];

    // Lancement gratuit en crédits : l'énergie payée en tient lieu
    const launchRes = ProbeSystem.launchProbe(updatedGame, playerId, true, false);
    if (!launchRes.probeId) return { updatedGame, historyEntries, newPendingInteractions: [] };
    updatedGame = launchRes.updatedGame;
    // Message du lancement (avec le signal de Sentinel Probe Network), puis ses autres conséquences (mission déclenchée)
    historyEntries.push({ message: `${launchRes.historyEntries[0].message} (Observation IV)`, playerId, sequenceId });
    historyEntries.push(...launchRes.historyEntries.slice(1).map(entry => ({ ...entry, sequenceId })));
    return { updatedGame, historyEntries, newPendingInteractions: launchRes.newPendingInteractions };
  }
}
