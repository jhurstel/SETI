/** Extension « Agences spatiales » : option de la partie et constantes de sa mise en place (core : sans dépendance vers les règles) */
import type { Game } from './types';

/** La partie se joue avec l'extension « Agences spatiales » */
export function isExpansion(game: Pick<Game, 'options'>): boolean {
  return game.options?.expansion === true;
}

/** Mise en place avec l'extension (livret, « Jouer avec les agences ») */
export const EXPANSION_SETUP = {
  /** Partie en 4 manches, numérotées 1 à 4 (piles de fin de manche pour les manches 1 à 3) */
  ROUNDS: 4,
  /** Cartes du paquet principal distribuées à chaque joueur */
  HAND_SIZE: 4,
  /** Agences proposées à chaque joueur (il en garde 1) */
  AGENCIES_OFFERED: 2,
  /** Cartes Démarrage rapide proposées (il en garde 2) */
  QUICK_STARTS_OFFERED: 3,
  QUICK_STARTS_KEPT: 2,
  /** Cartes Démarrage rapide révélées pour les marqueurs neutres, à 2 joueurs */
  NEUTRAL_QUICK_STARTS: 4,
} as const;

/** Jetons Signal utilisables pendant une même action Scanner (la rangée n'a que 2 cartes de plus avant d'être réapprovisionnée) */
export const MAX_SIGNAL_TOKENS_PER_SCAN = 2;

/** Propriétaire des marqueurs neutres (signaux, orbiteurs, traces) */
export const NEUTRAL_ID = 'neutral';

/** Marqueurs neutres au plus dans un même secteur (ajustement à 2 joueurs) */
export const MAX_NEUTRAL_SIGNALS = 2;
