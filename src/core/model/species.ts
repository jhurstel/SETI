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
