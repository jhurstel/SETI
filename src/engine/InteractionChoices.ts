import { Bonus, Card, DiskName, Game, HistoryEntry, Interaction, InteractionState, LifeTraceLocation, LifeTraceType, SectorNumber, Technology, TechnologyCategory } from '../core/types';
import { GameEngine } from './Game';
import { MoveProbeAction } from '../actions/MoveProbeAction';
import { SpeciesSystem } from '../systems/SpeciesSystem';
import { TechnologySystem } from '../systems/TechnologySystem';
import { ComputerSystem } from '../systems/ComputerSystem';
import { ProbeSystem } from '../systems/ProbeSystem';
import { CardSystem } from '../systems/CardSystem';
import { ScanFollowUp, ScanSystem } from '../systems/ScanSystem';
import { ResourceSystem } from '../systems/ResourceSystem';
import { ScoreManager } from './ScoreManager';
import { uniqueId } from '../core/ids';
import { cloneGame } from '../core/cloneGame';
import { privateText } from '../core/historyText';
import { PassAction } from '../actions/PassAction';
import { requirePlayer } from '../core/players';
import { MAX_SIGNAL_TOKENS_PER_SCAN } from '../core/expansion';
import { amoebaSectionName, amoebaState, sectionOrganelles } from '../core/amoeba';
import { cardsWithSymbol, EXPANSION_FREE_ACTION_SYMBOLS, freeActionTimes, ownOrbiterPlanets, revenueGain, tripleActionCards, unaccomplishedMissions } from '../core/expansionCards';

/** Résultat d'un choix fait sur une interaction en attente. */
export interface ChoiceResult {
  updatedGame: Game;
  historyEntries: HistoryEntry[];
  newPendingInteractions: InteractionState[];
  /** Même interaction à poursuivre (placements ou déplacements restants), après les interactions déclenchées */
  nextInteraction?: InteractionState;
  /** Annonce à afficher (palier atteint en finissant son tour par la carte de fin de manche…) */
  notification?: string;
  error?: string;
}


const refused = (game: Game, error: string): ChoiceResult => ({ updatedGame: game, historyEntries: [], newPendingInteractions: [], error });

/**
 * Application d'un choix sur une interaction en attente : même implémentation pour le joueur humain
 * (BoardUI, le choix vient d'un clic) et pour les robots (AIController, le choix vient d'une simulation
 * ou d'un tirage). Seul le choix diffère, jamais la règle.
 */
export class InteractionChoices {
  /**
   * Après un choix : l'indicateur `isSpeciesDiscovered` est remis à zéro. La découverte elle-même est écrite
   * dans l'historique par la trace de vie qui la déclenche (après la trace, avant les cartes Alien), et la session
   * en tire l'annonce.
   */
  static noteDiscovery(before: Game, result: ChoiceResult): ChoiceResult {
    if (result.updatedGame !== before) result.updatedGame.isSpeciesDiscovered = false;
    return result;
  }

  /** Place une trace de vie sur l'emplacement choisi d'un plateau Alien. */
  static placeLifeTrace(
    game: Game,
    playerId: string,
    interaction: Interaction<'PLACING_LIFE_TRACE'>,
    boardIndex: number,
    color: LifeTraceType,
    slotType: LifeTraceLocation,
    slotIndex?: number,
  ): ChoiceResult {
    if (interaction.color !== LifeTraceType.ANY && interaction.color !== color) {
      return { updatedGame: game, historyEntries: [], newPendingInteractions: [], error: 'Couleur de trace de vie non autorisée' };
    }
    if (interaction.boardIndices && !interaction.boardIndices.includes(boardIndex)) {
      return { updatedGame: game, historyEntries: [], newPendingInteractions: [], error: 'Plateau Alien non autorisé' };
    }
    const sequenceId = interaction.sequenceId || `trace-${uniqueId()}`;
    const placed = SpeciesSystem.placeLifeTrace(game, boardIndex, color, playerId, sequenceId, slotType, slotIndex);
    const result: ChoiceResult = {
      updatedGame: placed.updatedGame,
      historyEntries: placed.historyEntries.map(e => ({ ...e, sequenceId: e.sequenceId || sequenceId })),
      newPendingInteractions: placed.newPendingInteractions.map(i => ({ ...i, sequenceId: i.sequenceId || sequenceId })),
    };
    return this.noteDiscovery(game, result);
  }

  /** Prend une carte Alien (`cardId` de la rangée de l'espèce, ou 'deck' pour la pioche). */
  static acquireAlienCard(game: Game, playerId: string, interaction: Interaction<'ACQUIRING_ALIEN_CARD'>, cardId: string): ChoiceResult {
    const sequenceId = interaction.sequenceId || `alien-card-${uniqueId()}`;
    const { updatedGame, drawnCard } = SpeciesSystem.acquireAlienCard(game, playerId, interaction.speciesId, cardId);
    if (!drawnCard) {
      return { updatedGame: game, historyEntries: [], newPendingInteractions: [], error: 'Aucune carte Alien disponible' };
    }
    const name = cardId === 'deck' ? privateText(playerId, `"${drawnCard.name}"`) : `"${drawnCard.name}"`;
    return {
      updatedGame,
      historyEntries: [{ message: `choisit la carte Alien ${name} ${cardId === 'deck' ? 'de la pioche' : 'de la rangée'}`, playerId, sequenceId }],
      // Plusieurs cartes à prendre : la même interaction reste en attente pour les suivantes
      newPendingInteractions: interaction.count > 1 ? [{ ...interaction, count: interaction.count - 1, sequenceId }] : [],
    };
  }

  /** Place un marqueur sur une tuile objectif (palier de score). */
  static placeObjectiveMarker(game: Game, playerId: string, interaction: Interaction<'PLACING_OBJECTIVE_MARKER'>, tileId: string): ChoiceResult {
    const sequenceId = interaction.sequenceId || `objective-${uniqueId()}`;
    const result = ScoreManager.placeObjectiveMarker(game, playerId, tileId, interaction.milestone);
    if (!result.success) {
      return { updatedGame: game, historyEntries: [], newPendingInteractions: [], error: result.error || 'Marqueur impossible à placer' };
    }
    return {
      updatedGame: result.updatedGame,
      historyEntries: result.logMessage ? [{ message: result.logMessage, playerId, sequenceId }] : [],
      newPendingInteractions: [],
    };
  }

  /**
   * Technologie choisie pour un gain (ACQUIRING_TECH) ou après le choix de la colonne d'ordinateur
   * (SELECTING_COMPUTER_SLOT). La technologie doit faire partie de TechnologySystem.acquirableTechs ;
   * une technologie Informatique demande d'abord une colonne (interaction SELECTING_COMPUTER_SLOT renvoyée)
   * si le joueur en a une de libre. Le renoncement au bonus de tuile (noTileBonus) suit l'interaction.
   */
  static acquireTech(
    game: Game,
    playerId: string,
    interaction: Interaction<'ACQUIRING_TECH'> | Interaction<'SELECTING_COMPUTER_SLOT'>,
    tech: Technology,
    computerCol?: number,
  ): ChoiceResult {
    const sequenceId = interaction.sequenceId || `tech-${uniqueId()}`;
    const player = requirePlayer(game, playerId);
    const freeColumns = ComputerSystem.TECH_COLUMNS.filter(col => ComputerSystem.canAssignTechnology(player, col).canAssign);

    if (interaction.type === 'ACQUIRING_TECH') {
      const allowed = TechnologySystem.acquirableTechs(game, playerId, { categories: interaction.categories, sharedOnly: interaction.sharedOnly });
      if (!allowed.some(t => t.id === tech.id)) return refused(game, 'Cette technologie ne peut pas être prise pour ce gain');
      if (tech.type === TechnologyCategory.COMPUTING && computerCol === undefined && freeColumns.length > 0) {
        return { updatedGame: game, historyEntries: [], newPendingInteractions: [{ type: 'SELECTING_COMPUTER_SLOT', tech, noTileBonus: interaction.noTileBonus, sequenceId }] };
      }
    }
    if (tech.type === TechnologyCategory.COMPUTING && computerCol !== undefined) {
      const check = ComputerSystem.canAssignTechnology(player, computerCol);
      if (!check.canAssign) return refused(game, check.reason);
    } else if (tech.type === TechnologyCategory.COMPUTING && freeColumns.length > 0) {
      return refused(game, "Choisissez une colonne de l'ordinateur");
    }

    const res = TechnologySystem.acquireTechnology(game, playerId, tech, computerCol, interaction.noTileBonus ?? false);
    return {
      updatedGame: res.updatedGame,
      historyEntries: res.historyEntries.map(e => ({ ...e, sequenceId: e.sequenceId || sequenceId })),
      newPendingInteractions: res.newPendingInteractions.map(i => ({ ...i, sequenceId })),
    };
  }

  /** Tuile Message Centaurienne choisie : elle résout le palier qui a déclenché l'interaction (markerId). */
  static claimCentaurienReward(game: Game, playerId: string, interaction: Interaction<'CHOOSING_CENTAURIEN_REWARD'>, tokenIndex: number): ChoiceResult {
    const res = SpeciesSystem.claimCentaurienReward(game, playerId, tokenIndex, interaction.markerId);
    if (res.updatedGame === game) return refused(game, 'Tuile Message indisponible');
    return { updatedGame: res.updatedGame, historyEntries: res.historyEntries, newPendingInteractions: res.newPendingInteractions };
  }

  /**
   * Choix dans le menu des actions bonus : l'action choisie devient active ; le menu, mis à jour, revient
   * ensuite tant qu'il reste des actions (sauf pour une mission : ses conditions ne sont pas imposées
   * toutes d'un coup).
   */
  static chooseBonusAction(interaction: Interaction<'CHOOSING_BONUS_ACTION'>, choiceIndex: number): { next: InteractionState; menu?: InteractionState } | null {
    const choice = interaction.choices[choiceIndex];
    if (!choice || choice.done) return null;
    const choices = interaction.choices.map((c, i) => i === choiceIndex ? { ...c, done: true } : c);
    const keepMenu = choice.state.type !== 'CLAIMING_MISSION_REQUIREMENT' && choices.some(c => !c.done);
    return { next: choice.state, menu: keepMenu ? { ...interaction, choices } : undefined };
  }

  /**
   * Orbite ou atterrissage gratuit (gain d'une carte ou d'un bonus) avec la sonde du joueur sur la planète.
   * S'il reste des placements (count > 1), la même interaction est à poursuivre (nextInteraction).
   */
  static placeBonusProbe(game: Game, playerId: string, interaction: Interaction<'ORBITING_PROBE'> | Interaction<'LANDING_PROBE'>, planetId: string, slotIndex?: number): ChoiceResult {
    const found = ProbeSystem.findProbeAtPlanet(game, playerId, planetId);
    if (!found) return refused(game, 'Aucune de vos sondes sur cette planète');
    if (interaction.type === 'LANDING_PROBE') {
      for (const rule of [ProbeSystem.canLandOnSatellite(game, playerId, planetId, interaction.ignoreSatelliteLimit), ProbeSystem.canLandOnSlot(game, planetId, slotIndex, ProbeSystem.allowsOccupiedLanding(interaction))]) {
        if (!rule.canLand) return refused(game, rule.reason);
      }
    }
    const sequenceId = interaction.sequenceId || `seq-${uniqueId()}`;
    const res = interaction.type === 'ORBITING_PROBE'
      ? ProbeSystem.orbitProbe(game, playerId, found.probe.id, planetId, sequenceId, true, interaction.source)
      : ProbeSystem.landProbe(game, playerId, found.probe.id, planetId, true, slotIndex, interaction.source, sequenceId);
    return {
      updatedGame: res.updatedGame,
      historyEntries: res.historyEntries,
      newPendingInteractions: res.newPendingInteractions,
      nextInteraction: interaction.count > 1 ? { ...interaction, count: interaction.count - 1, sequenceId } : undefined,
    };
  }

  /**
   * Signaux « secteur d'une sonde » d'une même action : après un scan, les scans suivants de la séquence reçoivent
   * sa contrainte (ScanSystem.scanFollowUp : sonde déjà utilisée pour la carte 30, même secteur pour les autres).
   */
  static applyScanFollowUp(queue: InteractionState[], scan: Interaction<'SELECTING_SCAN_SECTOR'>, followUp: ScanFollowUp): InteractionState[] {
    return queue.map(i => i.type === 'SELECTING_SCAN_SECTOR' && i.sequenceId === scan.sequenceId ? { ...i, ...followUp } : i);
  }

  /**
   * Carte gagnée ou achetée (ACQUIRING_CARD) : `cardId` de la rangée, ou la pioche (absent).
   * S'il reste des cartes à prendre, la même interaction suit (nextInteraction).
   */
  static acquireCard(game: Game, playerId: string, interaction: Interaction<'ACQUIRING_CARD'>, cardId?: string): ChoiceResult {
    const res = CardSystem.acquireCard(game, playerId, cardId, { isFree: interaction.isFree, triggerFreeAction: interaction.triggerFreeAction, gainRevenueCorner: interaction.gainRevenueCorner }, interaction.sequenceId);
    if (res.error) return refused(game, res.error);
    return {
      updatedGame: res.updatedGame,
      historyEntries: res.historyEntries,
      newPendingInteractions: res.newPendingInteractions,
      nextInteraction: interaction.count > 1 ? { ...interaction, count: interaction.count - 1 } : undefined,
    };
  }

  /** Carte de la rangée choisie pour un signal (SELECTING_SCAN_CARD) : elle est défaussée, puis le secteur de sa couleur est à choisir. */
  static selectScanCard(game: Game, interaction: Interaction<'SELECTING_SCAN_CARD'>, cardId: string): ChoiceResult {
    const { updatedGame, discardedCard } = CardSystem.discardFromRow(game, cardId);
    if (!discardedCard) return refused(game, 'Carte absente de la rangée');
    return {
      updatedGame,
      historyEntries: [],
      newPendingInteractions: [{
        type: 'SELECTING_SCAN_SECTOR',
        color: discardedCard.scanSector,
        sequenceId: interaction.sequenceId,
        cardId: discardedCard.id,
        cardProcessed: true,
        message: `utilise "${discardedCard.name}" de la rangée`,
      }],
    };
  }

  /**
   * Jeton Signal défaussé pendant l'action Scanner (USING_SIGNAL_TOKEN, extension) : une carte de plus de la rangée est
   * défaussée et un signal est à marquer dans le secteur de sa couleur, comme la carte du scan. Au plus 2 jetons par action
   * (la rangée n'est réapprovisionnée qu'à la fin) : le jeton suivant est proposé après ce signal.
   */
  static spendSignalToken(game: Game, playerId: string, interaction: Interaction<'USING_SIGNAL_TOKEN'>, cardId: string): ChoiceResult {
    const tokens = requirePlayer(game, playerId).signalTokens;
    if (tokens < 1) return refused(game, "Vous n'avez pas de jeton Signal");
    if (interaction.used >= MAX_SIGNAL_TOKENS_PER_SCAN) return refused(game, `Au plus ${MAX_SIGNAL_TOKENS_PER_SCAN} jetons Signal par action Scanner`);
    const withoutToken = cloneGame(game);
    requirePlayer(withoutToken, playerId).signalTokens = tokens - 1;
    const scan = this.selectScanCard(withoutToken, { type: 'SELECTING_SCAN_CARD', sequenceId: interaction.sequenceId }, cardId);
    if (scan.error) return refused(game, scan.error);
    const used = interaction.used + 1;
    return {
      ...scan,
      historyEntries: [{ message: 'défausse 1 Jeton Signal', playerId, sequenceId: interaction.sequenceId }],
      nextInteraction: used < MAX_SIGNAL_TOKENS_PER_SCAN && tokens - 1 > 0 && scan.updatedGame.decks.cardRow.length > 0
        ? { type: 'USING_SIGNAL_TOKEN', used, sequenceId: interaction.sequenceId } : undefined,
    };
  }

  /**
   * Arkhos : carte Sécurité de la couleur de l'emplacement excédentaire marqué, désactivée (1 cadenas, prise en main) ou
   * laissée devant le joueur
   */
  static deactivateSecurity(game: Game, playerId: string, interaction: Interaction<'DEACTIVATING_SECURITY'>, accepted: boolean): ChoiceResult {
    if (!accepted) return { updatedGame: game, historyEntries: [], newPendingInteractions: [] };
    const res = SpeciesSystem.deactivateSecurity(game, playerId, interaction.color, interaction.sequenceId || `security-${uniqueId()}`);
    if (!res) return refused(game, `Plus de carte Sécurité ${interaction.color} devant vous`);
    return { ...res, newPendingInteractions: [] };
  }

  /** Amibe (ET.74) : marqueur retiré des pistes de l'Amibe (REMOVING_AMOEBA_MARKER) ; organites de la section de sa couleur */
  static removeAmoebaMarker(game: Game, playerId: string, interaction: Interaction<'REMOVING_AMOEBA_MARKER'>, traceId: string): ChoiceResult {
    if (!interaction.traceIds.includes(traceId)) return refused(game, "Choisissez un de vos marqueurs de l'Amibe");
    const updatedGame = cloneGame(game);
    const sequenceId = interaction.sequenceId ?? '';
    const removed = SpeciesSystem.removeAmoebaMarker(updatedGame, playerId, traceId);
    if (!removed) return refused(game, "Choisissez un de vos marqueurs de l'Amibe");
    const res = ResourceSystem.processBonuses(ResourceSystem.mergeBonuses(...removed.bonuses), updatedGame, playerId, 'organelle', sequenceId);
    const gains = res.logs.length ? ` et ${res.logs.join(', ')}` : '';
    return {
      updatedGame: res.updatedGame,
      historyEntries: [{ message: `${removed.log}${gains}`, playerId, sequenceId }, ...res.historyEntries],
      newPendingInteractions: res.newPendingInteractions,
    };
  }

  /**
   * Amibe : organite choisi pour un symbole Amibe de carte (CHOOSING_ORGANELLE) : son bonus, puis il mute. Refusé s'il
   * n'est plus dans la section du symbole.
   */
  static chooseOrganelle(game: Game, playerId: string, interaction: Interaction<'CHOOSING_ORGANELLE'>, organelleId: string): ChoiceResult {
    const state = amoebaState(game);
    if (!interaction.organelleIds.includes(organelleId) || !state || !sectionOrganelles(state, interaction.color).some(o => o.organelle.id === organelleId)) {
      return refused(game, 'Choisissez un organite de la section');
    }
    const updatedGame = cloneGame(game);
    const sequenceId = interaction.sequenceId ?? '';
    const taken = SpeciesSystem.takeSectionOrganelles(updatedGame, interaction.color, [organelleId]);
    const res = ResourceSystem.processBonuses(ResourceSystem.mergeBonuses(...taken.bonuses), updatedGame, playerId, 'organelle', sequenceId);
    const gains = res.logs.length ? ` et ${res.logs.join(', ')}` : '';
    return {
      updatedGame: res.updatedGame,
      historyEntries: [{ message: `choisit un organite de la section ${amoebaSectionName(interaction.color)}${gains}`, playerId, sequenceId }, { message: taken.log, playerId, sequenceId }, ...res.historyEntries],
      newPendingInteractions: res.newPendingInteractions,
    };
  }

  /** Groupe de symboles Glyphe choisi sur une carte Glyphides (CHOOSING_GLYPH_GROUP) : ressources des symboles déchiffrés */
  static chooseGlyphGroup(game: Game, playerId: string, interaction: Interaction<'CHOOSING_GLYPH_GROUP'>, index: number): ChoiceResult {
    const group = interaction.groups[index];
    if (!group) return refused(game, 'Choix indisponible');
    const res = ResourceSystem.processBonuses({ glyph: group }, cloneGame(game), playerId, 'glyph', interaction.sequenceId ?? '');
    const symbols = group.map(g => `${g.amount} ${g.symbol}`).join(' et ');
    return {
      updatedGame: res.updatedGame,
      historyEntries: [{ message: `choisit ${symbols} ("${interaction.cardName}")${res.logs.length ? ` : ${res.logs.join(', ')}` : ''}`, playerId, sequenceId: interaction.sequenceId }, ...res.historyEntries],
      newPendingInteractions: res.newPendingInteractions,
    };
  }

  /** Cartes de la main réservées (RESERVING_CARD) ; s'il en reste à réserver, la même interaction suit. */
  static reserveCards(game: Game, playerId: string, interaction: Interaction<'RESERVING_CARD'>, cardIds: string[]): ChoiceResult {
    if (cardIds.length === 0 || cardIds.length > interaction.count) return refused(game, `Sélectionnez jusqu'à ${interaction.count} carte${interaction.count > 1 ? 's' : ''}`);
    const res = CardSystem.reserveCards(game, playerId, cardIds, interaction.sequenceId);
    const remaining = interaction.count - cardIds.length;
    return {
      updatedGame: res.updatedGame,
      historyEntries: res.historyEntries,
      newPendingInteractions: [],
      nextInteraction: remaining > 0 ? { type: 'RESERVING_CARD', count: remaining, selectedCards: [], sequenceId: interaction.sequenceId } : undefined,
    };
  }

  /**
   * ET.15 (DISCARDING_DRAWN_CARD) : une des cartes piochées défaussée pour son action gratuite, puis une autre pour
   * la ressource de son revenu (nextInteraction, s'il en reste en main).
   */
  static discardDrawnCard(game: Game, playerId: string, interaction: Interaction<'DISCARDING_DRAWN_CARD'>, cardId: string): ChoiceResult {
    const hand = game.players.find(p => p.id === playerId)?.cards || [];
    if (!interaction.cardIds.includes(cardId) || !hand.some(c => c.id === cardId)) return refused(game, 'Choisissez une des cartes piochées');
    const sequenceId = interaction.sequenceId || `discard-drawn-${uniqueId()}`;
    const res = interaction.step === 'FREE_ACTION'
      ? CardSystem.discardCardForFreeAction(game, playerId, cardId)
      : CardSystem.discardCardForRevenue(game, playerId, cardId, sequenceId);
    if (res.updatedGame === game) return refused(game, 'Cette carte ne peut pas être défaussée');
    const rest = interaction.cardIds.filter(id => id !== cardId && hand.some(c => c.id === id));
    return {
      updatedGame: res.updatedGame,
      historyEntries: res.historyEntries.map(e => ({ ...e, sequenceId })),
      newPendingInteractions: res.newPendingInteractions,
      nextInteraction: interaction.step === 'FREE_ACTION' && rest.length > 0 ? { ...interaction, cardIds: rest, step: 'REVENUE', sequenceId } : undefined,
    };
  }

  /** Cartes de la main défaussées pour marquer un signal dans le secteur de leur couleur (DISCARDING_FOR_SIGNAL). */
  static discardForSignals(game: Game, playerId: string, interaction: Interaction<'DISCARDING_FOR_SIGNAL'>, cardIds: string[]): ChoiceResult {
    if (cardIds.length > interaction.count) return refused(game, `Défaussez au plus ${interaction.count} carte${interaction.count > 1 ? 's' : ''}`);
    const res = CardSystem.discardForSignals(game, playerId, cardIds, interaction.sequenceId);
    return { updatedGame: game, historyEntries: res.historyEntries, newPendingInteractions: res.newPendingInteractions };
  }

  /** Média ou déplacement (carte 19, case à microphone) ; les déplacements restants suivent (nextInteraction). */
  static chooseMediaOrMove(game: Game, playerId: string, interaction: Interaction<'CHOOSING_MEDIA_OR_MOVE'>, choice: 'MEDIA' | 'MOVE'): ChoiceResult {
    const res = ProbeSystem.chooseMediaOrMove(game, playerId, choice, interaction.remainingMoves || 0, interaction.sequenceId);
    return { updatedGame: res.updatedGame, historyEntries: res.historyEntries, newPendingInteractions: [], nextInteraction: res.nextInteraction };
  }

  /**
   * Un pas de sonde (ou de capsule) vers une case voisine : déplacements gratuits en cours (`moving`) d'abord, puis énergie.
   * Les déplacements gratuits restants suivent (nextInteraction), sauf si le choix Média / déplacement de la carte 19
   * interrompt le déplacement (il les reprend lui-même).
   */
  static moveProbe(game: Game, playerId: string, moving: Interaction<'MOVING_PROBE'> | undefined, probeId: string, disk: DiskName, sector: SectorNumber, sequenceId: string): ChoiceResult {
    // Orbital Dynamics (extension) : chaque sonde n'avance que d'une case
    if (moving?.distinctProbes?.includes(probeId)) return refused(game, 'Cette sonde a déjà avancé d\'une case');
    const free = moving?.count ?? 0;
    const used = ProbeSystem.freeMovementsUsed(game, playerId, probeId, free);
    const action = new MoveProbeAction(playerId, probeId, { disk, sector }, free, sequenceId);
    const result = new GameEngine(game).executeAction(action);
    if (!result.success || !result.updatedState) return refused(game, result.error || 'Déplacement impossible');
    const interrupted = action.newPendingInteractions.some(i => i.type === 'CHOOSING_MEDIA_OR_MOVE');
    const remaining = moving && !interrupted ? free - used : 0;
    const distinctProbes = moving?.distinctProbes ? [...moving.distinctProbes, probeId] : undefined;
    // Orbital Dynamics : plus aucune autre sonde à avancer, le déplacement restant est perdu (pas de choix à attendre)
    const mover = requirePlayer(result.updatedState, playerId);
    const noOtherProbe = !!distinctProbes && !mover.probes.some(p => !distinctProbes.includes(p.id) && ProbeSystem.hasMovablePiece({ probes: [p] }));
    const historyEntries = [...action.historyEntries];
    if (remaining > 0 && noOtherProbe) {
      historyEntries.push({ message: `n'a pas d'autre sonde à déplacer : ${remaining > 1 ? `${remaining} déplacements restent inutilisés` : 'le déplacement restant est inutilisé'}`, playerId, sequenceId });
    }
    return {
      updatedGame: result.updatedState,
      historyEntries,
      newPendingInteractions: action.newPendingInteractions,
      nextInteraction: moving && remaining > 0 && !noOtherProbe
        ? { ...moving, count: remaining, ...(distinctProbes ? { distinctProbes } : {}) }
        : undefined,
    };
  }

  /** Planètes où le joueur peut prélever ou consulter un spécimen Mascamite pour cette interaction */
  static specimenPlanets(game: Game, playerId: string, interaction: Interaction<'COLLECTING_SPECIMEN'> | Interaction<'CONSULTING_SPECIMEN'>): string[] {
    return interaction.type === 'COLLECTING_SPECIMEN' ? [interaction.planetId] : SpeciesSystem.consultablePlanets(game, playerId, interaction);
  }

  /**
   * Spécimen Mascamite prélevé (capsule) ou consulté sur une planète autorisée.
   * Plus de jeton sur la planète : rien ne se passe, l'interaction se termine.
   */
  static takeSpecimen(game: Game, playerId: string, interaction: Interaction<'COLLECTING_SPECIMEN'> | Interaction<'CONSULTING_SPECIMEN'>, planetId: string, tokenIndex: number): ChoiceResult {
    if (!this.specimenPlanets(game, playerId, interaction).includes(planetId)) return refused(game, 'Planète non autorisée pour ce spécimen');
    const sequenceId = interaction.sequenceId || `mascamite-${uniqueId()}`;
    const mode = interaction.type === 'CONSULTING_SPECIMEN' ? 'consult' : 'collect';
    const res = SpeciesSystem.takeMascamiteSpecimen(game, playerId, planetId, tokenIndex, mode, sequenceId);
    if (!res) return { updatedGame: game, historyEntries: [], newPendingInteractions: [] };
    return res;
  }

  /**
   * Retrait d'un orbiteur (carte 15) ou d'un atterrisseur (carte 84) du joueur : celui de l'emplacement choisi, sinon le premier
   * sur le corps. Un atterrisseur peut être sur une planète, une lune ou la planète d'Oumuamua ; son emplacement est la case de l'interface.
   */
  static removeProbe(game: Game, playerId: string, interaction: Interaction<'REMOVING_ORBITER'> | Interaction<'REMOVING_LANDER'>, planetId: string, slotIndex?: number): ChoiceResult {
    if (interaction.type === 'REMOVING_LANDER') {
      const index = ProbeSystem.ownLanderIndex(game, playerId, planetId, slotIndex);
      if (index === -1) return refused(game, 'Aucun de vos atterrisseurs à retirer ici');
      return ProbeSystem.removeLander(game, playerId, planetId, index, interaction.sequenceId);
    }
    const orbiters = game.board.planets.find(p => p.id === planetId)?.orbiters;
    const index = slotIndex ?? orbiters?.findIndex(p => p.ownerId === playerId) ?? -1;
    if (!orbiters || index === -1 || orbiters[index]?.ownerId !== playerId) return refused(game, 'Aucune de vos sondes à retirer ici');
    return ProbeSystem.removeOrbiter(game, playerId, planetId, index, interaction.sequenceId);
  }

  /** Carte de fin de manche prise après avoir passé (CHOOSING_ROUND_CARD), son nom restant privé ; puis le tour passe. */
  static chooseRoundCard(game: Game, playerId: string, interaction: Interaction<'CHOOSING_ROUND_CARD'>, cardId: string): ChoiceResult {
    const updatedGame = cloneGame(game);
    const deck = updatedGame.decks.roundDecks[interaction.round] || [];
    const index = deck.findIndex(c => c.id === cardId);
    if (index === -1) return refused(game, 'Carte absente de la pile de fin de manche');
    const [card] = deck.splice(index, 1);
    requirePlayer(updatedGame, playerId).cards.push(card);
    const message = `prend ${privateText(playerId, `"${card.name}"`, 'une carte')} de la pile de fin de manche`;
    const finished = PassAction.finishPass(updatedGame);
    return { updatedGame: finished.updatedGame, historyEntries: [{ message, playerId, sequenceId: interaction.sequenceId || '' }, ...finished.historyEntries], newPendingInteractions: finished.pendingInteractions, notification: finished.notification };
  }

  /**
   * Carte Exertien jouée à un palier (cardId absent : le joueur renonce, à toutes les cartes restantes de ce choix).
   * À la découverte, une carte par marqueur de découverte : tant qu'il en reste à jouer, le choix revient (nextInteraction).
   */
  static playExertienCard(game: Game, playerId: string, interaction: Interaction<'CHOOSING_EXERTIEN_CARD'>, cardId?: string): ChoiceResult {
    const res = SpeciesSystem.playExertienCard(game, playerId, interaction.milestone, cardId);
    if (res.error) return refused(game, res.error);
    const remaining = (interaction.count ?? 1) - 1;
    const hasCard = requirePlayer(res.updatedGame, playerId).cards.some(c => CardSystem.isExertienCard(c));
    return {
      updatedGame: res.updatedGame,
      historyEntries: res.historyEntries,
      newPendingInteractions: [],
      nextInteraction: cardId && remaining > 0 && hasCard ? { ...interaction, count: remaining } : undefined,
    };
  }

  /**
   * Mission déclenchée hors du tour du joueur : le cercle choisi parmi `options` est recouvert (validation
   * automatique, CLAIMING_MISSION_REQUIREMENT) ; sans choix, le joueur y renonce et les cercles proposés ne sont plus réalisables.
   */
  static chooseMissionRequirement(game: Game, playerId: string, interaction: Interaction<'CHOOSING_MISSION_REQUIREMENT'>, missionId?: string, requirementId?: string): ChoiceResult {
    if (missionId === undefined) {
      const updatedGame = cloneGame(game);
      const player = updatedGame.players.find(p => p.id === playerId)!;
      player.missions.forEach(mission => {
        mission.fulfillableRequirementIds = mission.fulfillableRequirementIds
          .filter(id => !interaction.options.some(o => o.missionId === mission.id && o.requirementId === id));
      });
      return { updatedGame, historyEntries: [{ message: 'ne recouvre pas de cercle de mission', playerId, sequenceId: interaction.sequenceId || '' }], newPendingInteractions: [] };
    }
    if (!interaction.options.some(o => o.missionId === missionId && o.requirementId === requirementId)) {
      return refused(game, "Ce cercle de mission n'a pas été déclenché");
    }
    const sequenceId = interaction.sequenceId || `mission-claim-${uniqueId()}`;
    return { updatedGame: game, historyEntries: [], newPendingInteractions: [{ type: 'CLAIMING_MISSION_REQUIREMENT', missionId, requirementId: requirementId!, playerId, sequenceId }] };
  }

  /**
   * Défausser 1 Token pour le gain de la carte (ET.24, ET.28), ou y renoncer. Avec `repeat` (ET.25), la même question revient
   * tant qu'il reste des tokens (après les gains), et `then` (l'atterrissage) est gagné quand le joueur arrête ou n'a plus de token.
   */
  static discardToken(game: Game, playerId: string, interaction: Interaction<'DISCARDING_TOKEN'>, accepted: boolean): ChoiceResult {
    if (accepted && !requirePlayer(game, playerId).tokens) return refused(game, 'Aucun token à défausser');
    const sequenceId = interaction.sequenceId || `token-${uniqueId()}`;
    let updatedGame = cloneGame(game);
    const historyEntries: HistoryEntry[] = [];
    const newPendingInteractions: InteractionState[] = [];
    const gain = (bonus: Bonus, message: string) => {
      const res = ResourceSystem.processBonuses(bonus, updatedGame, playerId, interaction.cardId, sequenceId);
      updatedGame = res.updatedGame;
      historyEntries.push({ message, playerId, sequenceId }, ...res.logs.map(log => ({ message: log, playerId, sequenceId })), ...res.historyEntries);
      newPendingInteractions.push(...res.newPendingInteractions);
    };

    if (accepted) {
      requirePlayer(updatedGame, playerId).tokens! -= 1;
      gain(interaction.reward, `défausse 1 Token pour gagner ${interaction.rewardText} ("${interaction.cardName}")`);
      if (interaction.repeat && requirePlayer(updatedGame, playerId).tokens) {
        return { updatedGame, historyEntries, newPendingInteractions, nextInteraction: interaction };
      }
    }
    if (interaction.then) gain(interaction.then, `gagne ${ResourceSystem.formatBonus(interaction.then).join(', ')} ("${interaction.cardName}")`);
    return { updatedGame, historyEntries, newPendingInteractions };
  }

  /** Technologie Observation II acceptée (ou refusée : rien ne change). */
  static observation2(game: Game, playerId: string, interaction: Interaction<'CHOOSING_OBS2_ACTION'>, accepted: boolean): ChoiceResult {
    if (!accepted) return { updatedGame: game, historyEntries: [], newPendingInteractions: [] };
    const res = ScanSystem.applyObservation2(game, playerId, interaction.sequenceId || `obs2-${uniqueId()}`);
    if (res.error) return refused(game, res.error);
    return res;
  }

  /**
   * Technologie Observation III acceptée : défausser 1 carte de la main pour marquer un signal dans le secteur
   * de sa couleur (DISCARDING_FOR_SIGNAL, puis discardForSignals) ; refusée : rien ne change.
   */
  static observation3(game: Game, interaction: Interaction<'CHOOSING_OBS3_ACTION'>, accepted: boolean): ChoiceResult {
    if (!accepted) return { updatedGame: game, historyEntries: [], newPendingInteractions: [] };
    const sequenceId = interaction.sequenceId || `obs3-${uniqueId()}`;
    return { updatedGame: game, historyEntries: [], newPendingInteractions: [{ type: 'DISCARDING_FOR_SIGNAL', count: 1, selectedCards: [], sequenceId }] };
  }

  /** Technologie Observation IV : lancer une sonde ou gagner un déplacement. */
  static observation4(game: Game, playerId: string, interaction: Interaction<'CHOOSING_OBS4_ACTION'>, choice: 'PROBE' | 'MOVE'): ChoiceResult {
    const res = ScanSystem.applyObservation4(game, playerId, choice, interaction.sequenceId || `obs4-${uniqueId()}`);
    if (res.error) return refused(game, res.error);
    return res;
  }

  // --- Cartes du paquet principal de l'extension ---

  /** Gain d'une carte de l'extension : `message`, puis les gains et leurs conséquences (processBonuses) */
  private static gainWithMessage(game: Game, playerId: string, bonus: Bonus, message: string, sourceId: string, sequenceId: string): ChoiceResult {
    const res = ResourceSystem.processBonuses(bonus, game, playerId, sourceId, sequenceId);
    const gains = res.passiveGains.length > 0 ? ` et gagne ${res.passiveGains.join(', ')}` : '';
    const otherLogs = res.logs.filter(log => !log.startsWith('gagne '));
    return {
      updatedGame: res.updatedGame,
      historyEntries: [
        { message: `${message}${gains}`, playerId, sequenceId },
        ...otherLogs.map(log => ({ message: log, playerId, sequenceId })),
        ...res.historyEntries,
      ],
      newPendingInteractions: res.newPendingInteractions,
    };
  }

  /** EXT.2 (CHOOSING_FREE_ACTION_SYMBOL) : les cartes de la main au symbole choisi sont révélées, 1 gain par carte */
  static revealSymbolCards(game: Game, playerId: string, interaction: Interaction<'CHOOSING_FREE_ACTION_SYMBOL'>, index: number): ChoiceResult {
    const symbol = EXPANSION_FREE_ACTION_SYMBOLS[index];
    if (!symbol) return refused(game, 'Choisissez Média, Donnée ou Déplacement');
    const sequenceId = interaction.sequenceId || `reveal-${uniqueId()}`;
    const updatedGame = cloneGame(game);
    const player = requirePlayer(updatedGame, playerId);
    const revealed = new Set(cardsWithSymbol(player, symbol).map(c => c.id));
    player.cards = player.cards.map(c => (revealed.has(c.id) ? { ...c, isRevealed: true } : c));
    const names = player.cards.filter(c => revealed.has(c.id)).map(c => `"${c.name}"`).join(', ');
    const message = revealed.size > 0 ? `révèle ${revealed.size} carte${revealed.size > 1 ? 's' : ''} ${symbol} (${names})` : `ne révèle aucune carte ${symbol}`;
    return this.gainWithMessage(updatedGame, playerId, freeActionTimes(symbol, revealed.size)!, message, 'reveal', sequenceId);
  }

  /** EXT.17 (SPENDING_CREDITS) : `credits` crédits dépensés (0 accepté), PV et Médias par crédit */
  static spendCredits(game: Game, playerId: string, interaction: Interaction<'SPENDING_CREDITS'>, credits: number): ChoiceResult {
    const player = requirePlayer(game, playerId);
    if (!Number.isInteger(credits) || credits < 0 || credits > player.credits) return refused(game, `Dépensez entre 0 et ${player.credits} crédits`);
    const sequenceId = interaction.sequenceId || `spend-${uniqueId()}`;
    if (credits === 0) return { updatedGame: game, historyEntries: [{ message: 'ne dépense aucun crédit', playerId, sequenceId }], newPendingInteractions: [] };
    const updatedGame = cloneGame(game);
    requirePlayer(updatedGame, playerId).credits -= credits;
    const message = `dépense ${ResourceSystem.formatResource(credits, 'CREDIT')}`;
    return this.gainWithMessage(updatedGame, playerId, { pv: credits * interaction.pv, media: credits * interaction.media }, message, 'spend', sequenceId);
  }

  /** EXT.19 (ORBITER_TO_PROBE) : orbiteur du joueur retiré de la planète, sonde posée sur sa case */
  static orbiterToProbe(game: Game, playerId: string, interaction: Interaction<'ORBITER_TO_PROBE'>, planetId: string): ChoiceResult {
    if (!ownOrbiterPlanets(game, playerId).includes(planetId)) return refused(game, "Vous n'avez pas d'orbiteur sur cette planète");
    return ProbeSystem.orbiterToProbe(game, playerId, planetId, interaction.sequenceId || `new-mission-${uniqueId()}`);
  }

  /** EXT.20 (DISCARDING_FOR_TRIPLE_ACTION) : carte non extraterrestre défaussée, son action gratuite gagnée `times` fois */
  static discardForTripleAction(game: Game, playerId: string, interaction: Interaction<'DISCARDING_FOR_TRIPLE_ACTION'>, cardId: string): ChoiceResult {
    const card = tripleActionCards(requirePlayer(game, playerId)).find(c => c.id === cardId);
    if (!card) return refused(game, 'Choisissez une carte non extraterrestre de votre main, avec une action gratuite');
    const sequenceId = interaction.sequenceId || `triple-${uniqueId()}`;
    const updatedGame = cloneGame(game);
    const player = requirePlayer(updatedGame, playerId);
    player.cards = player.cards.filter(c => c.id !== cardId);
    updatedGame.decks.discardPile.push(card);
    return this.gainWithMessage(updatedGame, playerId, freeActionTimes(card.freeAction, interaction.times)!, `défausse "${card.name}" (action gratuite ×${interaction.times})`, cardId, sequenceId);
  }

  /** EXT.28 (DISCARDING_FOR_REVENUES) : cartes de la main défaussées (aucune acceptée), le revenu de chacune une fois */
  static discardForRevenues(game: Game, playerId: string, interaction: Interaction<'DISCARDING_FOR_REVENUES'>, cardIds: string[]): ChoiceResult {
    const hand = CardSystem.getHandCards(requirePlayer(game, playerId));
    const cards = cardIds.map(id => hand.find(c => c.id === id));
    if (cards.some(c => !c) || new Set(cardIds).size !== cardIds.length) return refused(game, 'Choisissez des cartes de votre main');
    const sequenceId = interaction.sequenceId || `restructure-${uniqueId()}`;
    if (cards.length === 0) return { updatedGame: game, historyEntries: [{ message: 'ne défausse aucune carte', playerId, sequenceId }], newPendingInteractions: [] };
    const updatedGame = cloneGame(game);
    const player = requirePlayer(updatedGame, playerId);
    const discarded = new Set(cardIds);
    player.cards = player.cards.filter(c => !discarded.has(c.id));
    updatedGame.decks.discardPile.push(...(cards as Card[]));
    const bonus: Bonus = {};
    (cards as Card[]).forEach(card => ResourceSystem.accumulateBonus(revenueGain(card), bonus));
    const names = (cards as Card[]).map(c => `"${c.name}"`).join(', ');
    return this.gainWithMessage(updatedGame, playerId, bonus, `défausse ${names} pour leur revenu`, 'restructure', sequenceId);
  }

  /** EXT.29 (TAKING_BACK_MISSION) : mission sans cercle recouvert reprise en main (ses cercles libérés), puis la récompense */
  static takeBackMission(game: Game, playerId: string, interaction: Interaction<'TAKING_BACK_MISSION'>, missionId: string): ChoiceResult {
    const mission = unaccomplishedMissions(requirePlayer(game, playerId)).find(m => m.id === missionId);
    if (!mission) return refused(game, 'Choisissez une de vos missions non accomplies');
    const sequenceId = interaction.sequenceId || `take-back-${uniqueId()}`;
    const updatedGame = cloneGame(game);
    const player = requirePlayer(updatedGame, playerId);
    const requirementIds = new Set(mission.requirements.map(r => r.id));
    player.missions = player.missions.filter(m => m.id !== missionId);
    player.permanentBuffs = player.permanentBuffs.filter(b => !(b.source === mission.name && b.id && requirementIds.has(b.id)));
    player.cards.push(mission.originalCard!);
    return this.gainWithMessage(updatedGame, playerId, interaction.reward, `reprend la mission "${mission.name}" en main`, mission.cardId, sequenceId);
  }
}
