/**
 * Extension « Agences spatiales » : mise en place (offres, choix secrets, cartes Démarrage rapide, départ des agences,
 * marqueurs neutres à 2 joueurs). Les capacités et actions gratuites des agences s'ajoutent ici.
 */
import { Agency, AgencyActionParams, AgencyState, ObjectiveCategory, Bonus, Card, CardType, FreeActionType, Game, HistoryEntry, InteractionState, LifeTraceLocation, LifeTraceType, Player, QuickStartCard, QuickStartTop, RevenueType, RuleCheck, SectorType, Technology, TechnologyCategory, XenolabTile } from '../core/types';
import { agencyPassive, REVENUE_GAINS, RewardSlot, rewardSlotsOf, XENOLAB_TILES } from '../core/agencyRules';
import { handCards } from '../core/hand';
import { CardSystem } from './CardSystem';
import { cloneGame } from '../core/cloneGame';
import { EXPANSION_SETUP, NEUTRAL_ID, isExpansion } from '../core/expansion';
import { requirePlayer } from '../core/players';
import { uniqueId } from '../core/ids';
import { ResourceSystem } from './ResourceSystem';
import { ScanSystem } from './ScanSystem';
import { ProbeSystem } from './ProbeSystem';

/** Plateau Alien de droite : celui des traces des cartes Démarrage rapide */
const RIGHT_ALIEN_BOARD = 1;

/** Pile d'une technologie (« exploration-1 » pour « exploration-1-2 ») */
const techStack = (id: string) => id.substring(0, id.lastIndexOf('-'));


/** Catégories et ressources des codes du CSV (`ON_RESEARCH:computing:media:1`) */
const CATEGORY_CODES: Record<string, TechnologyCategory> = {
  exploration: TechnologyCategory.EXPLORATION, observation: TechnologyCategory.OBSERVATION, computing: TechnologyCategory.COMPUTING,
};
const RESOURCE_KEYS: Record<string, keyof Bonus> = { media: 'media', credit: 'credits', energy: 'energy', data: 'data', card: 'card' };

/** Tuile Xenolab réactivée par une trace de vie de chaque couleur */
const XENOLAB_BY_TRACE: Partial<Record<LifeTraceType, XenolabTile>> = Object.fromEntries(
  (Object.keys(XENOLAB_TILES) as XenolabTile[]).map(tile => [XENOLAB_TILES[tile].trace, tile]));

/** Points d'avance du jeton Futurespan selon le coût de la carte préparée (1 à 4 crédits) */
export const FUTURESPAN_ADVANCE = [15, 25, 35, 45];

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
        const res = this.placeTop(current, NEUTRAL_ID, card.top);
        current = res.updatedGame;
        logs.push(`Démarrage rapide neutre "${card.id}" : ${res.messages.join(', ') || 'rien à poser'}`);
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
      player.agency = { id: agency.id, actionUsed: false, ...this.initialState(agency) };
      // Mission Relay : un marqueur posé d'office sur le dernier emplacement de la tuile objectif Missions
      if (agency.passive.some(effect => effect.type === 'START_MISSION_OBJECTIVE')) {
        const tile = updatedGame.board.objectiveTiles.find(t => t.category === ObjectiveCategory.MISSION)!;
        tile.lastMarkers = [...(tile.lastMarkers ?? []), playerId];
      }
      historyEntries.push({ message: `choisit l'agence "${agency.name}"`, playerId, sequenceId });

      for (const quickStartId of chosen.quickStartIds) {
        const card = this.quickStart(updatedGame, quickStartId)!;
        const top = this.placeTop(updatedGame, playerId, card.top);
        updatedGame = top.updatedGame;
        newPendingInteractions.push(...top.newPendingInteractions);
        // Revenu glissé sous les revenus : sa ressource est aussi gagnée tout de suite (« et gagnez immédiatement », livret p. 5)
        const bottom = card.revenueTuck ? { ...card.bottom, ...REVENUE_GAINS[card.revenueTuck] } : card.bottom;
        const res = ResourceSystem.processBonuses(bottom, updatedGame, playerId, 'quickstart', sequenceId);
        updatedGame = res.updatedGame;
        newPendingInteractions.push(...res.newPendingInteractions);
        const tucked = card.revenueTuck ? this.tuckRevenue(requirePlayer(updatedGame, playerId), card.revenueTuck) : undefined;
        const gains = [...top.messages, ...res.logs, ...(tucked ? [tucked] : [])];
        historyEntries.push({ message: `utilise la carte Démarrage rapide "${card.id}"${gains.length ? ` : ${gains.join(', ')}` : ''}`, playerId, sequenceId });
        historyEntries.push(...top.historyEntries, ...res.historyEntries);
      }

      // Agence : remplace la carte Revenus de départ (ressources de départ, revenus des manches suivantes)
      const start = ResourceSystem.processBonuses(agency.start, updatedGame, playerId, 'agency', sequenceId);
      updatedGame = start.updatedGame;
      newPendingInteractions.push(...start.newPendingInteractions);
      historyEntries.push({ message: `reçoit ses ressources de départ${start.logs.length ? ` : ${start.logs.join(', ')}` : ''}`, playerId, sequenceId });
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

  /** État de départ propre à une agence : tuiles Xenolab actives, jeton Futurespan en réserve */
  private static initialState(agency: Agency): Partial<AgencyState> {
    const types = agency.passive.map(effect => effect.type);
    return {
      ...(types.includes('XENOLAB_TILES') ? { xenolabActive: ['launch', 'scan', 'research'] as XenolabTile[] } : {}),
      ...(types.includes('FUTURESPAN_TOKEN') ? { futurespan: {} } : {}),
    };
  }

  /** Le joueur peut préparer cette carte de sa main avec le jeton Futurespan (en réserve, une seule carte préparée) */
  static canPrepareCard(game: Game, playerId: string, cardId: string): RuleCheck<'canPrepare'> {
    const player = requirePlayer(game, playerId);
    const futurespan = player.agency?.futurespan;
    if (!futurespan) return { canPrepare: false, reason: "Vous n'avez pas de jeton Futurespan" };
    if (futurespan.card || futurespan.position !== undefined) return { canPrepare: false, reason: 'Une carte est déjà préparée' };
    const card = handCards(player).find(c => c.id === cardId);
    if (!card) return { canPrepare: false, reason: 'Carte absente de votre main' };
    // Le jeton avance selon un coût de 1 à 4 crédits : une carte à 0 crédit ne se prépare pas
    if (card.cost < 1) return { canPrepare: false, reason: 'Une carte qui coûte 0 crédit ne peut pas être préparée' };
    return { canPrepare: true };
  }

  /** Case du jeton Futurespan pour une carte de ce coût : score + 15, 25, 35 ou 45 (1 à 4 crédits) */
  static futurespanPosition(score: number, cost: number): number {
    return score + FUTURESPAN_ADVANCE[Math.min(Math.max(cost, 1), FUTURESPAN_ADVANCE.length) - 1];
  }

  /** Action gratuite de Futurespan : la carte quitte la main, face visible, et le jeton va sur la piste de score */
  static prepareCard(game: Game, playerId: string, cardId: string): SetupResult & { error?: string } {
    const check = this.canPrepareCard(game, playerId, cardId);
    if (!check.canPrepare) return { updatedGame: game, historyEntries: [], newPendingInteractions: [], error: check.reason };
    const updatedGame = cloneGame(game);
    const player = requirePlayer(updatedGame, playerId);
    const card = player.cards.find(c => c.id === cardId)!;
    const position = this.futurespanPosition(player.score, card.cost);
    player.cards = player.cards.filter(c => c.id !== cardId);
    player.agency = { ...player.agency!, futurespan: { position, card: { ...card, isRevealed: true } } };
    return {
      updatedGame,
      historyEntries: [{ message: `prépare "${card.name}" avec le jeton Futurespan (case ${position} de la piste de score)`, playerId, sequenceId: `futurespan-${uniqueId()}` }],
      newPendingInteractions: [],
    };
  }

  /** La carte préparée peut être jouée : le marqueur de score a atteint ou dépassé le jeton Futurespan */
  static canPlayPreparedCard(game: Game, playerId: string): RuleCheck<'canPlay'> {
    const player = requirePlayer(game, playerId);
    const futurespan = player.agency?.futurespan;
    if (!futurespan?.card) return { canPlay: false, reason: "Aucune carte préparée" };
    if (player.score < futurespan.position!) return { canPlay: false, reason: `Le score doit atteindre ${futurespan.position} PV` };
    return { canPlay: true };
  }

  /** Reprend la carte préparée en main et le jeton en réserve, avant de la jouer gratuitement en action principale */
  static takePreparedCard(game: Game, playerId: string): { updatedGame: Game; cardId: string } {
    const updatedGame = cloneGame(game);
    const player = requirePlayer(updatedGame, playerId);
    const card = player.agency!.futurespan!.card!;
    player.cards = [...player.cards, card];
    player.agency = { ...player.agency!, futurespan: {} };
    return { updatedGame, cardId: card.id };
  }

  /** Tuile Xenolab utilisée : elle passe sur sa face inactive. Modifie le joueur reçu (copie de l'action). */
  static flipXenolabTile(player: Player, tile: XenolabTile): void {
    player.agency = { ...player.agency!, xenolabActive: (player.agency!.xenolabActive ?? []).filter(t => t !== tile) };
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
    return `revenu +1 ${revenue}`;
  }

  /**
   * Moitié haute d'une carte Démarrage rapide, posée sans récompense : signaux, orbiteur ; trace de vie sur l'emplacement
   * Découverte de sa couleur du plateau Alien de droite (sans son bonus).
   */
  static placeTop(game: Game, ownerId: string, top: QuickStartTop): SetupResult & { messages: string[] } {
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
      updatedGame = this.placeStartTrace(updatedGame, ownerId, top.lifeTrace);
      messages.push(`trace ${top.lifeTrace}`);
    }
    return { updatedGame, historyEntries, newPendingInteractions, messages };
  }

  /**
   * Trace de départ (joueur ou neutre) sur l'emplacement Découverte de sa couleur du plateau de droite, sans gagner son bonus
   * (la moitié basse de la carte donne ce qu'elle rapporte)
   */
  private static placeStartTrace(game: Game, ownerId: string, color: LifeTraceType): Game {
    const updatedGame = cloneGame(game);
    updatedGame.board.alienBoards[RIGHT_ALIEN_BOARD].lifeTraces.push({
      id: `trace-start-${uniqueId()}`,
      type: color,
      playerId: ownerId,
      location: LifeTraceLocation.TRIANGLE,
    });
    return updatedGame;
  }

  // ------------------------------------------------------------------------------------------------------------------
  // Action gratuite une fois par manche
  // ------------------------------------------------------------------------------------------------------------------

  /** Codes d'action gratuite traités (colonne `Code action` du CSV) */
  static readonly ACTION_CODES = ['MOVE_PROBES', 'PAY_MEDIA_DRAW_FREE_ACTION', 'ROW_FREE_ACTIONS', 'SWAP_HAND_ROW', 'BORROW_TECH',
    'DRAW_AND_FREE_SLOTS', 'REPLAY_FREE_ACTION', 'PAY_MEDIA_DRAW_REVENUE', 'ADVANCE_FUTURESPAN', 'PARK_TECH_AND_FREE_SLOTS'] as const;

  /** Codes de capacité passive traités (colonne `Code passif` du CSV) */
  static readonly PASSIVE_CODES = ['PROBE_LIMIT', 'RESEARCH_MEDIA_COST', 'ANALYZE_NO_ENERGY', 'ON_RESEARCH', 'REWARD_SLOTS_PLAY_COLOR',
    'ON_LAUNCH_SIGNAL', 'ON_PLAY_MISSION_MEDIA', 'START_MISSION_OBJECTIVE', 'XENOLAB_TILES', 'FUTURESPAN_TOKEN', 'REWARD_SLOTS_RESEARCH'] as const;

  /**
   * L'action gratuite de l'agence est possible maintenant (avec ces paramètres s'ils sont donnés) : agence avec une
   * action, pas encore utilisée cette manche, et ce dont l'action a besoin (sonde, Médias, cartes, technologie…).
   */
  static canUseAction(game: Game, playerId: string, params: AgencyActionParams = {}): RuleCheck<'canUse'> {
    const player = requirePlayer(game, playerId);
    const agency = this.agencyOf(game, player);
    if (!agency?.action) return { canUse: false, reason: "Votre agence n'a pas d'action gratuite" };
    if (player.agency!.actionUsed) return { canUse: false, reason: 'Action gratuite déjà utilisée cette manche' };
    const amount = Number(agency.action.params[0] ?? 0);
    const hand = handCards(player);
    switch (agency.action.type) {
      case 'MOVE_PROBES':
        return ProbeSystem.hasMovablePiece(player) ? { canUse: true } : { canUse: false, reason: 'Nécessite une sonde dans le système solaire' };
      case 'PAY_MEDIA_DRAW_FREE_ACTION':
      case 'PAY_MEDIA_DRAW_REVENUE':
        if (player.mediaCoverage < amount) return { canUse: false, reason: `Nécessite ${amount} média${amount > 1 ? 's' : ''}` };
        return game.decks.cards.length + game.decks.cardRow.length > 0 ? { canUse: true } : { canUse: false, reason: 'Plus de carte à prendre' };
      case 'ROW_FREE_ACTIONS':
        return game.decks.cardRow.some(card => CardSystem.freeActionGain(card.freeAction))
          ? { canUse: true } : { canUse: false, reason: "Aucune carte de la rangée n'a d'action gratuite" };
      case 'SWAP_HAND_ROW': {
        if (hand.length === 0 || game.decks.cardRow.length === 0) return { canUse: false, reason: 'Nécessite une carte en main et une carte dans la rangée' };
        if (params.handCardId && !hand.some(c => c.id === params.handCardId)) return { canUse: false, reason: 'Carte absente de votre main' };
        if (params.rowCardId && !game.decks.cardRow.some(c => c.id === params.rowCardId)) return { canUse: false, reason: 'Carte absente de la rangée' };
        return { canUse: true };
      }
      case 'BORROW_TECH': {
        const options = this.borrowableTechs(game, player);
        if (options.length === 0) return { canUse: false, reason: 'Aucune technologie Exploration ou Observation à emprunter' };
        if (params.techId && !options.some(t => t.id === params.techId)) return { canUse: false, reason: 'Technologie non empruntable' };
        return { canUse: true };
      }
      case 'REPLAY_FREE_ACTION':
        return player.agency!.playedThisTurn && CardSystem.freeActionGain(player.agency!.playedThisTurn as FreeActionType)
          ? { canUse: true } : { canUse: false, reason: "Jouez d'abord une carte non extraterrestre en action principale ce tour" };
      case 'ADVANCE_FUTURESPAN':
        return player.agency!.futurespan?.position !== undefined ? { canUse: true } : { canUse: false, reason: "Le jeton Futurespan n'est pas sur la piste de score" };
      case 'PARK_TECH_AND_FREE_SLOTS': {
        const options = this.parkableTechs(player);
        if (options.length === 0) return { canUse: false, reason: 'Aucune technologie Exploration ou Observation à poser' };
        if (params.techId && !options.some(t => t.id === params.techId)) return { canUse: false, reason: 'Technologie non disponible' };
        return { canUse: true };
      }
      default:
        return { canUse: true };
    }
  }

  /** Paramètre que l'action gratuite de l'agence demande au joueur (choix avant de la lancer) */
  static actionChoice(game: Game, player: Player): 'swap' | 'borrow' | 'park' | undefined {
    switch (this.agencyOf(game, player)?.action?.type) {
      case 'SWAP_HAND_ROW': return 'swap';
      case 'BORROW_TECH': return 'borrow';
      case 'PARK_TECH_AND_FREE_SLOTS': return 'park';
      default: return undefined;
    }
  }

  /**
   * Gain connu d'avance de l'action gratuite de l'agence (Stratus Core : actions gratuites de la rangée ; Sentinel : celle de la carte jouée), pour avertir
   * le joueur d'un gain perdu (ResourceSystem.lostBonusWarning) ; les autres actions n'en ont pas.
   */
  static actionPreviewBonus(game: Game, player: Player): Bonus | undefined {
    switch (this.agencyOf(game, player)?.action?.type) {
      case 'ROW_FREE_ACTIONS': return ResourceSystem.mergeBonuses(...game.decks.cardRow.map(card => CardSystem.freeActionGain(card.freeAction)));
      // Sentinel Probe Network : l'action gratuite de la carte jouée ce tour, à nouveau
      case 'REPLAY_FREE_ACTION': return player.agency?.playedThisTurn ? CardSystem.freeActionGain(player.agency.playedThisTurn as FreeActionType) : undefined;
      default: return undefined;
    }
  }

  /** Technologies Exploration ou Observation que Turing Systems peut emprunter : celles du plateau et des autres joueurs */
  static borrowableTechs(game: Game, player: Player): Technology[] {
    const owned = new Set(player.technologies.map(t => techStack(t.id)));
    const all = [...game.board.technologyBoard.available, ...game.players.flatMap(p => p.technologies)];
    const seen = new Set<string>();
    return all.filter(t => {
      const stack = techStack(t.id);
      if ((t.type !== TechnologyCategory.EXPLORATION && t.type !== TechnologyCategory.OBSERVATION) || owned.has(stack) || seen.has(stack)) return false;
      seen.add(stack);
      return true;
    });
  }

  /** Technologies Exploration ou Observation que Helion Assembly peut poser à côté de son plateau */
  static parkableTechs(player: Player): Technology[] {
    const parked = player.agency?.parkedTechIds ?? [];
    return player.technologies.filter(t => (t.type === TechnologyCategory.EXPLORATION || t.type === TechnologyCategory.OBSERVATION) && !parked.includes(t.id));
  }

  /** Action gratuite de l'agence (une fois par manche) */
  static applyAction(game: Game, playerId: string, params: AgencyActionParams = {}): SetupResult & { error?: string } {
    const check = this.canUseAction(game, playerId, params);
    if (!check.canUse) return { updatedGame: game, historyEntries: [], newPendingInteractions: [], error: check.reason };
    let updatedGame = cloneGame(game);
    const player = requirePlayer(updatedGame, playerId);
    const agency = this.agencyOf(updatedGame, player)!;
    const action = agency.action!;
    const amount = Number(action.params[0] ?? 0);
    const sequenceId = `agency-${uniqueId()}`;
    player.agency = { ...player.agency!, actionUsed: true };
    const historyEntries: HistoryEntry[] = [];
    const newPendingInteractions: InteractionState[] = [];
    // Phrase habituelle de l'historique, le nom de l'agence entre guillemets (infobulle de sa face) :
    // « joue l'action gratuite de "Stratus Core" et gagne … »
    const say = (text: string) => historyEntries.push({ message: `joue l'action gratuite de "${agency.name}" et ${text}`, playerId, sequenceId });
    const gain = (bonus: Bonus, text: string) => {
      const res = ResourceSystem.processBonuses(bonus, updatedGame, playerId, agency.id, sequenceId);
      updatedGame = res.updatedGame;
      say(`${text}${res.logs.length ? `, ${res.logs.join(', ')}` : ''}`);
      historyEntries.push(...res.historyEntries);
      newPendingInteractions.push(...res.newPendingInteractions);
    };

    switch (action.type) {
      case 'MOVE_PROBES':
        say(`avance jusqu'à ${amount} sondes différentes d'une case chacune`);
        newPendingInteractions.push({ type: 'MOVING_PROBE', count: amount, distinctProbes: [], sequenceId });
        break;
      case 'PAY_MEDIA_DRAW_FREE_ACTION':
        player.mediaCoverage -= amount;
        gain({ revealAndTriggerFreeAction: true }, `dépense ${ResourceSystem.formatResource(amount, 'MEDIA')} pour 1 carte et son action gratuite`);
        break;
      case 'ROW_FREE_ACTIONS': {
        const bonus = ResourceSystem.mergeBonuses(...updatedGame.decks.cardRow.map(card => CardSystem.freeActionGain(card.freeAction)));
        gain(bonus, "gagne l'action gratuite des cartes de la rangée");
        break;
      }
      case 'SWAP_HAND_ROW': {
        const hand = handCards(player);
        const handCard = hand.find(c => c.id === params.handCardId) ?? hand[0];
        const rowIndex = Math.max(0, updatedGame.decks.cardRow.findIndex(c => c.id === params.rowCardId));
        const rowCard = updatedGame.decks.cardRow[rowIndex];
        player.cards = [...player.cards.filter(c => c.id !== handCard.id), { ...rowCard, ownerId: playerId }];
        updatedGame.decks.cardRow = updatedGame.decks.cardRow.map((c, i) => (i === rowIndex ? { ...handCard, ownerId: '', isRevealed: true } : c));
        say(`échange "${handCard.name}" de sa main contre "${rowCard.name}" de la rangée`);
        break;
      }
      case 'BORROW_TECH': {
        const tech = this.borrowableTechs(updatedGame, player).find(t => t.id === params.techId) ?? this.borrowableTechs(updatedGame, player)[0];
        player.agency = { ...player.agency!, borrowedTechId: tech.id };
        say(`utilise ce tour l'amélioration de la technologie "${tech.type} ${tech.name}"`);
        break;
      }
      case 'DRAW_AND_FREE_SLOTS':
        player.agency = { ...player.agency!, rewardSlots: [] };
        gain({ anycard: amount }, 'libère ses emplacements Récompense');
        break;
      case 'REPLAY_FREE_ACTION':
        gain(CardSystem.freeActionGain(player.agency!.playedThisTurn as FreeActionType)!, "gagne à nouveau l'action gratuite de la carte jouée");
        break;
      case 'PAY_MEDIA_DRAW_REVENUE':
        // Carte au choix (rangée ou pioche), puis la ressource de son coin Revenus (CardSystem.acquireCard)
        player.mediaCoverage -= amount;
        say(`dépense ${ResourceSystem.formatResource(amount, 'MEDIA')} pour gagner 1 carte et la ressource de son coin Revenus`);
        newPendingInteractions.push({ type: 'ACQUIRING_CARD', count: 1, isFree: true, gainRevenueCorner: true, sequenceId });
        break;
      case 'ADVANCE_FUTURESPAN': {
        const futurespan = player.agency!.futurespan!;
        player.agency = { ...player.agency!, futurespan: { ...futurespan, position: futurespan.position! + amount } };
        // 1 carte au choix (rangée ou pioche), pas une pioche d'office
        gain({ anycard: 1 }, `avance le jeton Futurespan de ${amount} cases (case ${futurespan.position! + amount})`);
        break;
      }
      case 'PARK_TECH_AND_FREE_SLOTS': {
        const tech = this.parkableTechs(player).find(t => t.id === params.techId) ?? this.parkableTechs(player)[0];
        player.agency = { ...player.agency!, parkedTechIds: [...(player.agency!.parkedTechIds ?? []), tech.id], rewardSlots: [] };
        say(`convertit la technologie "${tech.type} ${tech.name}" pour gagner 1 Réservation et libère ses emplacements Récompense`);
        newPendingInteractions.push({ type: 'RESERVING_CARD', count: 1, selectedCards: [], sequenceId });
        break;
      }
    }
    return { updatedGame, historyEntries, newPendingInteractions };
  }

  /** Revenus : l'action gratuite de chaque agence redevient disponible. Modifie la partie reçue (copie de endRound). */
  static rearmActions(game: Game): void {
    game.players.forEach(player => {
      if (player.agency) player.agency = { ...player.agency, actionUsed: false };
    });
  }

  /** Fin du tour : l'amélioration empruntée (Turing) et la carte jouée (Sentinel) ne valent que pour ce tour */
  static endTurn(player: Player): void {
    if (player.agency && (player.agency.borrowedTechId || player.agency.playedThisTurn)) {
      const { borrowedTechId: _borrowed, playedThisTurn: _played, ...rest } = player.agency;
      player.agency = rest;
    }
  }

  // ------------------------------------------------------------------------------------------------------------------
  // Emplacements Récompense (missions déclenchables de Cosmos Strategy Group et Helion Assembly)
  // ------------------------------------------------------------------------------------------------------------------

  /**
   * Déclencheur d'emplacements Récompense : ceux que `matches` retient, ni recouverts ni déjà réalisables, deviennent
   * réalisables ensemble (un seul pourra être recouvert). Modifie le joueur reçu ; true si au moins un l'est devenu.
   */
  private static triggerSlots(game: Game, player: Player, matches: (slot: RewardSlot) => boolean): boolean {
    if (!player.agency) return false;
    const state = player.agency;
    const slots = rewardSlotsOf(this.agencyOf(game, player)).filter(slot => matches(slot)
      && !(state.rewardSlots ?? []).includes(slot.key) && !(state.triggeredSlots ?? []).some(t => t.key === slot.key));
    if (slots.length === 0) return false;
    const trigger = uniqueId();
    player.agency = { ...state, triggeredSlots: [...(state.triggeredSlots ?? []), ...slots.map(slot => ({ key: slot.key, trigger }))] };
    return true;
  }

  /** Emplacements Récompense que le joueur peut recouvrir maintenant (déclenchés, pas encore recouverts) */
  static claimableSlots(game: Game, playerId: string): RewardSlot[] {
    const player = requirePlayer(game, playerId);
    const triggered = player.agency?.triggeredSlots ?? [];
    return rewardSlotsOf(this.agencyOf(game, player)).filter(slot => triggered.some(t => t.key === slot.key)
      && !(player.agency!.rewardSlots ?? []).includes(slot.key));
  }

  /**
   * Recouvrir un emplacement Récompense déclenché (action gratuite) : sa récompense est gagnée, les autres emplacements du
   * même déclencheur cessent d'être réalisables
   */
  static claimRewardSlot(game: Game, playerId: string, key: string): SetupResult & { error?: string } {
    const slot = this.claimableSlots(game, playerId).find(s => s.key === key);
    if (!slot) return { updatedGame: game, historyEntries: [], newPendingInteractions: [], error: 'Emplacement Récompense non réalisable' };
    const updatedGame = cloneGame(game);
    const player = requirePlayer(updatedGame, playerId);
    const state = player.agency!;
    const trigger = state.triggeredSlots!.find(t => t.key === key)!.trigger;
    player.agency = {
      ...state,
      rewardSlots: [...(state.rewardSlots ?? []), key],
      triggeredSlots: state.triggeredSlots!.filter(t => t.trigger !== trigger),
    };
    const agency = this.agencyOf(updatedGame, player)!;
    const allCovered = rewardSlotsOf(agency).every(s => player.agency!.rewardSlots!.includes(s.key));
    const sequenceId = `agency-slot-${uniqueId()}`;
    const res = ResourceSystem.processBonuses(slot.reward, updatedGame, playerId, agency.id, sequenceId);
    return {
      updatedGame: res.updatedGame,
      // Même message qu'un cercle de carte Mission (InteractionResolver.claimMissionRequirement), le nom de l'agence entre guillemets
      historyEntries: [{ message: `${allCovered ? 'accomplit' : 'valide un objectif de'} la mission "${agency.name}" (${slot.label})${res.logs.length ? ` et ${res.logs.join(', ')}` : ''}`, playerId, sequenceId }, ...res.historyEntries],
      newPendingInteractions: res.newPendingInteractions,
    };
  }

  // ------------------------------------------------------------------------------------------------------------------
  // Capacités passives (appelées par les systèmes)
  // ------------------------------------------------------------------------------------------------------------------

  /**
   * Technologie recherchée : Turing (Média pour une technologie Informatique), Helion (emplacement Récompense de sa
   * catégorie rendu réalisable). Rend le bonus gagné et son texte (vide sans capacité).
   */
  static onResearch(game: Game, player: Player, category: TechnologyCategory): { bonus: Bonus; texts: string[]; triggered: boolean } {
    const bonus: Bonus = {};
    const texts: string[] = [];
    const turing = agencyPassive(game, player, 'ON_RESEARCH');
    if (turing && CATEGORY_CODES[turing.params[0]] === category) {
      const [, resource, value] = turing.params;
      ResourceSystem.accumulateBonus({ [RESOURCE_KEYS[resource]]: Number(value) }, bonus);
      texts.push(`grâce à "${this.agencyOf(game, player)!.name}" (technologie Informatique)`);
    }
    const triggered = this.triggerSlots(game, player, slot => slot.trigger.kind === 'tech' && slot.trigger.category === category);
    return { bonus, texts, triggered };
  }

  /**
   * Carte jouée en action principale : Cosmos (emplacements Récompense de la couleur de son signal rendus réalisables, noir : tous),
   * Mission Relay (Média pour une carte Mission), Sentinel (action gratuite retenue pour le tour, carte non extraterrestre).
   * Modifie le joueur reçu (copie de playCard) ; rend le bonus gagné et son texte.
   */
  static onPlayCard(game: Game, player: Player, card: Card): { bonus: Bonus; texts: string[]; triggered: boolean } {
    const bonus: Bonus = {};
    const texts: string[] = [];
    if (!player.agency) return { bonus, texts, triggered: false };
    const triggered = this.triggerSlots(game, player, slot => slot.trigger.kind === 'color' && (card.scanSector === SectorType.BLACK || card.scanSector === slot.trigger.color));
    const relay = agencyPassive(game, player, 'ON_PLAY_MISSION_MEDIA');
    if (relay && (card.type === CardType.TRIGGERED_MISSION || card.type === CardType.CONDITIONAL_MISSION)) {
      ResourceSystem.accumulateBonus({ media: Number(relay.params[0]) }, bonus);
      texts.push(`grâce à "${this.agencyOf(game, player)!.name}" (carte Mission jouée)`);
    }
    if (this.agencyOf(game, player)?.action?.type === 'REPLAY_FREE_ACTION' && !card.id.startsWith('ET.')) {
      player.agency = { ...player.agency, playedThisTurn: card.freeAction };
    }
    return { bonus, texts, triggered };
  }

  /** Sonde lancée (Sentinel Probe Network) : un signal dans le secteur de la sonde (celui de la Terre au lancement) */
  static launchSignal(game: Game, player: Player): boolean {
    return !!agencyPassive(game, player, 'ON_LAUNCH_SIGNAL');
  }

  /** Trace de vie marquée par le joueur (Xenolab) : la tuile de sa couleur repasse sur sa face active. Modifie le joueur reçu. */
  static onLifeTrace(player: Player, color: LifeTraceType): boolean {
    const tile = XENOLAB_BY_TRACE[color];
    if (!tile || !player.agency?.xenolabActive || player.agency.xenolabActive.includes(tile)) return false;
    player.agency = { ...player.agency, xenolabActive: [...player.agency.xenolabActive, tile] };
    return true;
  }
}
