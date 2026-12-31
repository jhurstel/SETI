/**
 * Système de gestion des sondes
 * 
 * Gère :
 * - Lancement de sondes
 * - Déplacement des sondes
 * - Mise en orbite
 * - Atterrissage
 * - Limites (max 1 sonde dans le système solaire sans technologie)
 */

import { SpeciesSystem } from './SpeciesSystem';
import { AgencySystem } from './AgencySystem';
import { ScanSystem } from './ScanSystem';
import { actionCost, missingCostReason, probeLimitBonus, xenolabRefusal } from '../core/agencyRules';
import { hasTechAbility } from '../core/agencyRules';
import { effectNumber, effectBonus, effectPvOrBonus } from '../core/cardEffects';
import { cloneGame } from '../core/cloneGame';
import { Game, Probe, ProbeState, Planet, Satellite, Bonus, GAME_CONSTANTS, DiskName, SectorNumber, HistoryEntry, AlienBoardType, InteractionState, LifeTraceType, MascamitesToken, RuleCheck } from '../core/types';
import { getObjectPosition, createRotationState, getVisibleLevel, getCell, rotateSector, RotationState, getAbsoluteSectorForProbe, getAllCelestialObjects, levelAngle } from '../core/SolarSystemPosition';
import { ResourceSystem } from './ResourceSystem';
import { CardSystem } from './CardSystem';
import { uniqueId } from '../core/ids';
import { requirePlayer } from '../core/players';

export class ProbeSystem {
  /**
   * Sonde du joueur (dans le système solaire) sur la case d'une planète.
   * Un satellite est ramené à sa planète parente. Renvoie aussi le nom de la planète pour l'historique.
   */
  static findProbeAtPlanet(game: Game, playerId: string, planetId: string): { probe: Probe; planetName: string } | null {
    const parent = game.board.planets.find(p => p.satellites?.some(s => s.id === planetId));
    const targetId = parent ? parent.id : planetId;
    const planetDef = getAllCelestialObjects(game.board.solarSystem.extraCelestialObjects || []).find(o => o.id === targetId);
    const player = game.players.find(p => p.id === playerId);
    if (!planetDef || !player) return null;

    // Comparaison en position relative (même disque, secteur et niveau de plateau) ; niveau 0/absent = plateau fixe
    const probe = player.probes.find(p =>
      p.state === ProbeState.IN_SOLAR_SYSTEM &&
      !!p.solarPosition &&
      p.solarPosition.disk === planetDef.position.disk &&
      p.solarPosition.sector === planetDef.position.sector &&
      (p.solarPosition.level || 0) === (planetDef.level || 0)
    );
    return probe ? { probe, planetName: planetDef.name } : null;
  }

  /**
   * Planètes (hors Terre) où le joueur peut mettre en orbite ou poser une de ses sondes,
   * coût compris : l'interface les met en avant quand le joueur choisit l'action.
   */
  static getPlayablePlanets(game: Game, playerId: string, mode: 'orbit' | 'land', checkCost: boolean = true): string[] {
    return getAllCelestialObjects(game.board.solarSystem.extraCelestialObjects || [])
      .filter(o => o.type === 'planet' && o.id !== 'earth')
      .filter(o => {
        const found = this.findProbeAtPlanet(game, playerId, o.id);
        if (!found) return false;
        return mode === 'orbit'
          ? this.canOrbit(game, playerId, found.probe.id, checkCost).canOrbit
          : this.canLand(game, playerId, found.probe.id, checkCost).canLand;
      })
      .map(o => o.id);
  }

  /** Bonus de l'emplacement d'orbite ou d'atterrissage visé (planète ou satellite). */
  static getSlotBonus(game: Game, planetId: string, mode: 'orbit' | 'land', slotIndex?: number): Bonus | undefined {
    if (mode === 'orbit') {
      const planet = game.board.planets.find(p => p.id === planetId);
      return slotIndex === undefined ? undefined : planet?.orbitSlots?.[slotIndex];
    }
    // Planète, planète d'Oumuamua ou lune ; sans case choisie, celle que prendra l'atterrisseur (comme landProbe)
    const body = this.landingBody(game, planetId);
    if (!body) return undefined;
    const landSlots = (body as Planet).landSlots;
    if (!landSlots) return (body as Satellite).landBonus;
    let index = slotIndex;
    if (index === undefined) {
      const occupied = new Set(body.landers.map(p => p.planetSlotIndex));
      index = 0;
      while (occupied.has(index)) index++;
    }
    // Au-delà des cases imprimées : le bonus de la dernière case
    return landSlots[Math.min(index, landSlots.length - 1)];
  }

  /**
   * Cartes « … et prélevez un spécimen » (GAIN_*_AND_SPECIMEN) : une orbite bonus autour de Jupiter ou Saturne
   * donne droit à un spécimen Mascamite s'il en reste sur la planète.
   */
  static shouldCollectSpecimen(game: Game, planetId: string, sourceCardId?: string): boolean {
    const specimenPlanetId = this.specimenPlanetId(game, planetId);
    if (!sourceCardId || !specimenPlanetId) return false;
    const sourceCard = this.findCard(game, sourceCardId);
    const grantsSpecimen = !!sourceCard?.passiveEffects?.some(e => ['GAIN_LANDING_AND_SPECIMEN', 'GAIN_SATELLITE_LANDING_AND_SPECIMEN', 'GAIN_ORBIT_OR_LAND_AND_SPECIMEN'].includes(e.type));
    const planet = game.board.planets.find(p => p.id === specimenPlanetId);
    return grantsSpecimen && !!planet?.mascamiteTokens?.length;
  }

  /**
   * Carte 19 (Assistance Gravitationnelle) : en arrivant sur une planète, 1 Média ou 1 déplacement gratuit.
   * Renvoie le déplacement à poursuivre (déplacements gratuits restants, plus celui choisi).
   */
  static chooseMediaOrMove(game: Game, playerId: string, choice: 'MEDIA' | 'MOVE', remainingMoves: number, sequenceId?: string): {
    updatedGame: Game; historyEntries: HistoryEntry[]; nextInteraction?: InteractionState;
  } {
    if (choice === 'MEDIA') {
      const updatedGame = cloneGame(game);
      const player = requirePlayer(updatedGame, playerId);
      player.mediaCoverage = Math.min(player.mediaCoverage + 1, GAME_CONSTANTS.MAX_MEDIA_COVERAGE);
      return {
        updatedGame,
        historyEntries: [{ message: `choisit de gagner ${ResourceSystem.formatResource(1, 'MEDIA')}`, playerId, sequenceId }],
        nextInteraction: remainingMoves > 0 ? { type: 'MOVING_PROBE', count: remainingMoves, sequenceId } : undefined,
      };
    }
    return {
      updatedGame: game,
      historyEntries: [{ message: 'choisit un déplacement gratuit', playerId, sequenceId }],
      nextInteraction: { type: 'MOVING_PROBE', count: remainingMoves + 1, sequenceId },
    };
  }

  /**
   * Carte jouée ou en jeu, où qu'elle soit (pioche, défausse, mains, cartes jouées).
   * Une carte mission jouée n'est plus qu'une mission du joueur : elle est cherchée aussi là (Exploration en Rover…)
   */
  static findCard(game: Game, cardId: string) {
    const allCards = [
      ...game.decks.cards, ...game.decks.discardPile,
      ...game.players.flatMap(p => [...p.cards, ...p.playedCards, ...p.missions.flatMap(m => m.originalCard ? [m.originalCard] : [])]),
    ];
    return allCards.find(c => c.id === cardId);
  }

  /** Planète porteuse de spécimens Mascamites (Jupiter ou Saturne) pour une planète ou une de ses lunes, sinon null */
  static specimenPlanetId(game: Game, planetId: string): string | null {
    const parent = game.board.planets.find(p => p.satellites?.some(s => s.id === planetId));
    const id = parent ? parent.id : planetId;
    return id === 'jupiter' || id === 'saturn' ? id : null;
  }

  /**
   * Crée la capsule d'un spécimen prélevé, posée sur la case de sa planète d'origine.
   * Modifie la partie reçue (à appeler sur une copie).
   */
  static createCapsule(game: Game, playerId: string, planetId: string, specimen: MascamitesToken): Probe {
    const player = requirePlayer(game, playerId);
    const planetDef = getAllCelestialObjects(game.board.solarSystem.extraCelestialObjects || []).find(o => o.id === planetId)!;

    const capsule: Probe = {
      id: `capsule_${playerId}_${uniqueId()}_${player.probes.length}`,
      ownerId: playerId,
      position: { x: 0, y: 0 },
      solarPosition: { disk: planetDef.position.disk, sector: planetDef.position.sector, level: planetDef.level || 0 },
      state: ProbeState.CAPSULE,
      planetId,
      specimen,
      isOrbiter: false,
      isLander: false,
    };
    player.probes.push(capsule);
    game.board.solarSystem.probes.push({ ...capsule });
    return capsule;
  }

  /** Capsule du joueur sur la case d'une planète (ex: Terre, Mars), en position relative comme findProbeAtPlanet */
  static findCapsuleOnPlanet(game: Game, playerId: string, planetId: string): Probe | undefined {
    const planetDef = getAllCelestialObjects(game.board.solarSystem.extraCelestialObjects || []).find(o => o.id === planetId)!;
    return requirePlayer(game, playerId).probes.find(p =>
      p.state === ProbeState.CAPSULE &&
      p.solarPosition.disk === planetDef.position.disk &&
      p.solarPosition.sector === planetDef.position.sector &&
      (p.solarPosition.level || 0) === (planetDef.level || 0)
    );
  }

  /** Le joueur peut recouvrir un cercle « ramener un spécimen » (GAIN_IF_SPECIMEN : capsule sur sa destination) */
  static hasClaimableSpecimenMission(game: Game, playerId: string): boolean {
    const player = requirePlayer(game, playerId);
    return CardSystem.claimableRequirements(game, playerId).some(({ missionId, requirementId }) =>
      player.missions.find(m => m.id === missionId)?.requirements.find(r => r.id === requirementId)?.type === 'GAIN_IF_SPECIMEN');
  }

  /** Retire une capsule (spécimen ramené). Modifie la partie reçue (à appeler sur une copie). */
  static removeCapsule(game: Game, playerId: string, capsuleId: string): void {
    const player = requirePlayer(game, playerId);
    player.probes = player.probes.filter(p => p.id !== capsuleId);
    game.board.solarSystem.probes = game.board.solarSystem.probes.filter(p => p.id !== capsuleId);
  }

  /**
   * Vérifie si un joueur peut lancer une sonde
   */
  static canLaunchProbe(game: Game, playerId: string, checkCost: boolean = true, ignoreLimit: boolean = false, xenolab: boolean = false): RuleCheck<'canLaunch'> {
    const player = requirePlayer(game, playerId);

    // Tuile Xenolab (extension) : coût réduit, si elle est active
    const xenolabReason = xenolab ? xenolabRefusal(player, 'launch') : undefined;
    if (xenolabReason) return { canLaunch: false, reason: xenolabReason };
    // Vérifier les crédits
    const costReason = checkCost ? missingCostReason(player, actionCost(game, player, 'launch', xenolab)) : undefined;
    if (costReason) return { canLaunch: false, reason: costReason };

    // Vérifier la limite de sondes dans le système solaire
    const probesInSystem = player.probes.filter(
      p => p.state === ProbeState.IN_SOLAR_SYSTEM
    );

    const maxProbes = this.maxProbesInSystem(game, playerId).max;

    if (!ignoreLimit && probesInSystem.length >= maxProbes) {
      return {
        canLaunch: false,
        reason: `Limite de sondes atteinte (max ${maxProbes} dans le système solaire)`
      };
    }

    return { canLaunch: true };
  }

  /**
   * Lance une sonde (place sur Terre) pour un joueur donné. Tient compte si action bonus (gratuit) et si limit ignorée.
   */
  static launchProbe(
    game: Game,
    playerId: string,
    free: boolean = false,
    ignoreLimit: boolean = false,
    xenolab: boolean = false
  ): {
    updatedGame: Game;
    probeId: string | null;
    historyEntries: HistoryEntry[];
    newPendingInteractions: InteractionState[];
  } {
    const updatedGame = cloneGame(game);
    const solarSystem = updatedGame.board.solarSystem;
    const player = updatedGame.players.find(p => p.id === playerId)!;
    const historyEntries = []
    const newPendingInteractions: InteractionState[] = [];
    let message: string;

    // Calculer la position réelle absolue de la Terre
    const earthPos = getObjectPosition('earth', solarSystem.rotationAngleLevel1, solarSystem.rotationAngleLevel2, solarSystem.rotationAngleLevel3, solarSystem.extraCelestialObjects)!;
    const earthDisk = earthPos.disk;
    const earthSector = earthPos.sector;

    // Vérifier la limite de sondes (même pour un lancement gratuit)
    if (!ignoreLimit) {
      const probesInSystem = player.probes.filter(p => p.state === ProbeState.IN_SOLAR_SYSTEM);
      const maxProbes = this.maxProbesInSystem(updatedGame, player.id).max;

      if (probesInSystem.length >= maxProbes) {
        const message = `Limite de sondes atteinte (max ${maxProbes}) dans le système solaire)`;
        historyEntries.push({ message, playerId: player.id, sequenceId: '' });
        return { updatedGame: game, probeId: null, historyEntries, newPendingInteractions };
      }
    }

    // Instancier la nouvelle sonde
    const probe: Probe = {
      id: `probe_${uniqueId()}_${playerId}`,
      ownerId: playerId,
      position: { x: 0, y: 0 },
      solarPosition: { disk: earthDisk, sector: earthSector, level: 3 },
      state: ProbeState.IN_SOLAR_SYSTEM,
      isOrbiter: false,
      isLander: false
    };
    player.probes.push(probe);

    const sequenceId = `launch-${uniqueId()}`;

    // Payer les crédits
    if (!free) {
      const cost = actionCost(updatedGame, player, 'launch', xenolab);
      player.credits -= cost.credits;
      if (xenolab) AgencySystem.flipXenolabTile(player, 'launch');
      message = `paye ${ResourceSystem.formatResource(cost.credits, 'CREDIT')}${xenolab ? ' (tuile Xenolab)' : ''} pour <strong>Lancer une sonde</strong> depuis la Terre`;
    } else {
      message = `lance 1 sonde depuis la Terre`;
    }
    historyEntries.push({ message, playerId: player.id, sequenceId });

    // Traitement des buffs permanents
    const hasFulfillable = CardSystem.processMissionBuffs(player, buff => buff.type === 'GAIN_ON_LAUNCH');
    if (hasFulfillable) {
      historyEntries.push({ message: 'déclenche une mission à recouvrir', playerId, sequenceId });
    }

    // Ajouter la sonde au système solaire en préservant tous les champs (y compris les angles de rotation)
    updatedGame.board.solarSystem.probes.push(probe);

    // Sentinel Probe Network (extension) : un signal dans le secteur de la sonde lancée (celui de la Terre)
    if (AgencySystem.launchSignal(updatedGame, player)) {
      const sectorId = updatedGame.board.sectors[earthPos.absoluteSector - 1].id;
      const signal = ScanSystem.performSignalAndCover(updatedGame, playerId, sectorId, [], false, sequenceId);
      // Une seule ligne : « lance 1 sonde depuis la Terre et marque un signal … (Sentinel Probe Network) »
      const [signalEntry, ...signalRest] = signal.historyEntries;
      const [launchEntry, ...launchRest] = historyEntries;
      const merged = { ...launchEntry, message: `${launchEntry.message} et ${signalEntry.message} grâce à "${AgencySystem.agencyOf(updatedGame, player)!.name}"` };
      return {
        updatedGame: signal.updatedGame,
        probeId: probe.id,
        historyEntries: [merged, ...launchRest, ...signalRest],
        newPendingInteractions: [...newPendingInteractions, ...signal.newPendingInteractions],
      };
    }

    return {
      updatedGame,
      probeId: probe.id,
      historyEntries,
      newPendingInteractions
    };
  }

  /**
   * Vérifie si un déplacement est valide
   */
  /** Le joueur a une sonde ou une capsule à déplacer dans le système solaire (les capsules se déplacent comme des sondes) */
  static hasMovablePiece(player: { probes: Probe[] }): boolean {
    return player.probes.some(p => (p.state === ProbeState.IN_SOLAR_SYSTEM || p.state === ProbeState.CAPSULE) && !!p.solarPosition);
  }

  static canMoveProbe(
    game: Game,
    playerId: string,
    probeId: string,
    availableFreeMovements: number = 0
  ): RuleCheck<'canMove', { energyCost?: number }> {
    const player = requirePlayer(game, playerId);

    const probe = player.probes.find(p => p.id === probeId);
    if (!probe) {
      return { canMove: false, reason: 'Sonde introuvable' };
    }

    if (probe.state !== ProbeState.IN_SOLAR_SYSTEM && probe.state !== ProbeState.CAPSULE) {
      return { canMove: false, reason: 'La sonde doit être dans le système solaire' };
    }

    const cost = this.getMovementCost(game, playerId, probeId);
    const usedFree = Math.min(cost, availableFreeMovements);
    const finalCost = cost - usedFree;

    // Vérifier l'énergie disponible
    if (player.energy < finalCost) {
      return {
        canMove: false,
        reason: `Nécessite ${finalCost} énergie${finalCost > 1 ? 's' : ''}`,
        energyCost: finalCost
      };
    }

    return { canMove: true, energyCost: finalCost };
  }

  /**
   * Calcule le coût du déplacement pour une sonde donnée (1 ou 2 si astéroïde)
   */
  /** Déplacements gratuits consommés par le prochain pas de la sonde (le reste est payé en énergie) */
  static freeMovementsUsed(game: Game, playerId: string, probeId: string, availableFreeMovements: number): number {
    return Math.min(this.getMovementCost(game, playerId, probeId), Math.max(0, availableFreeMovements));
  }

  static getMovementCost(game: Game, playerId: string, probeId: string): number {
    const player = game.players.find(p => p.id === playerId);
    const probe = player?.probes.find(p => p.id === probeId);

    if (!player || !probe || !probe.solarPosition) return 1;

    const rotationState = createRotationState(
      game.board.solarSystem.rotationAngleLevel1,
      game.board.solarSystem.rotationAngleLevel2,
      game.board.solarSystem.rotationAngleLevel3
    );

    const absoluteSector = getAbsoluteSectorForProbe(probe.solarPosition, rotationState); // getAbsoluteSectorForProbe doesn't use extraObjects
    const currentCell = getCell(probe.solarPosition.disk, absoluteSector, rotationState, game.board.solarSystem.extraCelestialObjects);

    let stepCost = 1;

    if (currentCell?.hasAsteroid) {
      const hasExploration2 = hasTechAbility(player, 'exploration-2');
      const hasAsteroidBuff = player.activeBuffs.some(b => b.type === 'ASTEROID_EXIT_COST');
      if (!hasExploration2 && !hasAsteroidBuff) {
        stepCost += 1;
      }
    }

    return stepCost;
  }

  /**
   * Déplace une sonde
   */
  static moveProbe(
    game: Game,
    playerId: string,
    probeId: string,
    targetDisk: DiskName,
    targetSector: SectorNumber,
    availableFreeMovements: number = 0,
    sequenceId?: string
  ): { updatedGame: Game, historyEntries: HistoryEntry[], newPendingInteractions: InteractionState[]  } {
    const validation = this.canMoveProbe(game, playerId, probeId, availableFreeMovements);
    if (!validation.canMove) {
      throw new Error(validation.reason);
    }

    let updatedGame = cloneGame(game);
    const player = updatedGame.players.find(p => p.id === playerId)!;
    const probe = player.probes.find(p => p.id === probeId)!;
    const energySpent = validation.energyCost!;
    // Une capsule se déplace comme une sonde : coût de sortie d'astéroïde, Médias des cases, Exploration II, carte 19,
    // visites et missions déclenchées par un déplacement
    const isCapsule = probe.state === ProbeState.CAPSULE;
    const movedObject = isCapsule ? 'une capsule' : 'une sonde';

    // Débiter l'énergie
    player.energy = Math.max(0, player.energy - energySpent);

    // Calculer le niveau cible en fonction de la rotation actuelle
    const rotationState = createRotationState(
      game.board.solarSystem.rotationAngleLevel1,
      game.board.solarSystem.rotationAngleLevel2,
      game.board.solarSystem.rotationAngleLevel3
    );
    const targetLevel = getVisibleLevel(targetDisk, targetSector, rotationState, updatedGame.board.solarSystem.extraCelestialObjects);

    // Convertir le secteur absolu en secteur relatif pour le stockage
    let relativeSector = targetSector;
    if (targetLevel === 3) {
      relativeSector = rotateSector(targetSector, -rotationState.level3Angle);
    } else if (targetLevel === 2) {
      relativeSector = rotateSector(targetSector, -rotationState.level2Angle);
    } else if (targetLevel === 1) {
      relativeSector = rotateSector(targetSector, -rotationState.level1Angle);
    }
    const targetCell = getCell(targetDisk, targetSector, rotationState, updatedGame.board.solarSystem.extraCelestialObjects);

    // Mettre à jour la position de la sonde
    probe.solarPosition = { disk: targetDisk, sector: relativeSector, level: targetLevel };

    // Vérifier les bonus média
    const bonus: Bonus = { media: 0, data: 0, pv: 0, credits: 0, energy: 0 };
    if (targetCell) {
      if (targetCell.hasComet) bonus.media = (bonus.media || 0) + 1;
      // La Terre ne donne pas de bonus de média
      if (targetCell.hasPlanet && targetCell.planetId !== 'earth') bonus.media = (bonus.media || 0) + 1;
      if (targetCell.hasAsteroid && hasTechAbility(player, 'exploration-2')) bonus.media = (bonus.media || 0) + 1;
    }

    // Carte 19 (Assistance Gravitationnelle) : sur une planète, 1 Média ou 1 déplacement au choix (proposé plus bas)
    const hasChoiceBuff = player.activeBuffs.some(b => b.type === 'CHOICE_MEDIA_OR_MOVE');
    const offersMediaOrMove = hasChoiceBuff && !!targetCell?.hasPlanet && targetCell.planetId !== 'earth';
    if (offersMediaOrMove && bonus.media && bonus.media > 0) {
      bonus.media = (bonus.media || 0) - 1;
    }

    // Gestion NO_MEDIA (Card ET.12)
    const hasNoMediaBuff = player.activeBuffs.some(b => b.type === 'NO_MEDIA');
    if (hasNoMediaBuff) {
      bonus.media = 0;
    }
    // Médias de la visite elle-même : ceux des cartes (Correction de Trajectoire…) sont annoncés avec leur carte
    const visitMedia = bonus.media ?? 0;

    // Construction du message
    let message = "";
    const objectName = targetCell?.hasComet ? "Visite de Comète" : targetCell?.hasAsteroid ? "Visite d'Astéroïdes" : targetCell?.hasPlanet ? `Visite de ${targetCell?.planetName}` : "une case vide";

    if (energySpent > 0) {
      message = `paye ${energySpent} énergie pour déplacer ${movedObject}`;
    } else {
      message = `déplace ${movedObject} gratuitement`;
    }
    // Visite sans Média (carte 19 : Média ou déplacement au choix ; ET.12 ; Terre…) : la visite reste nommée
    const isVisit = !!targetCell && (targetCell.hasPlanet || targetCell.hasComet || targetCell.hasAsteroid);
    if (isVisit && !(bonus.media && bonus.media > 0)) {
      message += ` (${objectName})`;
    }

    // Gestion des visites de planètes et bonus associés
    if (targetCell && targetCell.hasPlanet && targetCell.planetId) {
      const planetId = targetCell.planetId;

      const isNewVisit = !player.visitedPlanetsThisTurn.includes(planetId);
      // Enregistrer la visite si pas déjà fait (pour les stats ou bonus "planètes uniques")
      if (isNewVisit) {
        player.visitedPlanetsThisTurn.push(planetId);
      }

      // Vérifier et appliquer les buffs actifs (ex: Survol de Mars)
      // On filtre pour ne garder que ceux qui n'ont pas encore été consommés pour cette planète
      const buffsToTrigger = player.activeBuffs.filter(buff => buff.type === 'VISIT_BONUS' && buff.target === planetId);

      buffsToTrigger.forEach(buff => {
        const gain = effectPvOrBonus(buff);
        ResourceSystem.accumulateBonus(gain, bonus);
        message += ` et gagne ${ResourceSystem.formatBonus(gain).join(', ')} ("${buff.source}")`;
      });

      // Retirer les buffs consommés (pour ne pas gagner 2x les points si on revient sur la planète)
      if (buffsToTrigger.length > 0) {
        player.activeBuffs = player.activeBuffs.filter(buff => !(buff.type === 'VISIT_BONUS' && buff.target === planetId));
      }

      // EXT.12 : PV une fois le nombre de planètes différentes visitées ce tour-ci atteint
      const distinctBuffs = player.activeBuffs.filter(buff => buff.type === 'VISIT_DISTINCT_PLANETS' && player.visitedPlanetsThisTurn.length >= Number(buff.target));
      distinctBuffs.forEach(buff => {
        bonus.pv = (bonus.pv || 0) + effectNumber(buff);
        message += ` et gagne ${ResourceSystem.formatResource(effectNumber(buff), 'PV')} ("${buff.source}")`;
      });
      if (distinctBuffs.length > 0) player.activeBuffs = player.activeBuffs.filter(buff => !distinctBuffs.includes(buff));

      // Appliquer les bonus de visite unique (ex: Voile Solaire)
      if (isNewVisit) {
        const uniqueBuffs = player.activeBuffs.filter(buff => buff.type === 'VISIT_UNIQUE');
        uniqueBuffs.forEach(buff => {
          bonus.pv = (bonus.pv || 0) + effectNumber(buff);
          message += ` et gagne ${ResourceSystem.formatResource(effectNumber(buff), 'PV')} ("${buff.source}")`;
        });
      }
    }

    // Gestion des visites d'astéroïdes (ex: Survol d'Astéroïdes)
    if (targetCell && targetCell.hasAsteroid) {
      const asteroidBuffs = player.activeBuffs.filter(buff => buff.type === 'VISIT_ASTEROID');
      asteroidBuffs.forEach(buff => {
        bonus.data = (bonus.data || 0) + effectNumber(buff);
        message += ` et gagne ${ResourceSystem.formatResource(effectNumber(buff), 'DATA')} ("${buff.source}")`;
      });
      if (asteroidBuffs.length > 0) {
        player.activeBuffs = player.activeBuffs.filter(buff => buff.type !== 'VISIT_ASTEROID');
      }
    }

    // Gestion des visites de comètes (ex: Rencontre avec une Comète)
    if (targetCell && targetCell.hasComet) {
      const cometBuffs = player.activeBuffs.filter(buff => buff.type === 'VISIT_COMET');
      cometBuffs.forEach(buff => {
        bonus.pv = (bonus.pv || 0) + effectNumber(buff);
        message += ` et gagne ${ResourceSystem.formatResource(effectNumber(buff), 'PV')} ("${buff.source}")`;
      });
      if (cometBuffs.length > 0) {
        player.activeBuffs = player.activeBuffs.filter(buff => buff.type !== 'VISIT_COMET');
      }
    }

    // Gestion du déplacement sur le même disque (ex: Correction de Trajectoire)
    if (targetDisk === probe.solarPosition.disk) {
      const sameDiskBuffs = player.activeBuffs.filter(buff => buff.type === 'SAME_DISK_MOVE');
      sameDiskBuffs.forEach(buff => {
        const gain = effectBonus(buff);
        if (gain.pv) bonus.pv = (bonus.pv || 0) + gain.pv;
        if (gain.media) bonus.media = (bonus.media || 0) + gain.media; // Note: mediaBonus is applied to player.mediaCoverage later

        const gains: string[] = [];
        if (gain.pv) gains.push(ResourceSystem.formatResource(gain.pv, 'PV'));
        if (gain.media) gains.push(ResourceSystem.formatResource(gain.media, 'MEDIA'));
        message += ` et gagne ${gains.join(', ')} ("${buff.source}")`;
      });
      if (sameDiskBuffs.length > 0) {
        player.activeBuffs = player.activeBuffs.filter(buff => buff.type !== 'SAME_DISK_MOVE');
      }
    }

    if (visitMedia > 0) {
      message += ` et gagne ${visitMedia} média (${objectName})`;
    }

    // Traitement des missions conditionnelles (GAIN_ON_VISIT)
    const hasFulfillable = CardSystem.processMissionBuffs(player, buff => {
      // Planètes
      if (targetCell && targetCell.hasPlanet && targetCell.planetId) {
        if (buff.type === `GAIN_ON_VISIT_${targetCell.planetId.toUpperCase()}`) return true;
        if (buff.type === 'GAIN_ON_VISIT_PLANET' && targetCell.planetId !== 'earth') return true;
        // EXT.21 : planète où le joueur a un orbiteur
        const planetId = targetCell.planetId;
        if (buff.type === 'GAIN_ON_VISIT_ORBITED' && player.probes.some(p => p.state === ProbeState.IN_ORBIT && p.planetId === planetId)) return true;
      }
      // Astéroïdes
      if (targetCell && targetCell.hasAsteroid && buff.type === 'GAIN_ON_VISIT_ASTEROID') {
        return true;
      }
      return false;
    });  

    // Mettre à jour la position dans le système solaire (Immutabilité)
    const systemProbe = updatedGame.board.solarSystem.probes.find(p => p.id === probeId);
    if (systemProbe) {
      systemProbe.solarPosition = {
        disk: targetDisk,
        sector: relativeSector,
        level: targetLevel
      };
    }

    // Appliquer les bonus via ResourceSystem
    const currentSequenceId = sequenceId || `move-${uniqueId()}`;
    const res = ResourceSystem.processBonuses(bonus, updatedGame, playerId, 'move', currentSequenceId);
    updatedGame = res.updatedGame;

    const cost = this.getMovementCost(game, playerId, probeId);
    const usedFree = Math.min(cost, availableFreeMovements);
    const remaining = availableFreeMovements - usedFree;
    if (remaining > 0) {
      message += ` (${remaining} mouvement${remaining > 1 ? 's' : ''} gratuit${remaining > 1 ? 's' : ''} restant${remaining > 1 ? 's' : ''})`;
    }
    res.historyEntries.unshift({ message, playerId, sequenceId: currentSequenceId });

    // Capsule arrivée à destination (Terre, ou Mars pour ET.4) : sa mission « ramener un spécimen » peut être recouverte
    const specimenMissionReady = isCapsule && !this.hasClaimableSpecimenMission(game, playerId) && this.hasClaimableSpecimenMission(updatedGame, playerId);
    if (hasFulfillable || specimenMissionReady) {
      res.historyEntries.push({ message: 'déclenche une mission à recouvrir', playerId, sequenceId});
    }

    // Carte 19 : le choix interrompt le déplacement ; les déplacements gratuits restants sont repris après
    const newPendingInteractions = [...res.newPendingInteractions];
    if (offersMediaOrMove) {
      newPendingInteractions.push({ type: 'CHOOSING_MEDIA_OR_MOVE', remainingMoves: remaining, sequenceId: currentSequenceId });
    }

    return { updatedGame, historyEntries: res.historyEntries, newPendingInteractions };
  }

  /**
   * Vérifie si le joueur a une sonde sur une planète autre que la Terre et obtenir les infos de la planète
   */
  static probeOnPlanetInfo(
    game: Game,
    playerId: string
  ): {
    hasProbe: boolean;
    planetId?: string | null;
    hasOrbiter?: boolean;
    hasExploration3?: boolean;
    landCost?: number;
  } {
    const playerProbes = game.board.solarSystem.probes.filter(
      probe => probe.ownerId === playerId && probe.solarPosition
    );

    // Liste des planètes (sans la Terre)
    const planets = ['venus', 'mercury', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'oumuamua'];

    // Créer l'état de rotation pour calculer les positions absolues
    const rotationState = createRotationState(
      game.board.solarSystem.rotationAngleLevel1,
      game.board.solarSystem.rotationAngleLevel2,
      game.board.solarSystem.rotationAngleLevel3
    );

    for (const probe of playerProbes) {
      // Calculer le secteur absolu de la sonde
      const probeAbsoluteSector = getAbsoluteSectorForProbe(probe.solarPosition, rotationState);

      // Vérifier si la sonde est sur une planète
      for (const planetId of planets) {
        const planetPos = getObjectPosition(
          planetId,
          rotationState.level1Angle,
          rotationState.level2Angle,
          rotationState.level3Angle,
          game.board.solarSystem.extraCelestialObjects
        );

        // Comparer les positions absolues
        if (planetPos &&
          planetPos.disk === probe.solarPosition.disk &&
          planetPos.absoluteSector === probeAbsoluteSector) {

          // Trouver la planète dans le jeu pour vérifier les orbiteurs et le cout (reduit ou non)
          let planet = game.board.planets.find(p => p.id === planetId);
          if (!planet && planetId === 'oumuamua') {
            const species = game.species.find(s => s.name === AlienBoardType.OUMUAMUA);
            if (species) planet = species.planet;
          }
          const hasOrbiter = planet && planet.orbiters.length > 0 ? true : false;
          const hasExploration3 = hasTechAbility(requirePlayer(game, playerId), 'exploration-3');
          const landCost = hasExploration3
            ? (hasOrbiter ? GAME_CONSTANTS.LAND_COST_ENERGY_WITH_TECHNOLOGY_AND_ORBITER : GAME_CONSTANTS.LAND_COST_ENERGY_WITH_TECHNOLOGY)
            : (hasOrbiter ? GAME_CONSTANTS.LAND_COST_ENERGY_WITH_ORBITER : GAME_CONSTANTS.LAND_COST_ENERGY);

          return { hasProbe: true, planetId, hasOrbiter, hasExploration3, landCost };
        }
      }
    }
    return { hasProbe: false };
  }

  /**
   * Coût en énergie d'un atterrissage pour le joueur : celui de la planète où se trouve sa sonde (orbiteur présent,
   * Exploration III), sinon le coût de base, réduit par Exploration III
   */
  static currentLandCost(game: Game, playerId: string): number {
    const info = this.probeOnPlanetInfo(game, playerId);
    if (info.landCost !== undefined) return info.landCost;
    const hasExploration3 = hasTechAbility(requirePlayer(game, playerId), 'exploration-3');
    return hasExploration3 ? GAME_CONSTANTS.LAND_COST_ENERGY_WITH_TECHNOLOGY : GAME_CONSTANTS.LAND_COST_ENERGY;
  }

  /**
   * Vérifie si une sonde peut être mise en orbite
   */
  static canOrbit(
    game: Game,
    playerId: string,
    probeId: string,
    checkCost: boolean = true
  ): RuleCheck<'canOrbit'> {
    const player = requirePlayer(game, playerId);

    const probe = player.probes.find(p => p.id === probeId);
    if (!probe) {
      return { canOrbit: false, reason: 'Sonde introuvable' };
    }

    if (probe.state !== ProbeState.IN_SOLAR_SYSTEM) {
      return { canOrbit: false, reason: 'La sonde doit être dans le système solaire' };
    }

    // Vérifier que la sonde est sur une planète (pas Terre)
    const hasProbeOnPlanetInfo = this.probeOnPlanetInfo(game, playerId);
    if (!hasProbeOnPlanetInfo.hasProbe) {
      return { canOrbit: false, reason: 'La sonde doit être sur une planète autre que la Terre' };
    }

    // Vérifier les ressources
    if (checkCost && player.credits < GAME_CONSTANTS.ORBIT_COST_CREDITS) {
      return {
        canOrbit: false,
        reason: `Nécessite ${GAME_CONSTANTS.ORBIT_COST_CREDITS} crédit${GAME_CONSTANTS.ORBIT_COST_CREDITS > 1 ? 's' : ''}`
      };
    }

    if (checkCost && player.energy < GAME_CONSTANTS.ORBIT_COST_ENERGY) {
      return {
        canOrbit: false,
        reason: `Nécessite ${GAME_CONSTANTS.ORBIT_COST_ENERGY} énergie${GAME_CONSTANTS.ORBIT_COST_ENERGY > 1 ? 's' : ''}`
      };
    }

    return { canOrbit: true };
  }

  /**
   * Met une sonde en orbite
   */
  static orbitProbe(
    game: Game,
    playerId: string,
    probeId: string,
    planetId: string,
    sequenceId?: string,
    free: boolean = false,
    sourceId?: string
  ): {
    updatedGame: Game;
    isFirstOrbiter: boolean;
    planetId: string;
    historyEntries: HistoryEntry[];
    newPendingInteractions: InteractionState[];
  } {
    const validation = this.canOrbit(game, playerId, probeId, !free);
    if (!validation.canOrbit) {
      throw new Error(validation.reason);
    }

    const updatedGame = cloneGame(game);
    const player = updatedGame.players.find(p => p.id === playerId)!;
    const probe = player.probes.find(p => p.id === probeId)!;

    // Vérifier si c'est le premier orbiteur
    let planet = updatedGame.board.planets.find(p => p.id === planetId);
    if (!planet && planetId === 'oumuamua') {
      const species = updatedGame.species.find(s => s.name === AlienBoardType.OUMUAMUA);
      if (species) planet = species.planet;
    }
    const isFirstOrbiter = planet ? planet.orbiters.length === 0 : true;

    // Payer le coût
    if (!free) {
      player.credits -= GAME_CONSTANTS.ORBIT_COST_CREDITS;
      player.energy -= GAME_CONSTANTS.ORBIT_COST_ENERGY;
    }

    // Mettre à jour la sonde
    probe.state = ProbeState.IN_ORBIT;
    probe.planetId = planetId;
    probe.isOrbiter = true;

    // Ajouter la sonde aux orbiteurs de la planète
    if (planet) {
      planet.orbiters.push(probe);
    }

    // Retirer la sonde de la liste globale du système solaire
    // La sonde reste dans la liste du joueur, mais avec un état différent.
    updatedGame.board.solarSystem.probes = updatedGame.board.solarSystem.probes.filter(p => p.id !== probeId);

    // Récupérer la planète mise à jour pour les bonus
    const updatedPlanet = planet;

    const bonuses: Bonus = {};
    // Bonus planète
    if (updatedPlanet && updatedPlanet.orbitSlots) {
      // Au-delà des cases imprimées (pas de limite d'orbiteurs) : le bonus des suivants, celui de la dernière case
      const index = Math.min(updatedPlanet.orbiters.length - 1, updatedPlanet.orbitSlots.length - 1);
      const slotBonus = updatedPlanet.orbitSlots[index];
      if (slotBonus) ResourceSystem.accumulateBonus(slotBonus, bonuses);
    }

    const currentSequenceId = sequenceId || `orbit-${uniqueId()}`;
    const species = game.species.find(s => s.planet?.id === planetId);
    const speciesId = species?.id;
    const result = ResourceSystem.processBonuses(bonuses, updatedGame, playerId, 'orbit', currentSequenceId, speciesId);

    // Message de l'action (joueur humain comme robot), puis la ligne des gains, puis leurs conséquences (signal marqué…)
    const orbitName = planet?.name || planetId;
    result.historyEntries.unshift({
      message: free
        ? `<strong>Met en orbite</strong> (bonus) une sonde autour de ${orbitName}`
        : `paye ${ResourceSystem.formatResource(GAME_CONSTANTS.ORBIT_COST_CREDITS, 'CREDIT')} et ${ResourceSystem.formatResource(GAME_CONSTANTS.ORBIT_COST_ENERGY, 'ENERGY')} pour <strong>Mettre en orbite</strong> une sonde autour de ${orbitName}`,
      playerId,
      sequenceId: currentSequenceId,
    }, ...result.logs.map(log => ({ message: log, playerId, sequenceId: currentSequenceId })));

    // Glyphides (extension) : jeton Glyphe de la planète
    const orbitGlyph = SpeciesSystem.takeGlyph(result.updatedGame, playerId, 'onPlanets', planetId);
    if (orbitGlyph) result.historyEntries.push({ message: orbitGlyph, playerId, sequenceId: currentSequenceId });

    // Récupérer le joueur depuis l'état de jeu mis à jour (au cas où processBonuses aurait cloné le jeu)
    const updatedPlayer = result.updatedGame.players.find(p => p.id === playerId)!;

    // Traitement des buffs permanents
    const hasFulfillable = CardSystem.processMissionBuffs(updatedPlayer, buff => buff.type === 'GAIN_ON_ORBIT' || buff.type === 'GAIN_ON_ORBIT_OR_LAND');
    if (hasFulfillable) {
      result.historyEntries.push({ message: 'déclenche une mission à recouvrir', playerId, sequenceId: currentSequenceId});
    }

    // Orbite donnée par une carte « … et prélevez un spécimen » (ET.3) : prélèvement sur Jupiter ou Saturne
    if (sourceId && this.shouldCollectSpecimen(result.updatedGame, planetId, sourceId)) {
      result.newPendingInteractions.push({ type: 'COLLECTING_SPECIMEN', planetId: this.specimenPlanetId(result.updatedGame, planetId)!, sequenceId: currentSequenceId });
    }

    return {
      updatedGame: result.updatedGame,
      isFirstOrbiter,
      planetId,
      historyEntries: result.historyEntries,
      newPendingInteractions: result.newPendingInteractions
    };
  }

  /**
   * Vérifie si une sonde peut atterrir
   */
  static canLand(
    game: Game,
    playerId: string,
    probeId: string,
    checkCost: boolean = true
  ): RuleCheck<'canLand', { energyCost?: number }> {
    const player = requirePlayer(game, playerId);

    const probe = player.probes.find(p => p.id === probeId);
    if (!probe) {
      return { canLand: false, reason: 'Sonde introuvable' };
    }

    if (probe.state !== ProbeState.IN_SOLAR_SYSTEM) {
      return { canLand: false, reason: 'La sonde doit être dans le système solaire' };
    }

    // Vérifier que la sonde est sur une planète (pas Terre)
    const hasProbeOnPlanetInfo = this.probeOnPlanetInfo(game, playerId);
    if (!hasProbeOnPlanetInfo.hasProbe) {
      return { canLand: false, reason: 'La sonde doit être sur une planète autre que la Terre' };
    }

    // Vérifier l'énergie disponible
    if (checkCost && player.energy < hasProbeOnPlanetInfo.landCost!) {
      return {
        canLand: false,
        reason: `Nécessite ${hasProbeOnPlanetInfo.landCost!} énergie${hasProbeOnPlanetInfo.landCost! > 1 ? 's' : ''}`,
      };
    }

    return { canLand: true, reason: 'Atterrissage possible', energyCost: hasProbeOnPlanetInfo.landCost! };
  }

  /**
   * Atterrir sur une lune demande la technologie Exploration IV, sauf gain d'une carte qui l'autorise
   * (« même sans la technologie requise » : ignoreSatelliteLimit). Une planète n'est pas concernée.
   */
  static canLandOnSatellite(game: Game, playerId: string, planetId: string, ignoreSatelliteLimit: boolean = false): RuleCheck<'canLand'> {
    const isSatellite = game.board.planets.some(p => p.satellites?.some(s => s.id === planetId));
    if (!isSatellite || ignoreSatelliteLimit) return { canLand: true, reason: 'Atterrissage possible' };
    const hasExploration4 = hasTechAbility(requirePlayer(game, playerId), 'exploration-4');
    return hasExploration4 ? { canLand: true, reason: 'Atterrissage possible' } : { canLand: false, reason: 'Nécessite la technologie Exploration IV' };
  }

  /** Corps où l'on pose une sonde : planète, planète d'Oumuamua ou lune */
  private static landingBody(game: Game, planetId: string): Planet | Satellite | undefined {
    if (planetId === 'oumuamua') return game.species.find(s => s.name === AlienBoardType.OUMUAMUA)?.planet;
    return game.board.planets.find(p => p.id === planetId)
      ?? game.board.planets.flatMap(p => p.satellites || []).find(s => s.id === planetId);
  }

  /** La carte autorise à se poser sur une case (ou une lune) déjà occupée, en gagnant la récompense recouverte (Dragonfly) */
  static allowsOccupiedLanding(interaction: InteractionState): boolean {
    return interaction.type === 'LANDING_PROBE' && interaction.source === '16';
  }

  /** Premier emplacement d'atterrissage libre d'une planète ; au-delà des cases imprimées, il n'y a pas de limite (règles) */
  static nextLandingSlot(game: Game, planetId: string): number {
    const occupied = new Set((this.landingBody(game, planetId)?.landers || []).map(p => p.planetSlotIndex));
    let k = 0;
    while (occupied.has(k)) k++;
    return k;
  }

  /**
   * Emplacement visé par un atterrissage : une lune n'accueille qu'un atterrisseur, une planète se remplit dans l'ordre
   * (emplacement libre suivant) ; une case occupée seulement avec Dragonfly (allowOccupied). Sans emplacement : le suivant.
   */
  static canLandOnSlot(game: Game, planetId: string, slotIndex?: number, allowOccupied: boolean = false): RuleCheck<'canLand'> {
    const body = this.landingBody(game, planetId);
    if (!body) return { canLand: true, reason: 'Atterrissage possible' };
    if (!('landSlots' in body)) {
      return body.landers.length > 0 && !allowOccupied
        ? { canLand: false, reason: 'Cette lune a déjà un atterrisseur' }
        : { canLand: true, reason: 'Atterrissage possible' };
    }
    if (slotIndex === undefined || slotIndex === this.nextLandingSlot(game, planetId)) return { canLand: true, reason: 'Atterrissage possible' };
    const occupied = body.landers.some(p => p.planetSlotIndex === slotIndex);
    return allowOccupied && occupied && slotIndex < body.landSlots.length
      ? { canLand: true, reason: 'Atterrissage possible' }
      : { canLand: false, reason: "Cet emplacement d'atterrissage n'est pas disponible" };
  }

  /**
   * Case d'atterrissage cliquable dans l'interface (index d'une case imprimée) : l'emplacement à envoyer, ou null.
   * La case libre suivante ; quand toutes les cases imprimées sont prises, la dernière (l'atterrisseur va au-delà, bonus des suivants) ;
   * avec Dragonfly, aussi une case occupée.
   */
  static landingSlotForClick(game: Game, planetId: string, printedIndex: number, allowOccupied: boolean = false): number | null {
    const body = this.landingBody(game, planetId);
    if (!body || !('landSlots' in body)) return null;
    const next = this.nextLandingSlot(game, planetId);
    if (next === printedIndex || (next >= body.landSlots.length && printedIndex === body.landSlots.length - 1 && !allowOccupied)) return next;
    return this.canLandOnSlot(game, planetId, printedIndex, allowOccupied).canLand ? printedIndex : null;
  }

  /**
   * Fait atterrir une sonde
   */
  static landProbe(
    game: Game,
    playerId: string,
    probeId: string,
    planetId: string,
    free: boolean = false,
    forcedSlotIndex?: number,
    sourceId?: string,
    sequenceId?: string
  ): {
    updatedGame: Game;
    isFirstLander: boolean;
    isSecondLander: boolean;
    isThirdLander: boolean;
    planetId: string;
    historyEntries: HistoryEntry[];
    newPendingInteractions: InteractionState[];
  } {
    const validation = this.canLand(game, playerId, probeId, !free);
    if (!validation.canLand) {
      throw new Error(validation.reason);
    }

    const updatedGame = cloneGame(game);
    const player = updatedGame.players.find(p => p.id === playerId)!;
    const probe = player.probes.find(p => p.id === probeId)!;

    // Payer le coût
    player.energy = Math.max(0, player.energy - (free ? 0 : (validation.energyCost || GAME_CONSTANTS.LAND_COST_ENERGY)));

    // Identifier la cible (Planète ou Satellite)
    const targetBody = this.landingBody(updatedGame, planetId);

    const isFirstLander = targetBody ? targetBody.landers.length === 0 : true;
    const isSecondLander = targetBody ? targetBody.landers.length === 1 : false;
    const isThirdLander = targetBody ? targetBody.landers.length === 2 : false;

    // Mettre à jour la sonde
    probe.state = ProbeState.LANDED;
    probe.planetId = planetId;
    probe.isLander = true;

    let slotIndex = forcedSlotIndex;
    if (slotIndex === undefined) {
      const occupiedIndices = new Set((targetBody?.landers || []).map((p: Probe) => p.planetSlotIndex));
      let k = 0;
      while (occupiedIndices.has(k)) k++;
      slotIndex = k;
    }
    probe.planetSlotIndex = slotIndex;

    // Ajouter la sonde aux atterrisseurs de la cible
    if (targetBody) {
      targetBody.landers.push(probe);
    }

    // Retirer la sonde de la liste globale du système solaire
    updatedGame.board.solarSystem.probes = updatedGame.board.solarSystem.probes.filter(p => p.id !== probeId);

    const bonuses: Bonus = {};
    // Bonus planète (atterrissage)
    if (targetBody) {
      if ((targetBody as Planet).landSlots) {
        // Au-delà des cases imprimées (pas de limite d'atterrisseurs) : le bonus des suivants, celui de la dernière case
        const landSlots = (targetBody as Planet).landSlots;
        const slotBonus = landSlots[Math.min(slotIndex, landSlots.length - 1)];
        if (slotBonus) ResourceSystem.accumulateBonus(slotBonus, bonuses);
      } else if ((targetBody as Satellite).landBonus) {
        ResourceSystem.accumulateBonus((targetBody as Satellite).landBonus, bonuses);
      }
    }

    // Logique spécifique Carte 13 (Rover Perseverance)
    if (sourceId === '13') {
      const isMars = planetId === 'mars';
      const isMercury = planetId === 'mercury';
      const isMoon = updatedGame.board.planets.some(p => p.satellites?.some(s => s.id === planetId));

      if (isMars || isMercury || isMoon) {
        bonuses.pv = (bonuses.pv || 0) + 4;
      }
    }

    const currentSequenceId = sequenceId || `land-${uniqueId()}`;
    const species = game.species.find(s => s.planet?.id === planetId);
    const speciesId = species?.id;
    const result = ResourceSystem.processBonuses(bonuses, updatedGame, playerId, 'land', currentSequenceId, speciesId);

    // Message de l'action (joueur humain comme robot), puis la ligne des gains, puis leurs conséquences (signal marqué…)
    const landName = targetBody?.name || planetId;
    const landCost = validation.energyCost || GAME_CONSTANTS.LAND_COST_ENERGY;
    result.historyEntries.unshift({
      message: free
        ? `<strong>Pose une sonde</strong> (bonus) sur ${landName}`
        : `paye ${ResourceSystem.formatResource(landCost, 'ENERGY')} pour <strong>Poser une sonde</strong> sur ${landName}`,
      playerId,
      sequenceId: currentSequenceId,
    }, ...result.logs.map(log => ({ message: log, playerId, sequenceId: currentSequenceId })));

    // Glyphides (extension) : jeton Glyphe de la planète, ou de la planète d'une lune
    const landPlanetId = result.updatedGame.board.planets.find(p => p.id === planetId || p.satellites?.some(s => s.id === planetId))?.id ?? planetId;
    const landGlyph = SpeciesSystem.takeGlyph(result.updatedGame, playerId, 'onPlanets', landPlanetId);
    if (landGlyph) result.historyEntries.push({ message: landGlyph, playerId, sequenceId: currentSequenceId });

    // Récupérer le joueur depuis l'état de jeu mis à jour
    const updatedPlayer = result.updatedGame.players.find(p => p.id === playerId)!;

    // Bonus de la carte qui a donné l'atterrissage, seulement sur la planète indiquée (ET.30 : 3 PV sur Oumuamua)
    const landBonus = sourceId ? this.findCard(result.updatedGame, sourceId)?.passiveEffects?.find(e => e.type === 'LAND_BONUS' && e.target === planetId) : undefined;
    if (landBonus) {
      const [resource, amount] = String(landBonus.value).split(':');
      const bonusRes = ResourceSystem.processBonuses({ [resource]: parseInt(amount, 10) || 0 } as Bonus, result.updatedGame, playerId, 'land-bonus', currentSequenceId);
      result.updatedGame = bonusRes.updatedGame;
      if (bonusRes.logs.length > 0) result.historyEntries.push({ message: `${bonusRes.logs.join(', ')} ("${this.findCard(result.updatedGame, sourceId!)?.name}")`, playerId, sequenceId: currentSequenceId });
    }

    // Cartes « … et prélevez un spécimen » : sur Jupiter, Saturne ou une de leurs lunes, tant qu'il reste des spécimens
    if (sourceId && this.shouldCollectSpecimen(result.updatedGame, planetId, sourceId)) {
      result.newPendingInteractions.push({ type: 'COLLECTING_SPECIMEN', planetId: this.specimenPlanetId(result.updatedGame, planetId)!, sequenceId: sequenceId });
    }
  
    // Traitement des buffs permanents
    const hasFulfillable = CardSystem.processMissionBuffs(updatedPlayer, buff => buff.type === 'GAIN_ON_LAND' || buff.type === 'GAIN_ON_ORBIT_OR_LAND');
    if (hasFulfillable) {
      result.historyEntries.push({ message: 'déclenche une mission à recouvrir', playerId, sequenceId: currentSequenceId});
    }

    return {
      updatedGame: result.updatedGame,
      isFirstLander,
      isSecondLander,
      isThirdLander,
      planetId,
      historyEntries: result.historyEntries,
      newPendingInteractions: result.newPendingInteractions
    };
  }

  /**
   * Retire un orbiteur d'une planète (effet de carte)
   */
  static removeOrbiter(game: Game, playerId: string, planetId: string, orbiterIndex: number, sequenceId?: string): {
    updatedGame: Game;
    historyEntries: HistoryEntry[];
    newPendingInteractions: InteractionState[];
  } {
    const updatedGame = cloneGame(game);
    const player = updatedGame.players.find(p => p.id === playerId);
    const planet = updatedGame.board.planets.find(p => p.id === planetId);

    if (!player || !planet || !planet.orbiters[orbiterIndex] || planet.orbiters[orbiterIndex].ownerId !== playerId) {
      throw new Error("Impossible de retirer l'orbiteur.");
    }

    const removedProbe = planet.orbiters[orbiterIndex];

    // Retirer de la planète
    planet.orbiters.splice(orbiterIndex, 1);


    // Retirer de la liste du joueur
    player.probes = player.probes.filter(p => p.id !== removedProbe.id);

    // Appliquer les gains via ResourceSystem : 3 PV, 1 Donnée, 1 Carte
    const bonuses: Bonus = { pv: 3, data: 1, card: 1 };
    const currentSequenceId = sequenceId || `remove-orbiter-${uniqueId()}`;
    const res = ResourceSystem.processBonuses(bonuses, updatedGame, playerId, 'atmospheric_entry', currentSequenceId);

    // Message, ligne des gains, puis leurs conséquences
    res.historyEntries.unshift(...this.removalEntries(`retire un orbiteur de ${planet.name}`, res.logs, playerId, currentSequenceId));

    return {
      updatedGame: res.updatedGame,
      historyEntries: res.historyEntries,
      newPendingInteractions: res.newPendingInteractions
    };
  }

  /**
   * EXT.19 (Nouvelle Mission) : un orbiteur du joueur quitte la planète et redevient une sonde sur la case de cette planète
   * (la limite de sondes ne compte pas). Sans gain.
   */
  static orbiterToProbe(game: Game, playerId: string, planetId: string, sequenceId: string): { updatedGame: Game; historyEntries: HistoryEntry[]; newPendingInteractions: InteractionState[] } {
    const updatedGame = cloneGame(game);
    const player = requirePlayer(updatedGame, playerId);
    const planet = updatedGame.board.planets.find(p => p.id === planetId);
    const index = planet ? planet.orbiters.findIndex(p => p.ownerId === playerId) : -1;
    if (!planet || index === -1) throw new Error("Impossible de retirer l'orbiteur.");
    const [orbiter] = planet.orbiters.splice(index, 1);
    const solar = updatedGame.board.solarSystem;
    const rotationState = createRotationState(solar.rotationAngleLevel1, solar.rotationAngleLevel2, solar.rotationAngleLevel3);
    const pos = getObjectPosition(planetId, solar.rotationAngleLevel1, solar.rotationAngleLevel2, solar.rotationAngleLevel3, solar.extraCelestialObjects)!;
    const level = getVisibleLevel(pos.disk, pos.absoluteSector, rotationState, solar.extraCelestialObjects);
    const solarPosition = { disk: pos.disk, sector: rotateSector(pos.absoluteSector, -levelAngle(rotationState, level)), level };
    const probe: Probe = { ...orbiter, state: ProbeState.IN_SOLAR_SYSTEM, isOrbiter: false, planetId: undefined, solarPosition };
    player.probes = player.probes.map(p => (p.id === orbiter.id ? probe : p));
    solar.probes.push({ ...probe });
    return {
      updatedGame,
      historyEntries: [{ message: `retire son orbiteur de ${planet.name} : une sonde est posée sur la case de la planète`, playerId, sequenceId }],
      newPendingInteractions: [],
    };
  }

  /**
   * Retire un atterrisseur (carte 84, Retour d'échantillons) d'une planète, d'une lune ou de la planète d'Oumuamua :
   * `landerIndex` est sa position dans la liste des atterrisseurs du corps. Gain : 1 trace de vie jaune.
   */
  static removeLander(game: Game, playerId: string, planetId: string, landerIndex: number, sequenceId?: string): {
    updatedGame: Game;
    historyEntries: HistoryEntry[];
    newPendingInteractions: InteractionState[];
  } {
    const updatedGame = cloneGame(game);
    const player = requirePlayer(updatedGame, playerId);
    const body = this.landingBody(updatedGame, planetId);

    if (!body || body.landers[landerIndex]?.ownerId !== playerId) {
      throw new Error("Impossible de retirer l'atterrisseur.");
    }

    const [removedProbe] = body.landers.splice(landerIndex, 1);
    player.probes = player.probes.filter(p => p.id !== removedProbe.id);

    const bonuses: Bonus = { lifetraces: [{ amount: 1, scope: LifeTraceType.YELLOW }] };
    const currentSequenceId = sequenceId || `remove-lander-${uniqueId()}`;
    const res = ResourceSystem.processBonuses(bonuses, updatedGame, playerId, 'sample_return', currentSequenceId);
    res.historyEntries.unshift(...this.removalEntries(`retire un atterrisseur de ${body.name}`, res.logs, playerId, currentSequenceId));

    return {
      updatedGame: res.updatedGame,
      historyEntries: res.historyEntries,
      newPendingInteractions: res.newPendingInteractions
    };
  }

  /** Message d'un retrait de sonde, suivi sur la même ligne de ses gains (« retire un atterrisseur de Mars et gagne … »), puis les autres lignes */
  private static removalEntries(message: string, logs: string[], playerId: string, sequenceId: string): HistoryEntry[] {
    const gainsIndex = logs.findIndex(log => log.startsWith('gagne '));
    const head = gainsIndex === -1 ? message : `${message} et ${logs[gainsIndex]}`;
    return [head, ...logs.filter((_, i) => i !== gainsIndex)].map(text => ({ message: text, playerId, sequenceId }));
  }

  /** Corps (planète, lune, planète d'Oumuamua) où le joueur a au moins un atterrisseur : ceux qu'il peut retirer (carte 84) */
  static landerBodies(game: Game, playerId: string): string[] {
    const oumuamua = game.species.find(s => s.name === AlienBoardType.OUMUAMUA)?.planet;
    const bodies: (Planet | Satellite)[] = [...game.board.planets, ...game.board.planets.flatMap(p => p.satellites || []), ...(oumuamua ? [oumuamua] : [])];
    return bodies.filter(b => b.landers.some(l => l.ownerId === playerId)).map(b => b.id);
  }

  /**
   * Position, dans la liste des atterrisseurs du corps, de celui du joueur sur la case `slotIndex` (celle de l'interface :
   * le dernier posé si plusieurs y sont), ou du premier du joueur sans case ; -1 s'il n'y en a pas.
   */
  static ownLanderIndex(game: Game, playerId: string, planetId: string, slotIndex?: number): number {
    const landers = this.landingBody(game, planetId)?.landers ?? [];
    const indices = landers.map((l, i) => ({ l, i })).filter(({ l }) => l.ownerId === playerId && (slotIndex === undefined || l.planetSlotIndex === slotIndex));
    return indices.length === 0 ? -1 : slotIndex === undefined ? indices[0].i : indices[indices.length - 1].i;
  }

  /**
   * Met à jour les positions des sondes après une rotation du système solaire
   */
  static updateProbesAfterRotation(
    game: Game,
    oldRotationState: RotationState,
    newRotationState: RotationState,
    extraObjects: import('../core/types').CelestialObject[]
  ): { game: Game; pushes: { playerId: string; message: string }[] } {
    const updatedGame = cloneGame(game);
    // Une entrée d'historique par sonde poussée, au nom de son propriétaire
    const pushes: { playerId: string; message: string }[] = [];

    // Déterminer la direction de la poussée
    // Si l'angle diminue (rotation anti-horaire), les secteurs avancent (1->2->3)
    let pushDirection = 0;
    if (newRotationState.level1Angle < oldRotationState.level1Angle ||
      newRotationState.level2Angle < oldRotationState.level2Angle ||
      newRotationState.level3Angle < oldRotationState.level3Angle) {
      pushDirection = 1;
    } else if (newRotationState.level1Angle > oldRotationState.level1Angle ||
      newRotationState.level2Angle > oldRotationState.level2Angle ||
      newRotationState.level3Angle > oldRotationState.level3Angle) {
      pushDirection = -1;
    }

    // Mettre à jour les sondes des joueurs
    for (const player of updatedGame.players) {
      let playerMediaGain = 0;

      for (let i = 0; i < player.probes.length; i++) {
        const probe = player.probes[i];
        if ((probe.state !== ProbeState.IN_SOLAR_SYSTEM && probe.state !== ProbeState.CAPSULE) || !probe.solarPosition) {
          continue;
        }

        const pos = probe.solarPosition;

        // Vérifier si la sonde tourne avec son plateau (riding)
        const isRiding = pos.level !== 0 && levelAngle(oldRotationState, pos.level) !== levelAngle(newRotationState, pos.level);

        if (isRiding) {
          this.recalculateProbePosition(probe, oldRotationState, newRotationState, extraObjects);
        } else {
          // La sonde ne tourne pas (ex: sur L0). Vérifier si elle est recouverte.
          const absoluteSector = rotateSector(pos.sector, levelAngle(oldRotationState, pos.level));

          const newVisibleLevel = getVisibleLevel(pos.disk, absoluteSector, newRotationState, extraObjects);

          // Si recouverte par un niveau supérieur qui a bougé -> Poussée
          // Note: La hiérarchie visuelle est Level 3 (Haut) > Level 2 > Level 1 > Level 0 (Bas/Fixe)
          // On est recouvert si le nouveau niveau visible est > au nôtre (ex: 2 couvre 1)
          // Ou si on est sur le niveau 0 et qu'un niveau > 0 nous couvre
          const currentLevel = pos.level || 0;
          const isCovered = newVisibleLevel !== 0 && (currentLevel === 0 || newVisibleLevel > currentLevel);

          if (isCovered && pushDirection !== 0) {
            const sectorIndex = (absoluteSector - 1 + pushDirection + 8) % 8;
            const newAbsoluteSector = (sectorIndex + 1) as SectorNumber;

            const levelAtNewPos = getVisibleLevel(pos.disk, newAbsoluteSector, newRotationState, extraObjects);

            const newRelativeSector = rotateSector(newAbsoluteSector, -levelAngle(newRotationState, levelAtNewPos));

            // Vérifier gains média
            const cell = getCell(pos.disk, newAbsoluteSector, newRotationState, extraObjects);
            let mediaGain = 0;
            let objectName = "";
            if (cell) {
              if (cell.hasComet) { mediaGain++; objectName = "Visite de Comète"; }
              if (cell.hasPlanet && cell.planetId !== 'earth') { mediaGain++; objectName = `Visite de ${cell.planetName}`; }
              if (cell.hasAsteroid && hasTechAbility(player, 'exploration-2')) { mediaGain++; objectName = "Visite d'Astéroïdes"; }
            }

            if (mediaGain > 0) {
              playerMediaGain += mediaGain;
              pushes.push({ playerId: player.id, message: `voit sa sonde poussée par la rotation (${objectName}) et gagne ${ResourceSystem.formatResource(mediaGain, 'MEDIA')}` });
            } else {
              pushes.push({ playerId: player.id, message: 'voit sa sonde poussée par la rotation' });
            }

            probe.solarPosition = {
              disk: pos.disk,
              sector: newRelativeSector,
              level: levelAtNewPos
            };
          } else {
            this.recalculateProbePosition(probe, oldRotationState, newRotationState, extraObjects);
          }
        }
      }

      if (playerMediaGain > 0) {
        player.mediaCoverage = Math.min(player.mediaCoverage + playerMediaGain, GAME_CONSTANTS.MAX_MEDIA_COVERAGE);
      }
    }

    // Mettre à jour les sondes du système solaire (copie de celles des joueurs)
    updatedGame.board.solarSystem.probes = updatedGame.players.flatMap(p => p.probes.filter(probe => probe.state === ProbeState.IN_SOLAR_SYSTEM || probe.state === ProbeState.CAPSULE));

    return { game: updatedGame, pushes };
  }

  private static recalculateProbePosition(
    probe: Probe,
    oldRotationState: RotationState,
    newRotationState: RotationState,
    extraObjects: import('../core/types').CelestialObject[]
  ): void {
    const pos = probe.solarPosition;

    // 1. Calculer la position absolue "attendue" après rotation
    // Si la sonde est sur un plateau qui tourne, elle bouge avec lui (isRiding = true)
    // Si elle est sur un plateau fixe (par rapport à la rotation), elle reste sur place (isRiding = false)

    const isRiding = pos.level !== 0 && levelAngle(oldRotationState, pos.level) !== levelAngle(newRotationState, pos.level);

    // La sonde tourne avec son plateau (secteur relatif inchangé) ou garde sa position absolue
    const absoluteSector = rotateSector(pos.sector, levelAngle(isRiding ? newRotationState : oldRotationState, pos.level));

    // 2. Recalculer le niveau visible à cette position absolue (elle a peut-être été recouverte ou découverte)
    const newLevel = getVisibleLevel(pos.disk, absoluteSector, newRotationState, extraObjects);

    // 3. Recalculer le secteur relatif pour ce nouveau niveau
    const newRelativeSector = rotateSector(absoluteSector, -levelAngle(newRotationState, newLevel));

    probe.solarPosition.sector = newRelativeSector;
    probe.solarPosition.level = newLevel;
  }

  /**
   * Vérifie si un joueur a une présence (orbiteur ou atterrisseur) sur une planète ou ses lunes
   */
  /**
   * Nombre de sondes que le joueur peut avoir dans le système solaire : 1, 2 avec Exploration I, plus la sonde de son
   * agence (Orbital Dynamics : `agency`)
   */
  static maxProbesInSystem(game: Game, playerId: string): { max: number; agency: number } {
    const player = requirePlayer(game, playerId);
    const agency = probeLimitBonus(game, player);
    const base = hasTechAbility(player, 'exploration-1') ? GAME_CONSTANTS.MAX_PROBES_PER_SYSTEM_WITH_TECHNOLOGY : GAME_CONSTANTS.MAX_PROBES_PER_SYSTEM;
    return { max: base + agency, agency };
  }

  /**
   * Orbiteur de départ (cartes Démarrage rapide, extension) : posé autour de la planète sans payer ni gagner sa
   * récompense, à la place du prochain orbiteur. `ownerId` : un joueur (sa sonde, en orbite) ou le neutre (sur la planète
   * seulement, sans compter pour personne). Rend le message de l'historique (sans le nom du joueur).
   */
  static placeStartOrbiter(game: Game, ownerId: string, planetId: string): { updatedGame: Game; message: string } {
    const updatedGame = cloneGame(game);
    const planet = updatedGame.board.planets.find(p => p.id === planetId);
    if (!planet) return { updatedGame: game, message: '' };
    const solarSystem = updatedGame.board.solarSystem;
    const position = getObjectPosition(planetId, solarSystem.rotationAngleLevel1, solarSystem.rotationAngleLevel2, solarSystem.rotationAngleLevel3, solarSystem.extraCelestialObjects)!;
    const probe: Probe = {
      id: `probe_${uniqueId()}_${ownerId}`,
      ownerId,
      position: { x: 0, y: 0 },
      solarPosition: { disk: position.disk, sector: position.absoluteSector, level: 0 },
      state: ProbeState.IN_ORBIT,
      planetId,
      isOrbiter: true,
      isLander: false,
    };
    planet.orbiters.push(probe);
    updatedGame.players.find(p => p.id === ownerId)?.probes.push(probe);
    return { updatedGame, message: `1 orbiteur autour de ${planet.name}` };
  }

  static hasPresenceOnPlanet(game: Game, playerId: string, planetId: string): boolean {
    let planet = game.board.planets.find(p => p.id === planetId);
    if (!planet && planetId === 'oumuamua') {
      const species = game.species.find(s => s.name === AlienBoardType.OUMUAMUA);
      if (species) planet = species.planet;
    }
    if (!planet) return false;

    // Vérifier orbiteurs sur la planète
    if (planet.orbiters.some(p => p.ownerId === playerId)) return true;

    // Vérifier atterrisseurs sur la planète
    if (planet.landers.some(p => p.ownerId === playerId)) return true;

    // Vérifier satellites
    if (planet.satellites) {
      for (const sat of planet.satellites) {
        if (sat.landers && sat.landers.some(p => p.ownerId === playerId)) return true;
      }
    }

    return false;
  }
}