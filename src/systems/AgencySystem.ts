/**
 * Extension « Agences spatiales » : mise en place (offres, choix secrets, cartes Démarrage rapide, départ des agences,
 * marqueurs neutres à 2 joueurs). Les capacités et actions gratuites des agences s'ajoutent ici.
 */
import { Agency, Game, HistoryEntry, InteractionState, LifeTraceLocation, LifeTraceType, Player, QuickStartCard, QuickStartTop, RevenueType, RuleCheck } from '../core/types';
import { cloneGame } from '../core/cloneGame';
import { EXPANSION_SETUP, NEUTRAL_ID, isExpansion } from '../core/expansion';
import { requirePlayer } from '../core/players';
import { uniqueId } from '../core/ids';
import { ResourceSystem } from './ResourceSystem';
import { ScanSystem } from './ScanSystem';
import { ProbeSystem } from './ProbeSystem';
import { SpeciesSystem } from './SpeciesSystem';

/** Plateau Alien de droite : celui des traces des cartes Démarrage rapide */
const RIGHT_ALIEN_BOARD = 1;

export interface SetupResult {
  updatedGame: Game;
  historyEntries: HistoryEntry[];
  newPendingInteractions: InteractionState[];
}

export class AgencySystem {
  /** Agence d'après son identifiant */
  static agency(game: Game, agencyId: string): Agency | undefined {
    return game.expansion?.agencies.find(a => a.id === agencyId);
  }

  /** Agence d'un joueur (undefined avant la mise en place ou sans l'extension) */
  static agencyOf(game: Game, player: Player): Agency | undefined {
    return player.agency ? this.agency(game, player.agency.id) : undefined;
  }

  /** Carte Démarrage rapide d'après son identifiant */
  static quickStart(game: Game, id: string): QuickStartCard | undefined {
    return game.expansion?.quickStartCatalog.find(card => card.id === id);
  }

  /**
   * Distribution de la mise en place (initializeGame, après les tirages du jeu de base) : à 2 joueurs, 4 cartes
   * Démarrage rapide révélées posent leurs marqueurs neutres ; puis chaque joueur reçoit 2 agences et 3 cartes
   * Démarrage rapide. Modifie la partie reçue (copie de initializeGame).
   */
  static dealSetup(game: Game): string[] {
    const material = game.expansion!;
    const logs: string[] = [];
    let quickStarts = ResourceSystem.shuffle(material.quickStarts);
    const agencies = ResourceSystem.shuffle(material.agencies);

    if (game.players.length === 2) {
      const neutral = quickStarts.slice(0, EXPANSION_SETUP.NEUTRAL_QUICK_STARTS);
      quickStarts = quickStarts.slice(EXPANSION_SETUP.NEUTRAL_QUICK_STARTS);
      let current = game;
      for (const card of neutral) {
        const res = this.placeTop(current, NEUTRAL_ID, card.top, '');
        current = res.updatedGame;
        logs.push(`Démarrage rapide neutre « ${card.name} » : ${res.messages.join(', ') || 'rien à poser'}`);
      }
      Object.assign(game, { board: current.board, species: current.species });
    }

    game.players.forEach((player, index) => {
      player.setupOffer = {
        agencyIds: agencies.slice(index * EXPANSION_SETUP.AGENCIES_OFFERED, (index + 1) * EXPANSION_SETUP.AGENCIES_OFFERED).map(a => a.id),
        quickStartIds: quickStarts.slice(index * EXPANSION_SETUP.QUICK_STARTS_OFFERED, (index + 1) * EXPANSION_SETUP.QUICK_STARTS_OFFERED).map(c => c.id),
      };
    });
    material.quickStarts = quickStarts.slice(game.players.length * EXPANSION_SETUP.QUICK_STARTS_OFFERED);
    return logs;
  }

  /** Le joueur peut faire ce choix de mise en place (agence et 2 cartes Démarrage rapide parmi celles proposées) */
  static canChooseSetup(game: Game, playerId: string, agencyId: string, quickStartIds: string[]): RuleCheck<'canChoose'> {
    const offer = requirePlayer(game, playerId).setupOffer;
    if (!offer) return { canChoose: false, reason: "Pas de mise en place de l'extension pour ce joueur" };
    if (offer.chosen) return { canChoose: false, reason: 'Mise en place déjà choisie' };
    if (!offer.agencyIds.includes(agencyId)) return { canChoose: false, reason: 'Agence non proposée' };
    const unique = new Set(quickStartIds);
    if (unique.size !== EXPANSION_SETUP.QUICK_STARTS_KEPT || quickStartIds.length !== EXPANSION_SETUP.QUICK_STARTS_KEPT) {
      return { canChoose: false, reason: `Choisissez ${EXPANSION_SETUP.QUICK_STARTS_KEPT} cartes Démarrage rapide` };
    }
    if (quickStartIds.some(id => !offer.quickStartIds.includes(id))) return { canChoose: false, reason: 'Carte Démarrage rapide non proposée' };
    return { canChoose: true };
  }

  /** Choix de mise en place d'un joueur, gardé secret jusqu'à ce que tous aient choisi */
  static chooseSetup(game: Game, playerId: string, agencyId: string, quickStartIds: string[]): { updatedGame: Game; error?: string } {
    const check = this.canChooseSetup(game, playerId, agencyId, quickStartIds);
    if (!check.canChoose) return { updatedGame: game, error: check.reason };
    const updatedGame = cloneGame(game);
    const player = requirePlayer(updatedGame, playerId);
    player.setupOffer = { ...player.setupOffer!, chosen: { agencyId, quickStartIds: [...quickStartIds] } };
    return { updatedGame };
  }

  /** Joueurs qui n'ont pas encore fait leur choix de mise en place */
  static playersToChoose(game: Game): Player[] {
    return game.players.filter(p => p.setupOffer && !p.setupOffer.chosen);
  }

  /** La mise en place de l'extension est résolue (agences attribuées) */
  static isSetupResolved(game: Game): boolean {
    return !isExpansion(game) || game.players.every(p => p.agency);
  }

  /**
   * Résolution de la mise en place, dans l'ordre du tour : cartes Démarrage rapide (moitié haute, moitié basse, revenu
   * glissé), puis ressources de départ de l'agence (sa capacité est déjà active). Les réservations suivent (session).
   */
  static resolveSetup(game: Game, onlyPlayerId?: string): SetupResult {
    let updatedGame = cloneGame(game);
    const historyEntries: HistoryEntry[] = [];
    const newPendingInteractions: InteractionState[] = [];
    const count = updatedGame.players.length;
    for (let rank = 0; rank < count; rank++) {
      const playerId = updatedGame.players[(updatedGame.firstPlayerIndex + rank) % count].id;
      // Simulation d'un robot : seulement sa propre mise en place
      if (onlyPlayerId && playerId !== onlyPlayerId) continue;
      const player = requirePlayer(updatedGame, playerId);
      const chosen = player.setupOffer!.chosen!;
      const agency = this.agency(updatedGame, chosen.agencyId)!;
      const sequenceId = `setup-${uniqueId()}`;
      player.agency = { id: agency.id, actionUsed: false };
      historyEntries.push({ message: `choisit l'agence <strong>${agency.name}</strong>`, playerId, sequenceId });

      for (const quickStartId of chosen.quickStartIds) {
        const card = this.quickStart(updatedGame, quickStartId)!;
        const top = this.placeTop(updatedGame, playerId, card.top, sequenceId);
        updatedGame = top.updatedGame;
        newPendingInteractions.push(...top.newPendingInteractions);
        const res = ResourceSystem.processBonuses(card.bottom, updatedGame, playerId, 'quickstart', sequenceId);
        updatedGame = res.updatedGame;
        newPendingInteractions.push(...res.newPendingInteractions);
        const tucked = card.revenueTuck ? this.tuckRevenue(requirePlayer(updatedGame, playerId), card.revenueTuck) : undefined;
        const gains = [...top.messages, ...res.logs, ...(tucked ? [tucked] : [])];
        historyEntries.push({ message: `résout la carte Démarrage rapide « ${card.name} »${gains.length ? ` : ${gains.join(', ')}` : ''}`, playerId, sequenceId });
        historyEntries.push(...top.historyEntries, ...res.historyEntries);
      }

      // Agence : remplace la carte Revenus de départ (ressources de départ, revenus des manches suivantes)
      const start = ResourceSystem.processBonuses(agency.start, updatedGame, playerId, 'agency', sequenceId);
      updatedGame = start.updatedGame;
      newPendingInteractions.push(...start.newPendingInteractions);
      historyEntries.push({ message: `reçoit les ressources de départ de ${agency.name}${start.logs.length ? ` : ${start.logs.join(', ')}` : ''}`, playerId, sequenceId });
      historyEntries.push(...start.historyEntries);
      const withRevenue = requirePlayer(updatedGame, playerId);
      withRevenue.revenueCredits += agency.revenue.credits ?? 0;
      withRevenue.revenueEnergy += agency.revenue.energy ?? 0;
      withRevenue.revenueCards += agency.revenue.card ?? 0;
      if (agency.revenue.media) withRevenue.revenueMedia = (withRevenue.revenueMedia ?? 0) + agency.revenue.media;
      if (agency.revenue.data) withRevenue.revenueData = (withRevenue.revenueData ?? 0) + agency.revenue.data;
      if (agency.revenue.signalToken) withRevenue.revenueSignalTokens = (withRevenue.revenueSignalTokens ?? 0) + agency.revenue.signalToken;
    }
    return { updatedGame, historyEntries, newPendingInteractions };
  }

  /** Réservations de revenus qu'il reste à faire à la mise en place (celles de l'agence, moins les cartes déjà réservées) */
  static setupReservationsLeft(game: Game, player: Player): number {
    const agency = this.agencyOf(game, player);
    return agency ? Math.max(0, agency.reservations - player.reservedCards.length) : 0;
  }

  /** Revenu glissé sous les revenus par une carte Démarrage rapide ; rend le texte du gain */
  static tuckRevenue(player: Player, revenue: RevenueType): string {
    switch (revenue) {
      case RevenueType.CREDIT: player.revenueCredits += 1; break;
      case RevenueType.ENERGY: player.revenueEnergy += 1; break;
      case RevenueType.CARD: player.revenueCards += 1; break;
      case RevenueType.MEDIA: player.revenueMedia = (player.revenueMedia ?? 0) + 1; break;
      default: player.revenueData = (player.revenueData ?? 0) + 1; break;
    }
    return `revenus +1 ${revenue}`;
  }

  /**
   * Moitié haute d'une carte Démarrage rapide, posée sans récompense : signaux, orbiteur ; trace de vie sur l'emplacement
   * Découverte de sa couleur du plateau Alien de droite (le joueur gagne le bonus de l'emplacement, pas le neutre).
   */
  static placeTop(game: Game, ownerId: string, top: QuickStartTop, sequenceId: string): SetupResult & { messages: string[] } {
    let updatedGame = game;
    const messages: string[] = [];
    const historyEntries: HistoryEntry[] = [];
    const newPendingInteractions: InteractionState[] = [];
    if (top.signals) {
      const res = ScanSystem.placeStartSignals(updatedGame, ownerId, top.signals.sector, top.signals.amount);
      updatedGame = res.updatedGame;
      messages.push(res.message);
    }
    if (top.orbiter) {
      const res = ProbeSystem.placeStartOrbiter(updatedGame, ownerId, top.orbiter);
      updatedGame = res.updatedGame;
      messages.push(res.message);
    }
    if (top.lifeTrace) {
      if (ownerId === NEUTRAL_ID) {
        updatedGame = this.placeNeutralTrace(updatedGame, top.lifeTrace);
        messages.push(`place une trace ${top.lifeTrace} neutre sur le plateau Alien de droite`);
      } else {
        const res = SpeciesSystem.placeLifeTrace(updatedGame, RIGHT_ALIEN_BOARD, top.lifeTrace, ownerId, sequenceId, LifeTraceLocation.TRIANGLE);
        updatedGame = res.updatedGame;
        historyEntries.push(...res.historyEntries);
        newPendingInteractions.push(...res.newPendingInteractions);
      }
    }
    return { updatedGame, historyEntries, newPendingInteractions, messages };
  }

  /** Trace neutre sur l'emplacement Découverte de sa couleur du plateau de droite : son bonus n'est gagné par personne */
  private static placeNeutralTrace(game: Game, color: LifeTraceType): Game {
    const updatedGame = cloneGame(game);
    updatedGame.board.alienBoards[RIGHT_ALIEN_BOARD].lifeTraces.push({
      id: `trace-neutral-${uniqueId()}`,
      type: color,
      playerId: NEUTRAL_ID,
      location: LifeTraceLocation.TRIANGLE,
    });
    return updatedGame;
  }
}
