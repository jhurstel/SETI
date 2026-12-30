/** Partie : état complet, pioches, historique, validation, décompte final, événements, vérifications de règle */
import type { Board } from './board';
import type { Card } from './cards';
import { ActionType, EventType, GamePhase } from './enums';
import type { InteractionState } from './interactions';
import type { Player } from './player';
import type { Species } from './species';
import type { Agency, QuickStartCard } from './agencies';

export interface GameLogEntry {
  id: string;
  message: string;
  timestamp: number;
  playerId?: string;
  sequenceId?: string;
  /** Nature et manche d'un séparateur (voir HistoryEntry) */
  kind?: HistoryKind;
  round?: number;
  /** Première entrée de l'action principale du tour (barre de progression de l'historique) */
  mainAction?: boolean;
  /** Action principale dont l'entrée est la première (posé par le moteur ; résumé de la partie de l'écran de fin) */
  mainActionType?: ActionType;
  /** Entrée technique d'une commande qui n'a rien écrit (voir HistoryEntry) */
  silent?: boolean;
  /** Annulation stricte : on ne revient jamais avant cette commande (voir HistoryEntry) */
  barrier?: boolean;
  previousState?: Game;
}

export interface Decks {
  cards: Card[];
  cardRow: Card[];
  discardPile: Card[];
  roundDecks: { [round: number]: Card[] };
}

export interface Game {
  id: string;
  /** Graine du générateur aléatoire de la partie (core/random.ts), pour la rejouer */
  seed?: number;
  currentRound: number;
  maxRounds: number;
  currentPlayerIndex: number;
  firstPlayerIndex: number;
  phase: GamePhase;
  players: Player[];
  board: Board;
  decks: Decks;
  species: Species[];
  discoveredSpecies: Species[];
  isFirstToPass: boolean;
  isRoundEnd: boolean;
  gameLog: GameLogEntry[];
  neutralMilestonesAvailable: Record<number, number>;
  exertienMilestones?: number[];
  /** Décompte final, renseigné quand la partie passe en FINAL_SCORING */
  finalScores?: FinalScore[];
  isSpeciesDiscovered: boolean;
  /**
   * Plateaux Alien dont les 3 emplacements Découverte se sont remplis pendant le tour en cours (indices, dans l'ordre) :
   * l'espèce reste face cachée jusqu'à la fin du tour, où elle est découverte après les paliers (règles, p. 20)
   */
  pendingDiscoveries?: number[];
  /** Session (session/GameSession) : interaction en cours (absente : aucune) et file des suivantes */
  interaction?: InteractionState;
  pendingInteractions?: InteractionState[];
  /** Fin de tour commencée (paliers à résoudre) : elle reprend quand la file d'interactions est vide */
  endingTurn?: boolean;
  /** État du générateur aléatoire de la partie (core/random.ts), rétabli avant chaque commande */
  rngState?: number;
  /** Jeu local : annulation stricte choisie à la création (une révélation ne s'annule plus) ; absente = libre */
  strictUndo?: boolean;
  /** Options de la partie choisies à la création (absentes : jeu de base) */
  options?: GameOptions;
  /** Matériel de l'extension (partie avec l'option) : agences (figées, partagées) et pioche des cartes Démarrage rapide */
  expansion?: ExpansionMaterial;
}

/** Matériel de l'extension « Agences spatiales » gardé dans la partie */
export interface ExpansionMaterial {
  agencies: Agency[];
  /** Cartes Démarrage rapide pas encore distribuées (face cachée) */
  quickStarts: QuickStartCard[];
  /** Toutes les cartes Démarrage rapide (pour retrouver celles distribuées) */
  quickStartCatalog: QuickStartCard[];
}

/** Options d'une partie, fixées à la création */
export interface GameOptions {
  /** Extension « Agences spatiales » : 4 manches, agences, cartes Démarrage rapide, jetons Signal, espèces de l'extension */
  expansion?: boolean;
}

/**
 * Nature d'une ligne d'historique qui n'est pas une action (lue par core/historyKind) : début de tour, de manche, fin de
 * manche, décompte final, autre séparateur (`note`), découverte d'une espèce
 */
export type HistoryKind = 'turn' | 'round' | 'roundEnd' | 'finalScoring' | 'note' | 'discovery';

export interface HistoryEntry {
  id?: string;
  message: string;
  kind?: HistoryKind;
  /** Manche ouverte par un séparateur `round` */
  round?: number;
  playerId: string;
  previousState?: Game;
  previousInteractionState?: InteractionState;
  previousPendingInteractions?: InteractionState[];
  timestamp?: number;
  sequenceId?: string;
  /** Première entrée de l'action principale du tour (barre de progression de l'historique) */
  mainAction?: boolean;
  /** Action principale dont l'entrée est la première (posé par le moteur ; résumé de la partie de l'écran de fin) */
  mainActionType?: ActionType;
  /** Entrée technique d'une commande qui n'a rien écrit (ouverture d'un achat…) : non affichée, point d'annulation */
  silent?: boolean;
  /** Annulation stricte : la commande a révélé une information cachée, on ne revient jamais avant elle */
  barrier?: boolean;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
}

export interface ValidationError {
  code: string;
  message: string;
  field?: string;
}

export interface ValidationWarning {
  code: string;
  message: string;
}

export interface ScoreCategories {
  missionEndGame: number;
  objectiveTiles: number;
  speciesBonuses: number;
  /** Cartes Exertiens jouées dont la condition de fin de partie est remplie */
  exertienCards: number;
  /** Somme des catégories (avant la pénalité de danger) */
  total: number;
}

/** Carte Exertien révélée au décompte final. */
export interface RevealedExertienCard {
  name: string;
  danger: number;
  points: number;
  conditionMet: boolean;
}

/** Décompte final d'un joueur, calculé une fois à la fin de la partie. */
export interface FinalScore {
  playerId: string;
  /** Score avant le décompte final */
  baseScore: number;
  categories: ScoreCategories;
  revealedExertienCards: RevealedExertienCard[];
  /** Danger total : cartes Exertiens jouées + marqueurs sur la piste Exertiens */
  danger: number;
  /** PV perdus (10 % arrondi à l'inférieur pour le joueur le plus exposé, 0 sinon) */
  dangerPenalty: number;
  finalScore: number;
  /** Détail des calculs, une ligne par élément (affiché dans l'écran de fin) */
  details?: ScoreDetails;
}

/** Détail du décompte final par catégorie */
export interface ScoreDetails {
  objectiveTiles: string[];
  missionEndGame: string[];
  speciesBonuses: string[];
  danger: string[];
}

export interface GameEvent {
  type: EventType;
  timestamp: number;
  data: unknown;
}

/**
 * Résultat d'une vérification de règle (`canLaunch`, `canScan`…) : un refus donne toujours sa raison,
 * une autorisation peut porter un avertissement et des informations en plus (coût…).
 */
export type RuleCheck<K extends string, Extra = object> =
  | ({ [P in K]: true } & { reason?: string } & Extra)
  | ({ [P in K]: false } & { reason: string } & Partial<Extra>);
