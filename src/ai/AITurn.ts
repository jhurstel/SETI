import { Game, Player, ActionType, GamePhase, ProbeState, DiskName, SectorNumber, HistoryEntry, InteractionState, AIDecision, Card, GAME_CONSTANTS } from '../core/types';
import { SpeciesSystem } from '../systems/SpeciesSystem';
import { glyphState } from '../core/glyphs';
import type { AgencyActionParams } from '../core/types';
import { AgencySystem } from '../systems/AgencySystem';
import { isExpansion } from '../core/expansion';
import { GameEngine } from '../engine/Game';
import { TurnManager } from '../engine/TurnManager';
import { InteractionResolver } from '../engine/InteractionResolver';
import { InteractionChoices } from '../engine/InteractionChoices';
import { requirePlayer } from '../core/players';
import { createRotationState, getAbsoluteSectorForProbe, calculateReachableCells, getAdjacentCells } from '../core/SolarSystemPosition';
import { BaseAction } from '../actions/Action';
import { LaunchProbeAction } from '../actions/LaunchProbeAction';
import { ScanSectorAction } from '../actions/ScanSectorAction';
import { AnalyzeDataAction } from '../actions/AnalyzeDataAction';
import { ResearchTechAction } from '../actions/ResearchTechAction';
import { PlayCardAction } from '../actions/PlayCardAction';
import { OrbitAction } from '../actions/OrbitAction';
import { LandAction } from '../actions/LandAction';
import { PassAction } from '../actions/PassAction';
import { CardSystem } from '../systems/CardSystem';
import { ComputerSystem } from '../systems/ComputerSystem';
import { ProbeSystem } from '../systems/ProbeSystem';
import { ResourceSystem } from '../systems/ResourceSystem';
import { AIBehavior } from './AIBehavior';
import { AIController } from './AIController';
import { AIEvaluator } from './AIEvaluator';
import { determinize } from './Determinize';
import { uniqueId } from '../core/ids';
import { getRandomState, random, setRandomState, withRandomState } from '../core/random';
import { trace } from '../core/trace';
import { isSeparator } from '../core/historyKind';

/**
 * Résultat d'une étape de jeu d'un robot.
 * - WAIT : rien à faire (l'IA attend)
 * - SETUP_RESERVED : carte réservée pendant la mise en place → passer au joueur suivant du SETUP
 * - UPDATED : une action (gratuite ou principale) a été jouée, le robot continue son tour
 * - END_TURN : le robot a fini son tour
 * - FAILED : le calcul a échoué (robotCompute) ; la session termine le tour de force (GameSession.forceRobotTurn)
 * - PASS : le robot passe pour la manche (à exécuter via PassAction) ; la carte de fin de manche se choisit ensuite
 */
export type AIStep =
  | { kind: 'WAIT' }
  | { kind: 'SETUP_RESERVED'; updatedGame: Game; historyEntries: HistoryEntry[] }
  | { kind: 'UPDATED'; updatedGame: Game; historyEntries: HistoryEntry[]; humanInteractions?: InteractionState[] }
  | { kind: 'END_TURN' }
  | { kind: 'PASS'; cardsToKeep: string[] }
  | { kind: 'FAILED' };

/** humanInteractions : interactions destinées à un joueur humain, à confier à l'interface. */
type StepResult = { updatedGame: Game; historyEntries: HistoryEntry[]; humanInteractions?: InteractionState[] };

/** Gain minimal pour qu'un robot stratégique joue une action principale plutôt que de passer */
const MAIN_ACTION_MIN_GAIN = 0;
/** Garde-fou d'une suite simulée (rollout) : nombre maximal d'étapes de robot jouées */
const ROLLOUT_MAX_STEPS = 80;

/**
 * Tour d'un robot, sans dépendance à React : une étape à la fois
 * (réservation de mise en place, action gratuite, action principale ou fin de tour).
 */
/** Objectifs de mission : cercles déclenchés réalisables (GAIN_ON_…), ou missions conditionnelles remplies (GAIN_IF_…) */
type MissionClaimKind = 'triggered' | 'conditional';

export class AITurn {
  static playStep(game: Game): AIStep {
    const player = game.players[game.currentPlayerIndex];

    if (game.phase === GamePhase.FINAL_SCORING) return { kind: 'WAIT' };

    if (game.phase === GamePhase.SETUP) {
      return this.reserveForSetup(game, player);
    }

    // Adversaire passif du tutoriel : il passe aussitôt, sans action gratuite ni tirage au hasard
    if (AIBehavior.isIdle(player)) return player.hasPerformedMainAction ? { kind: 'END_TURN' } : this.pass(player);

    const strategic = AIBehavior.isStrategic(player);

    // Actions gratuites (avant ou après l'action principale)
    const freeAction = strategic ? this.tryBestFreeAction(game, player) : this.tryFreeAction(game, player);
    if (freeAction) return { kind: 'UPDATED', ...freeAction };

    if (player.hasPerformedMainAction) return { kind: 'END_TURN' };

    if (strategic) {
      const best = this.chooseBestMainAction(game, player);
      if (best) return { kind: 'UPDATED', ...best };
      return this.passAfterUsingExcessCards(game, player);
    }

    // Niveau PASS (tests) : le robot passe sans jouer d'action principale
    return this.pass(player);
  }

  /**
   * Avant de passer avec plus de 4 cartes en main, les cartes que la passe ferait défausser servent d'abord :
   * défausse pour leur action gratuite, ou échange de 2 d'entre elles contre 1 crédit, 1 énergie ou 1 carte.
   * C'est toujours mieux que de les perdre : la meilleure option est jouée sans seuil, une carte à la fois
   * (l'étape suivante peut encore trouver une action principale, ou passer).
   */
  private static passAfterUsingExcessCards(game: Game, player: Player): AIStep {
    if (CardSystem.cardsToDiscardAtPass(player) > 0) {
      const decision = AIBehavior.createPassDecision(player);
      const kept = decision.action === ActionType.PASS ? decision.data.cardsToKeep : [];
      const excess = CardSystem.getHandCards(player).map(c => c.id).filter(id => !kept.includes(id));
      const candidates = this.discardForFreeActionOptions(game, player, excess);
      if (excess.length >= 2) {
        for (const gain of ['credit', 'energy', 'card']) {
          const res = ResourceSystem.tradeResources(game, player.id, 'card', gain, excess.slice(0, 2));
          if (!res.error) candidates.push({ updatedGame: res.updatedGame, historyEntries: res.historyEntries });
        }
      }
      const best = this.pickBest(candidates, player, -Infinity);
      if (best) return { kind: 'UPDATED', ...best };
    }
    return this.pass(player);
  }

  /**
   * Passe : cartes gardées. Comme pour le joueur humain, la carte de fin de manche est choisie une fois passé
   * (CHOOSING_ROUND_CARD, AIController) : le robot ne voit pas la pile avant.
   */
  private static pass(player: Player): AIStep {
    const decision = AIBehavior.createPassDecision(player);
    return { kind: 'PASS', cardsToKeep: decision.action === ActionType.PASS ? decision.data.cardsToKeep : [] };
  }

  /**
   * Fin de tour d'un robot : les choix liés aux paliers de score (marqueur d'objectif,
   * récompense centaurienne…) sont résolus par l'IA au lieu d'être confiés à l'interface.
   */
  static endTurn(game: Game): { updatedGame: Game; historyEntries: HistoryEntry[]; discoveryNotification?: { message: string }; humanInteractions?: InteractionState[] } {
    const player = game.players[game.currentPlayerIndex];
    const historyEntries: HistoryEntry[] = [];
    const humanInteractions: InteractionState[] = [];
    let discoveryNotification: { message: string } | undefined;
    let current = game;

    // Garde-fou : une interaction que l'IA ne sait pas résoudre ne doit pas bloquer la partie
    for (let attempt = 0; attempt < 5; attempt++) {
      const turn = TurnManager.finishTurn(current);
      historyEntries.push(...turn.milestoneEntries, ...turn.turnEntries);
      discoveryNotification = turn.discoveryNotification ?? discoveryNotification;
      if (turn.turnEnded || !turn.pendingInteractions?.length) {
        return { updatedGame: turn.updatedGame, historyEntries, discoveryNotification, humanInteractions };
      }
      // Choix du robot résolus ici ; ceux d'un joueur humain (découverte des Exertiens) vont dans la file de la partie
      const res = AIController.processInteractionQueue(turn.updatedGame, turn.pendingInteractions, `ai-milestone-${uniqueId()}`, player);
      historyEntries.push(...res.historyEntries);
      humanInteractions.push(...res.newPendingInteractions);
      current = res.updatedGame;
    }

    trace.warn(`[AI] ${player.name} : palier non résolu, passage forcé au joueur suivant`);
    const updatedGame = TurnManager.nextPlayer(current);
    const next = updatedGame.players[updatedGame.currentPlayerIndex];
    historyEntries.push({ message: `--- Tour de ${next.name} ---`, kind: 'turn', playerId: next.id });
    return { updatedGame, historyEntries, discoveryNotification, humanInteractions };
  }

  private static reserveForSetup(game: Game, player: Player): AIStep {
    // Extension : réservations de l'agence, une à la fois, une fois la mise en place résolue (la session passe ensuite)
    if (isExpansion(game) && AgencySystem.setupReservationsLeft(game, player) === 0) return { kind: 'WAIT' };
    const cardId = AIBehavior.decideReservation(game, player);
    if (!cardId) return { kind: 'WAIT' };

    // Même choix que le joueur humain à la mise en place (RESERVING_CARD d'une carte)
    const res = InteractionChoices.reserveCards(game, player.id, { type: 'RESERVING_CARD', count: 1, selectedCards: [] }, [cardId]);
    return { kind: 'SETUP_RESERVED', updatedGame: res.updatedGame, historyEntries: res.historyEntries };
  }

  /** Exécute une action principale via le moteur, puis résout automatiquement les interactions qu'elle déclenche. */
  private static playMainAction(game: Game, player: Player, decision: AIDecision): StepResult | null {
    let action: BaseAction;
    // Carte préparée (Futurespan) : reprise en main, puis jouée gratuitement, comme la commande du joueur humain
    if (decision.action === ActionType.PLAY_CARD && decision.data.prepared) game = AgencySystem.takePreparedCard(game, player.id).updatedGame;
    switch (decision.action) {
      case ActionType.LAUNCH_PROBE: action = new LaunchProbeAction(player.id, decision.data?.xenolab); break;
      case ActionType.SCAN_SECTOR: action = new ScanSectorAction(player.id, undefined, decision.data?.xenolab); break;
      case ActionType.ANALYZE_DATA: action = new AnalyzeDataAction(player.id); break;
      case ActionType.RESEARCH_TECH: action = new ResearchTechAction(player.id, undefined, decision.data.xenolab); break;
      case ActionType.PLAY_CARD: action = new PlayCardAction(player.id, decision.data.cardId, decision.data.prepared); break;
      case ActionType.ORBIT: action = new OrbitAction(player.id, decision.data.probeId, decision.data.planetId); break;
      case ActionType.LAND: action = new LandAction(player.id, decision.data.probeId, decision.data.planetId); break;
      default: return null;
    }

    let result: ReturnType<GameEngine['executeAction']>;
    try {
      result = new GameEngine(game).executeAction(action);
    } catch (error) {
      trace.warn(`[AI] ${player.name} : action ${decision.action} impossible`, error);
      return null;
    }
    if (!result.success || !result.updatedState) return null;

    let updatedGame = result.updatedState;
    const sequenceId = `ai-${decision.action.toLowerCase()}-${uniqueId()}`;
    const historyEntries: HistoryEntry[] = action.historyEntries.map(e => ({ ...e, sequenceId: e.sequenceId || sequenceId }));
    let pending: InteractionState[] = action.newPendingInteractions;

    // (Analyse de données : la trace de vie Bleue est une interaction de l'action, résolue avec les autres)
    if (decision.action === ActionType.RESEARCH_TECH) {
      // La technologie choisie par l'IA répond à l'interaction ACQUIRING_TECH de l'action, comme le choix du joueur
      // humain (colonne de l'ordinateur à choisir pour une technologie Informatique) ; les autres interactions
      // (récompense d'une Anomalie activée par la rotation) restent à résoudre
      // (la technologie vient de TechnologySystem.acquirableTechs : le choix est accepté)
      const pick = pending.find((i): i is Extract<InteractionState, { type: 'ACQUIRING_TECH' }> => i.type === 'ACQUIRING_TECH')!;
      const tech = InteractionChoices.acquireTech(updatedGame, player.id, { ...pick, sequenceId: pick.sequenceId || sequenceId }, decision.data.tech);
      updatedGame = tech.updatedGame;
      historyEntries.push(...tech.historyEntries);
      pending = [...tech.newPendingInteractions, ...pending.filter(i => i !== pick)];
    }

    return this.resolvePending(updatedGame, player, historyEntries, pending, sequenceId);
  }

  /**
   * Résout les interactions de l'étape. Toutes les entrées de l'étape prennent la séquence de sa première entrée
   * (la carte jouée, l'action…) : l'historique montre les conséquences (atterrissage gagné, trace de vie…) sous
   * l'action, comme pour le joueur humain, et l'annulation les traite avec elle.
   */
  private static resolvePending(game: Game, player: Player, historyEntries: HistoryEntry[], pending: InteractionState[], sequenceId: string): StepResult {
    const stepSequence = historyEntries[0]?.sequenceId || sequenceId;
    const inStep = (entries: HistoryEntry[]) => entries.map(e => (isSeparator(e) ? e : { ...e, sequenceId: stepSequence }));
    if (pending.length === 0) return { updatedGame: game, historyEntries: inStep(historyEntries) };
    const res = AIController.processInteractionQueue(game, pending.map(i => ({ ...i, sequenceId: i.sequenceId || stepSequence })), stepSequence, player);
    return { updatedGame: res.updatedGame, historyEntries: inStep([...historyEntries, ...res.historyEntries]), humanInteractions: res.newPendingInteractions };
  }

  /** Niveau PASS des tests (sans simulation) : tente une action gratuite, avec une part d'aléatoire. Renvoie null si aucune n'est jouée. */
  private static tryFreeAction(game: Game, player: Player): StepResult | null {
    return this.tryMoveCapsuleHome(game, player)
      ?? this.tryClaimMission(game, player)
      ?? this.tryClaimAgencySlot(game, player)
      ?? this.tryTransferData(game, player)
      ?? this.tryBuyCard(game, player)
      ?? this.tryDiscardForFreeAction(game, player);
  }

  // ---------------------------------------------------------------------------
  // Robot stratégique (tous les niveaux) : chaque option est simulée avec le moteur, puis la position obtenue
  // est notée par AIEvaluator ; le niveau fixe seulement l'hésitation entre les bonnes options
  // (AIBehavior.temperature, pickWithNoise).
  // ---------------------------------------------------------------------------

  /**
   * Simule chaque action principale possible et renvoie le résultat de la meilleure (Expert), ou d'une des
   * meilleures tirée selon la température du niveau. Renvoie null si aucune ne vaut mieux que passer
   * (AIEvaluator.passValue).
   */
  private static chooseBestMainAction(game: Game, player: Player): StepResult | null {
    // Gains mesurés par rapport à la passe (ressources perdues si c'est la dernière manche, coût de la passe)
    const baseline = AIEvaluator.passValue(game, player.id);
    const options: { value: number; item: { result: StepResult; decision: AIDecision } }[] = [];

    const decisions = AIBehavior.listMainActions(game, player);
    for (const decision of decisions) {
      const result = this.playMainAction(game, player, decision);
      if (!result) continue;
      options.push({ value: AIEvaluator.evaluate(result.updatedGame, player.id) - baseline, item: { result, decision } });
    }

    // Actions rendues possibles par une préparation (échange de ressources, achat d'une carte) :
    // la préparation et l'action sont évaluées ensemble, sinon l'échange seul paraîtrait toujours perdant
    const available = new Set(decisions.map(d => this.decisionKey(d)));
    // Cartes que le robot connaît avant la préparation (sa main, la rangée) : une carte piochée face cachée par un
    // échange ou un achat ne peut pas décider de l'échange (le joueur humain ne la voit qu'après l'avoir payée)
    const known = new Set([...player.cards, ...game.decks.cardRow].map(card => card.id));
    for (const preparation of this.preparationOptions(game, player)) {
      const prepared = preparation.updatedGame.players.find(p => p.id === player.id)!;
      for (const decision of AIBehavior.listMainActions(preparation.updatedGame, prepared)) {
        if (available.has(this.decisionKey(decision))) continue;
        if (decision.action === ActionType.PLAY_CARD && !known.has(decision.data.cardId)) continue;
        const result = this.playMainAction(preparation.updatedGame, prepared, decision);
        if (!result) continue;
        options.push({
          value: AIEvaluator.evaluate(result.updatedGame, player.id) - baseline,
          item: { result: { ...result, historyEntries: [...preparation.historyEntries, ...result.historyEntries] }, decision },
        });
      }
    }

    // Seules les actions qui valent mieux que passer sont candidates
    const worthwhile = options.filter(o => o.value > MAIN_ACTION_MIN_GAIN);
    // Pas d'anticipation dans une suite simulée (elle-même une anticipation)
    const lookahead = this.simulating ? 0 : AIBehavior.lookahead(player);
    const candidates = lookahead > 0 && worthwhile.length > 1 ? this.withOpponentReply(worthwhile, player, lookahead) : worthwhile;
    const chosen = AIBehavior.pickWithNoise(candidates, AIBehavior.temperature(player));
    if (!chosen) {
      trace.info(`[AI] ${player.name} : aucune action rentable, passe`);
      return null;
    }
    const gain = worthwhile.find(o => o.item === chosen)!.value;
    trace.info(`[AI] ${player.name} chose:`, chosen.decision.action, `(gain estimé ${gain.toFixed(2)})`);
    return chosen.result;
  }

  /**
   * Anticipation : les `count` actions les mieux évaluées sont départagées par la position du robot après la fin
   * de son tour et la meilleure réponse de l'adversaire suivant (secteur pris, carte de la rangée prise,
   * technologie acquise…). Les autres actions ne sont plus candidates.
   */
  private static withOpponentReply<T extends { result: StepResult }>(options: { value: number; item: T }[], player: Player, count: number): { value: number; item: T }[] {
    // Mêmes tirages pour chaque candidat (pioches, choix comparés de la réponse) : l'écart entre deux candidats
    // vient de l'action, pas du hasard de la simulation ; le générateur reprend ensuite où il en était
    const rngState = getRandomState();
    const rollouts = AIBehavior.rollouts(player);
    // Suite i : même graine pour chaque candidat
    const seedOf = (i: number) => (rngState + Math.imul(i + 1, 0x9e3779b9)) >>> 0;
    const value = (game: Game) => (rollouts > 0
      ? Array.from({ length: rollouts }, (_, i) => withRandomState(seedOf(i), () => this.rolloutValue(game, player)).result)
        .reduce((a, b) => a + b, 0) / rollouts
      : withRandomState(rngState, () => this.valueAfterReply(game, player)).result);
    const ranked = [...options]
      .sort((a, b) => b.value - a.value)
      .slice(0, count)
      .map(option => ({ value: value(option.item.result.updatedGame), item: option.item }));
    setRandomState(rngState);
    return ranked;
  }

  /** Vrai pendant une suite simulée : les robots y jouent sans anticipation */
  private static simulating = false;

  /**
   * Une suite jouée (rollout) : cartes cachées redistribuées du point de vue du robot (determinize), fin de son
   * tour, puis tous les joueurs jouent en Experts sans anticipation jusqu'à la prochaine action principale du robot
   * (ou ROLLOUT_MAX_STEPS étapes, ou la fin de la partie). Renvoie la position du robot atteinte.
   */
  private static rolloutValue(game: Game, player: Player): number {
    let current = determinize(game, player.id);
    current.players.forEach(p => { p.type = 'robot'; p.aiDifficulty = 'EXPERT'; });
    this.simulating = true;
    try {
      current = this.endTurn(current).updatedGame;
      for (let step = 0; step < ROLLOUT_MAX_STEPS && current.phase === GamePhase.PLAYING; step++) {
        const active = current.players[current.currentPlayerIndex];
        if (active.id === player.id && active.hasPerformedMainAction) break;
        current = CardSystem.refillCardRow(current);
        const next = this.playStep(current);
        if (next.kind === 'UPDATED') current = next.updatedGame;
        else if (next.kind === 'END_TURN') current = this.endTurn(current).updatedGame;
        else if (next.kind === 'PASS') current = this.applyPass(current, active, next.cardsToKeep) ?? current;
        else break;
      }
    } finally {
      this.simulating = false;
    }
    return AIEvaluator.evaluate(current, player.id);
  }

  /** Passe d'un robot dans une suite simulée : action Passer, puis carte de fin de manche choisie par le robot */
  private static applyPass(game: Game, player: Player, cardsToKeep: string[]): Game | null {
    const action = new PassAction(player.id, cardsToKeep);
    const result = new GameEngine(game).executeAction(action);
    if (!result.success || !result.updatedState) return null;
    const sequenceId = `ai-pass-${uniqueId()}`;
    const resolved = AIController.processInteractionQueue(result.updatedState, action.newPendingInteractions.map(i => ({ ...i, sequenceId: i.sequenceId || sequenceId })), sequenceId, requirePlayer(result.updatedState, player.id)).updatedGame;
    // Palier atteint en passant : le tour s'est arrêté pour le choix du robot, il se termine maintenant
    return resolved.endingTurn ? this.endTurn(resolved).updatedGame : resolved;
  }

  /**
   * Position du robot après la fin de son tour (paliers résolus par lui) et la réponse de l'adversaire suivant.
   * Sans adversaire suivant (les autres ont passé, fin de partie), la position après la fin du tour.
   */
  private static valueAfterReply(game: Game, player: Player): number {
    const ended = this.endTurn(game).updatedGame;
    const opponent = ended.players[ended.currentPlayerIndex];
    if (ended.phase !== GamePhase.PLAYING || opponent.id === player.id) return AIEvaluator.evaluate(ended, player.id);
    return AIEvaluator.evaluate(this.bestPublicReply(ended, opponent) ?? ended, player.id);
  }

  /**
   * Meilleure action principale de l'adversaire, de son point de vue (même évaluation), parmi celles qui ne
   * dévoilent rien de caché : sa main n'est pas lue (aucune carte jouée). Null s'il ferait mieux de passer.
   */
  private static bestPublicReply(game: Game, opponent: Player): Game | null {
    const baseline = AIEvaluator.passValue(game, opponent.id);
    let best: { game: Game; gain: number } | null = null;
    for (const decision of AIBehavior.listMainActions(game, opponent)) {
      if (decision.action === ActionType.PLAY_CARD) continue;
      const result = this.playMainAction(game, opponent, decision);
      if (!result) continue;
      const gain = AIEvaluator.evaluate(result.updatedGame, opponent.id) - baseline;
      if (gain > MAIN_ACTION_MIN_GAIN && (!best || gain > best.gain)) best = { game: result.updatedGame, gain };
    }
    return best?.game ?? null;
  }

  /** Identifiant d'une action principale (type et cible) pour repérer les actions nouvellement possibles */
  private static decisionKey(decision: AIDecision): string {
    switch (decision.action) {
      case ActionType.PLAY_CARD: return `${decision.action}:${decision.data.cardId}`;
      case ActionType.RESEARCH_TECH: return `${decision.action}:${decision.data.tech.id}${decision.data.xenolab ? ':xenolab' : ''}`;
      case ActionType.ORBIT:
      case ActionType.LAND: return `${decision.action}:${decision.data.planetId}`;
      case ActionType.LAUNCH_PROBE:
      case ActionType.SCAN_SECTOR: return `${decision.action}${decision.data?.xenolab ? ':xenolab' : ''}`;
      default: return decision.action;
    }
  }

  /**
   * Préparations d'une action principale : échanges de ressources (2 crédits, 2 énergies ou les 2 cartes
   * les moins chères de la main contre 1 crédit, 1 énergie ou 1 carte) et achat d'une carte avec 3 Médias.
   */
  private static preparationOptions(game: Game, player: Player): StepResult[] {
    const options: StepResult[] = [];
    const trade = (spend: string, gain: string, cardIds?: string[]) => {
      if (gain === 'card' && (spend === 'credit' || spend === 'energy')) {
        // Comme le joueur humain : le coût est payé, puis la carte est choisie (rangée ou pioche)
        // Chaque carte de la rangée, puis la pioche, est une option : le robot choisit en connaissant la rangée
        const res = ResourceSystem.tradeForCard(game, player.id, spend);
        if (res.error) return;
        const sequenceId = `ai-trade-${uniqueId()}`;
        const pick = res.newPendingInteractions[0] as Extract<InteractionState, { type: 'ACQUIRING_CARD' }>;
        for (const card of [...res.updatedGame.decks.cardRow, undefined]) {
          const acquired = InteractionChoices.acquireCard(res.updatedGame, player.id, { ...pick, sequenceId }, card?.id);
          if (acquired.error) continue;
          options.push(this.resolvePending(acquired.updatedGame, player, [...res.historyEntries, ...acquired.historyEntries], acquired.newPendingInteractions, sequenceId));
        }
        return;
      }
      const res = ResourceSystem.tradeResources(game, player.id, spend, gain, cardIds);
      if (!res.error) options.push({ updatedGame: res.updatedGame, historyEntries: res.historyEntries });
    };
    for (const spend of ['credit', 'energy']) {
      for (const gain of ['credit', 'energy', 'card']) {
        if (spend !== gain) trade(spend, gain);
      }
    }
    const cheapest = [...CardSystem.getHandCards(player)].sort((a, b) => a.cost - b.cost).slice(0, 2).map(c => c.id);
    if (cheapest.length === 2) {
      trade('card', 'credit', cheapest);
      trade('card', 'energy', cheapest);
    }
    options.push(...this.buyCardOptions(game, player));
    return options;
  }

  /**
   * Action gratuite d'un robot stratégique : cercles déclenchés (GAIN_ON_…) et transfert de données dès que possible ;
   * une mission conditionnelle remplie (GAIN_IF_…) seulement si la réclamer maintenant améliore sa position (comme le
   * joueur humain, il choisit le moment : ET.23 coûte des Tokens…) ; sinon la meilleure option (déplacement, achat de
   * carte, défausse) si elle rapporte assez.
   */
  private static tryBestFreeAction(game: Game, player: Player): StepResult | null {
    const sure = this.tryClaimMission(game, player, true, 'triggered') ?? this.tryClaimAgencySlot(game, player) ?? this.tryTransferData(game, player, true);
    if (sure) return sure;

    const baseline = AIEvaluator.evaluate(game, player.id);
    const conditional = this.pickBest(this.missionClaimOptions(game, player, 'conditional'), player, baseline);
    if (conditional) return conditional;
    const candidates = [
      ...this.probeMoveOptions(game, player),
      ...this.buyCardOptions(game, player),
      ...this.discardForFreeActionOptions(game, player),
      ...this.agencyActionOptions(game, player),
      ...this.prepareCardOptions(game, player),
      ...this.decipherOptions(game, player),
    ];
    return this.pickBest(candidates, player, baseline + AIEvaluator.weightsFor(game, player.id).freeActionMinGain);
  }

  /**
   * Parmi les résultats dont l'évaluation dépasse le seuil : le meilleur (Expert), ou un des meilleurs tiré
   * selon la température du niveau ; null si aucun ne dépasse le seuil
   */
  private static pickBest(candidates: StepResult[], player: Player, threshold: number): StepResult | null {
    const options = candidates
      .map(item => ({ value: AIEvaluator.evaluate(item.updatedGame, player.id), item }))
      .filter(o => o.value > threshold);
    return AIBehavior.pickWithNoise(options, AIBehavior.temperature(player));
  }

  /**
   * Tous les déplacements d'une case des sondes du joueur, avec le pas de sonde du joueur humain
   * (InteractionChoices.moveProbe : déplacements gratuits de `moving`, puis énergie).
   */
  private static probeMoveOptions(game: Game, player: Player, moving?: Extract<InteractionState, { type: 'MOVING_PROBE' }>): StepResult[] {
    const freeMovements = moving?.count ?? 0;
    const options: StepResult[] = [];
    const solarSystem = game.board.solarSystem;
    const rotationState = createRotationState(solarSystem.rotationAngleLevel1, solarSystem.rotationAngleLevel2, solarSystem.rotationAngleLevel3);

    for (const probe of player.probes) {
      // Les capsules (spécimens Mascamites) se déplacent comme les sondes, vers leur destination
      if ((probe.state !== ProbeState.IN_SOLAR_SYSTEM && probe.state !== ProbeState.CAPSULE) || !probe.solarPosition) continue;
      if (!ProbeSystem.canMoveProbe(game, player.id, probe.id, freeMovements).canMove) continue;

      const absSector = getAbsoluteSectorForProbe(probe.solarPosition, rotationState);
      // Cases voisines existantes (le disque E est hors du système solaire)
      const destinations = calculateReachableCells(probe.solarPosition.disk, absSector, 2, rotationState, true, undefined, solarSystem.extraCelestialObjects);
      getAdjacentCells(probe.solarPosition.disk, absSector)
        .filter(adj => destinations.has(`${adj.disk}${adj.sector}`))
        .forEach(adj => {
          const sequenceId = moving?.sequenceId || `ai-move-${uniqueId()}`;
          const res = InteractionChoices.moveProbe(game, player.id, moving, probe.id, adj.disk, adj.sector, sequenceId);
          // Un déplacement refusé par le moteur n'est pas une option
          if (!res.error) {
            const next = res.nextInteraction ? [res.nextInteraction] : [];
            options.push(this.resolvePending(res.updatedGame, player, res.historyEntries, [...next, ...res.newPendingInteractions], sequenceId));
          }
        });
    }
    return options;
  }

  /**
   * Action gratuite de l'agence (extension), avec l'opération du joueur humain (AgencySystem.applyAction) : une option
   * par paramètre possible (carte de la main et de la rangée, technologie empruntée ou posée)
   */
  private static agencyActionOptions(game: Game, player: Player): StepResult[] {
    if (!AgencySystem.canUseAction(game, player.id).canUse) return [];
    const paramsList: AgencyActionParams[] = (() => {
      switch (AgencySystem.actionChoice(game, player)) {
        case 'swap': return CardSystem.getHandCards(player).flatMap(hand => game.decks.cardRow.map(row => ({ handCardId: hand.id, rowCardId: row.id })));
        case 'borrow': return AgencySystem.borrowableTechs(game, player).map(tech => ({ techId: tech.id }));
        case 'park': return AgencySystem.parkableTechs(player).map(tech => ({ techId: tech.id }));
        default: return [{}];
      }
    })();
    return paramsList.flatMap(params => {
      // Paramètres tirés des choix permis : l'action est acceptée
      const res = AgencySystem.applyAction(game, player.id, params);
      const sequenceId = res.historyEntries[0]?.sequenceId ?? `ai-agency-${uniqueId()}`;
      return [this.resolvePending(res.updatedGame, player, res.historyEntries, res.newPendingInteractions, sequenceId)];
    });
  }

  /**
   * Mission de l'agence (extension) : un emplacement Récompense déclenché est recouvert dès que possible, comme un cercle
   * de mission déclenché (même opération que le joueur humain) ; un robot stratégique choisit le plus rentable
   */
  private static tryClaimAgencySlot(game: Game, player: Player): StepResult | null {
    const options = AgencySystem.claimableSlots(game, player.id).map(slot => {
      const res = AgencySystem.claimRewardSlot(game, player.id, slot.key);
      return this.resolvePending(res.updatedGame, player, res.historyEntries, res.newPendingInteractions, res.historyEntries[0].sequenceId!);
    });
    if (!AIBehavior.isStrategic(player)) return options[0] ?? null;
    return this.pickBest(options, player, -Infinity);
  }

  /** Déchiffrement d'un jeton Glyphe (Glyphides) : chaque symbole du joueur sur chaque emplacement permis */
  private static decipherOptions(game: Game, player: Player): StepResult[] {
    const state = glyphState(game);
    if (!state) return [];
    return [...new Set(player.glyphs)].flatMap(symbol => state.translation.flatMap((_slot, slotIndex) => {
      const res = SpeciesSystem.decipherGlyph(game, player.id, symbol, slotIndex);
      if (res.error) return [];
      return [this.resolvePending(res.updatedGame, player, res.historyEntries, res.newPendingInteractions, res.historyEntries[0].sequenceId!)];
    }));
  }

  /** Préparation d'une carte de la main avec le jeton Futurespan (extension) */
  private static prepareCardOptions(game: Game, player: Player): StepResult[] {
    return CardSystem.getHandCards(player).flatMap(card => {
      const res = AgencySystem.prepareCard(game, player.id, card.id);
      return res.error ? [] : [{ updatedGame: res.updatedGame, historyEntries: res.historyEntries }];
    });
  }

  /** Achat d'une carte de la rangée ou de la pioche avec 3 Médias */
  private static buyCardOptions(game: Game, player: Player): StepResult[] {
    if (!CardSystem.canBuyCard(player).canBuy) return [];
    const choices: (Card | undefined)[] = [...game.decks.cardRow, undefined];
    return choices.flatMap(card => {
      const res = this.buyCard(game, player, card?.id);
      return res ? [res] : [];
    });
  }

  /** Achat d'une carte (rangée, ou pioche sans `cardId`) : le choix du joueur humain sur l'interaction ACQUIRING_CARD */
  private static buyCard(game: Game, player: Player, cardId?: string): StepResult | null {
    const sequenceId = `ai-buy-${uniqueId()}`;
    const res = InteractionChoices.acquireCard(game, player.id, { type: 'ACQUIRING_CARD', count: 1, sequenceId }, cardId);
    if (res.error) return null;
    return this.resolvePending(res.updatedGame, player, res.historyEntries, res.newPendingInteractions, sequenceId);
  }

  /**
   * Défausse d'une carte de la main pour son action gratuite, avec l'opération du joueur humain
   * (CardSystem.discardFromHandForFreeAction). Le déplacement gagné est simulé case par case.
   */
  private static discardForFreeActionOptions(game: Game, player: Player, cardIds?: string[]): StepResult[] {
    const options: StepResult[] = [];
    for (const card of CardSystem.getHandCards(player).filter(c => !cardIds || cardIds.includes(c.id))) {
      const res = CardSystem.discardFromHandForFreeAction(game, player.id, card.id);
      if (res.error) continue;
      const sequenceId = res.historyEntries[0].sequenceId!;
      const moving = res.newPendingInteractions.find((i): i is Extract<InteractionState, { type: 'MOVING_PROBE' }> => i.type === 'MOVING_PROBE');
      const moves = moving ? this.probeMoveOptions(res.updatedGame, requirePlayer(res.updatedGame, player.id), { ...moving, sequenceId }) : [];
      if (moves.length === 0) {
        options.push(this.resolvePending(res.updatedGame, player, res.historyEntries, res.newPendingInteractions, sequenceId));
        continue;
      }
      const others = res.newPendingInteractions.filter(i => i !== moving);
      moves.forEach(move => {
        const after = this.resolvePending(move.updatedGame, player, [...res.historyEntries, ...move.historyEntries], others, sequenceId);
        options.push({ ...after, humanInteractions: [...(move.humanInteractions || []), ...(after.humanInteractions || [])] });
      });
    }
    return options;
  }

  /** Rapproche une capsule (spécimen Mascamite) de la Terre d'une case, en payant l'énergie. Renvoie null si aucune ne progresse. */
  private static tryMoveCapsuleHome(game: Game, player: Player): StepResult | null {
    const solarSystem = game.board.solarSystem;
    const rotationState = createRotationState(solarSystem.rotationAngleLevel1, solarSystem.rotationAngleLevel2, solarSystem.rotationAngleLevel3);
    const extraObjects = solarSystem.extraCelestialObjects || [];
    const distanceHome = (disk: DiskName, sector: SectorNumber) => AIEvaluator.distanceToPlanet(disk, sector, rotationState, extraObjects, 'earth');

    for (const capsule of player.probes.filter(p => p.state === ProbeState.CAPSULE && p.solarPosition)) {
      if (!ProbeSystem.canMoveProbe(game, player.id, capsule.id, 0).canMove) continue;
      const absSector = getAbsoluteSectorForProbe(capsule.solarPosition, rotationState);
      const current = distanceHome(capsule.solarPosition.disk, absSector);
      if (current === 0) continue;
      const cells = calculateReachableCells(capsule.solarPosition.disk, absSector, 2, rotationState, true, undefined, extraObjects);
      const best = getAdjacentCells(capsule.solarPosition.disk, absSector)
        .filter(adj => cells.has(`${adj.disk}${adj.sector}`))
        .map(adj => ({ adj, distance: distanceHome(adj.disk, adj.sector) }))
        .sort((a, b) => a.distance - b.distance)[0];
      if (best && best.distance < current) {
        const sequenceId = `ai-capsule-${uniqueId()}`;
        const res = InteractionChoices.moveProbe(game, player.id, undefined, capsule.id, best.adj.disk, best.adj.sector, sequenceId);
        // Déplacement refusé par le moteur : capsule suivante
        if (!res.error) return this.resolvePending(res.updatedGame, player, res.historyEntries, res.newPendingInteractions, sequenceId);
      }
    }
    return null;
  }

  /**
   * Validation d'un objectif de mission (même règle que le joueur humain, via InteractionResolver) :
   * objectifs GAIN_ON_… signalés réalisables par le moteur, puis missions conditionnelles GAIN_IF_… remplies
   * (`kind` : seulement les uns ou les autres). Un robot stratégique choisit l'objectif le plus rentable.
   */
  private static tryClaimMission(game: Game, player: Player, always = false, kind?: MissionClaimKind): StepResult | null {
    if (!player.missions || (!always && random() >= 0.4)) return null;
    const options = this.missionClaimOptions(game, player, kind);
    if (!AIBehavior.isStrategic(player)) return options[0] ?? null;
    return this.pickBest(options, player, -Infinity);
  }

  /**
   * Objectifs de mission que le robot peut valider maintenant, chacun simulé (interactions de la récompense résolues
   * par l'IA) : cercles déclenchés réalisables d'abord (en valider un efface les autres du même déclencheur)
   */
  private static missionClaimOptions(game: Game, player: Player, kind?: MissionClaimKind): StepResult[] {
    const candidates = player.missions
      .filter(mission => !mission.completed)
      .flatMap(mission => mission.requirements
        .filter(req => req.id && !mission.completedRequirementIds.includes(req.id))
        .map(req => ({ missionId: mission.id, requirementId: req.id!, fulfillable: mission.fulfillableRequirementIds.includes(req.id!), conditional: req.type.startsWith('GAIN_IF_') }))
        .filter(c => (kind !== 'conditional' && c.fulfillable) || (kind !== 'triggered' && c.conditional && !c.fulfillable)))
      .sort((a, b) => Number(b.fulfillable) - Number(a.fulfillable));

    const options: StepResult[] = [];
    for (const candidate of candidates) {
      const sequenceId = `ai-mission-${uniqueId()}`;
      const res = InteractionResolver.resolve(game, player.id, { type: 'CLAIMING_MISSION_REQUIREMENT', missionId: candidate.missionId, requirementId: candidate.requirementId, sequenceId });
      if (res.error || res.updatedGame === game) continue;
      // Les interactions déclenchées sont résolues par l'IA (et non confiées à l'interface du joueur humain)
      options.push(this.resolvePending(res.updatedGame, player, res.historyEntries, res.newInteractions, sequenceId));
    }
    return options;
  }

  private static tryTransferData(game: Game, player: Player, always = false): StepResult | null {
    if (player.data <= 0 || (!always && random() >= 0.4)) return null;

    // Une case de réservation sans carte en main perd son bonus : le robot attend d'avoir une carte,
    // sauf si sa réserve de données est pleine (une donnée gagnée serait perdue)
    const wastesReservation = (id: string) => player.dataComputer.slots[id]!.bonus === 'reservation'
      && CardSystem.getHandCards(player).length === 0 && player.data < GAME_CONSTANTS.MAX_DATA;
    const slotId = Object.keys(player.dataComputer.slots).find(id => ComputerSystem.canFillSlot(player, id) && !wastesReservation(id));
    if (!slotId) return null;

    // Mêmes gains et interactions que pour le joueur humain (réservation, carte au choix)
    const sequenceId = `ai-computer-${uniqueId()}`;
    const res = ComputerSystem.transferData(game, player.id, slotId, sequenceId);
    return this.resolvePending(res.updatedGame, player, res.historyEntries, res.newPendingInteractions, sequenceId);
  }

  private static tryBuyCard(game: Game, player: Player): StepResult | null {
    if (!CardSystem.canBuyCard(player).canBuy || random() >= 0.1) return null;
    const row = game.decks.cardRow;
    if (row.length === 0) return null;

    return this.buyCard(game, player, row[Math.floor(random() * row.length)].id);
  }

  private static tryDiscardForFreeAction(game: Game, player: Player): StepResult | null {
    const hand = CardSystem.getHandCards(player);
    if (hand.length === 0 || random() >= 0.1) return null;

    // La carte la moins utile à garder (trop chère pour la prochaine manche, ou la moins puissante),
    // parmi celles dont l'action gratuite est utilisable
    const card = hand
      .filter(c => CardSystem.canDiscardFreeAction(game, player.id, c.freeAction).canDiscard)
      .sort((a, b) => AIBehavior.cardKeepValue(player, a) - AIBehavior.cardKeepValue(player, b))[0];
    if (!card) return null;

    // Même opération que le joueur humain ; le déplacement gagné est joué par AIController (MOVING_PROBE)
    const res = CardSystem.discardFromHandForFreeAction(game, player.id, card.id);
    return this.resolvePending(res.updatedGame, player, res.historyEntries, res.newPendingInteractions, res.historyEntries[0].sequenceId!);
  }
}
