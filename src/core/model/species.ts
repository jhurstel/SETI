/** Espèces Alien et leurs jetons (anomalies, messages Centauriens, spécimens Mascamites) */
import type { Planet, Sector } from './board';
import type { Bonus, Card } from './cards';
import { GlyphSymbol, LifeTraceType } from './enums';

export interface Species {
  id: string;
  name: string;
  description: string;
  fixedSlots: {
    redlifetrace: Bonus[],
    yellowlifetrace: Bonus[],
    bluelifetrace: Bonus[],
  };
  infiniteSlots: {
    redlifetrace: Bonus,
    yellowlifetrace: Bonus,
    bluelifetrace: Bonus,
  };
  cards: Card[];
  cardRow: Card[];
  discovered: boolean;
  sector?: Sector;
  planet?: Planet;
  anomalie?: AnomalieToken[];
  message?: CentaurienToken[];
  specimen?: MascamitesToken[];
  /** Glyphides : jetons Glyphe posés et plateau Traduction (à la découverte) */
  glyphs?: GlyphState;
  /** Amibe : organites posés sur le plateau des organites (à la découverte) */
  amoeba?: AmoebaState;
  /** Arkhos : paquet Exploration, sa défausse et les cartes mises de côté */
  arkhos?: ArkhosState;
}

export interface AnomalieToken {
  color: LifeTraceType;
  head: Bonus;
  tail: Bonus;
}

export interface CentaurienToken {
  bonus: Bonus;
  isAvailable: boolean;
  /** Joueur qui a choisi cette tuile Message */
  claimedBy?: string;
}

export interface MascamitesToken {
  bonus: Bonus;
}

/** Organite de l'Amibe : jeton face visible, avec son bonus */
export interface Organelle {
  id: string;
  bonus: Bonus;
}

/**
 * Plateau des organites de l'Amibe : 9 emplacements, 0 à 5 sur le cercle extérieur (sens horaire en partant du haut),
 * 6 à 8 sur le cercle intérieur ; null = emplacement vide
 */
export interface AmoebaState {
  slots: (Organelle | null)[];
}

/** Carte Exploration d'Arkhos : récompense d'exploration mineure et majeure (figée, partagée entre les copies) */
export interface ExplorationCard {
  id: string;
  minor: Bonus;
  major: Bonus;
}

/**
 * Paquet Exploration d'Arkhos : paquet face cachée (ordre secret), défausse face visible (dernière révélée en fin de
 * liste), cartes mises de côté (cachées, hors du jeu jusqu'au remélange). Avant la découverte, les 9 cartes sont de côté.
 */
export interface ArkhosState {
  deck: ExplorationCard[];
  discard: ExplorationCard[];
  aside: ExplorationCard[];
}

/** Jetons Glyphe des Glyphides : pile face cachée, jetons posés sur le plateau de jeu, plateau Traduction */
export interface GlyphState {
  /** Pile face cachée (ordre secret) */
  pile: GlyphSymbol[];
  /** Jeton posé sur un secteur (identifiant du secteur) */
  onSectors: Record<string, GlyphSymbol>;
  /** Jeton posé à côté d'une planète (identifiant de la planète, hors Terre) */
  onPlanets: Record<string, GlyphSymbol>;
  /** Jeton posé sur une pile de technologies (« exploration-1 ») */
  onTechStacks: Record<string, GlyphSymbol>;
  /** Jetons du plateau de l'espèce : emplacement du bas et emplacement infini de chaque couleur */
  onBoard: { bottom: Partial<Record<LifeTraceType, GlyphSymbol>>; infinite: Partial<Record<LifeTraceType, GlyphSymbol>> };
  /** Plateau Traduction : 4 emplacements en bas (0 à 3), 3 en haut (4 à 6), chacun avec sa ressource */
  translation: { reward: Bonus; glyph?: GlyphSymbol }[];
}
