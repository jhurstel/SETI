/** Extension « Agences spatiales » : agences, cartes Démarrage rapide, mise en place */
import type { Bonus } from './cards';
import type { LifeTraceType, RevenueType, SectorType } from './enums';

/** Effet codé d'une agence (colonnes `Code passif` et `Code action` du CSV) : type et paramètres */
export interface AgencyEffect {
  type: string;
  params: string[];
}

/** Agence (public/agencies/agencies_ext1.csv) : figée et partagée entre les copies de la partie */
export interface Agency {
  /** Identifiant (`agency-<numéro>`) */
  id: string;
  /** Numéro de la carte (1 à 11) */
  number: number;
  name: string;
  /** Texte d'ambiance */
  flavor: string;
  /** Ressources de départ */
  start: Bonus;
  /** Réservations de revenus à la mise en place */
  reservations: number;
  /** Revenus de l'agence (début des manches 3, 4 et 5) */
  revenue: Bonus;
  /** Texte de la capacité passive et de l'action gratuite (affichés) */
  passiveText: string;
  actionText: string;
  passive: AgencyEffect[];
  /** Action gratuite une fois par manche (absente : Xenolab) */
  action?: AgencyEffect;
}

/** Tuiles Xenolab : coût réduit d'une action principale, réactivée par une trace de vie de sa couleur */
export type XenolabTile = 'launch' | 'scan' | 'research';

/** État de l'agence d'un joueur */
export interface AgencyState {
  id: string;
  /** Action gratuite de la manche déjà utilisée */
  actionUsed: boolean;
  /** Emplacements Récompense marqués (Helion Assembly, Cosmos Strategy Group) */
  rewardSlots?: string[];
  /**
   * Emplacements Récompense déclenchés, pas encore recouverts (mission déclenchable de l'agence) : `trigger` regroupe ceux
   * d'un même déclencheur (carte noire : les trois couleurs), dont un seul peut être recouvert (FAQ Q28)
   */
  triggeredSlots?: { key: string; trigger: string }[];
  /** Tuiles Xenolab sur leur face active */
  xenolabActive?: XenolabTile[];
  /** Jeton Futurespan : sa case sur la piste de score (absent : en réserve) et la carte préparée */
  futurespan?: { position?: number; card?: import('./cards').Card };
  /** Technologie empruntée pour le tour (Turing Systems) */
  borrowedTechId?: string;
  /** Technologies posées à côté du plateau (Helion Assembly) : comptées comme acquises, sans leur capacité */
  parkedTechIds?: string[];
  /** Action gratuite de la carte jouée en action principale ce tour (Sentinel Probe Network) */
  playedThisTurn?: string;
}

/** Moitié haute d'une carte Démarrage rapide : posée sans récompense (en couleur neutre à 2 joueurs) */
export interface QuickStartTop {
  signals?: { sector: SectorType; amount: number };
  orbiter?: string;
  lifeTrace?: LifeTraceType;
}

/** Carte Démarrage rapide (public/cards/early_start_ext1.csv) */
export interface QuickStartCard {
  id: string;
  /** Texte de la carte (colonne Nom) */
  name: string;
  top: QuickStartTop;
  /** Moitié basse : ressources, PV */
  bottom: Bonus;
  /** « Augmentez vos revenus de 1 … grâce à cette carte » : la carte est glissée sous les revenus */
  revenueTuck?: RevenueType;
}

/** Proposition et choix de mise en place d'un joueur (cachés aux autres jusqu'à ce que tous aient choisi) */
export interface SetupOffer {
  agencyIds: string[];
  quickStartIds: string[];
  /** Choix fait */
  chosen?: { agencyId: string; quickStartIds: string[] };
}

/** Paramètres de l'action gratuite d'une agence (selon l'agence : carte de la main et de la rangée, technologie) */
export interface AgencyActionParams {
  handCardId?: string;
  rowCardId?: string;
  techId?: string;
}
