import { AgencyActionParams, Choice, DiskName, GlyphSymbol, SectorNumber } from '../core/types';

/** Réponse du joueur à l'interaction en cours : défini avec les interactions (core/model/interactions.ts, INTERACTIONS) */
export type { Choice };

/**
 * Tout ce qu'un joueur peut demander à la partie (GameSession.dispatch) : sérialisable, donc transmissible
 * d'un client à un serveur. Le moteur vérifie qui joue et ce qui est permis.
 */
export type Command =
  // Actions principales
  // `xenolab` : coût réduit d'une tuile Xenolab active (extension)
  | { type: 'LAUNCH_PROBE'; xenolab?: boolean }
  | { type: 'SCAN'; sectorId?: string; xenolab?: boolean }
  | { type: 'ANALYZE' }
  | { type: 'RESEARCH_TECH'; techId?: string; xenolab?: boolean }
  // Carte préparée par Futurespan (extension), jouée gratuitement quand le score atteint le jeton
  | { type: 'PLAY_PREPARED_CARD' }
  | { type: 'ORBIT'; planetId: string }
  | { type: 'LAND'; planetId: string; slotIndex?: number }
  | { type: 'PLAY_CARD'; cardId: string }
  | { type: 'PASS'; cardsToKeep: string[] }
  // Actions gratuites (un pas de sonde à la fois ; avec des déplacements gratuits en cours, ils sont utilisés d'abord)
  | { type: 'MOVE_PROBE'; probeId: string; disk: DiskName; sector: SectorNumber }
  | { type: 'TRADE'; spend: string; gain: string; cardIds?: string[] }
  | { type: 'BUY_CARD' }
  | { type: 'DISCARD_FOR_FREE_ACTION'; cardId: string }
  | { type: 'TRANSFER_DATA'; slotId: string }
  | { type: 'CLAIM_MISSION'; missionId: string; requirementId: string }
  // Extension : action gratuite de l'agence (une fois par manche), préparation d'une carte (Futurespan)
  | { type: 'AGENCY_ACTION'; params?: AgencyActionParams }
  | { type: 'PREPARE_CARD'; cardId: string }
  // Extension : recouvrir un emplacement Récompense déclenché de l'agence (mission de l'agence)
  | { type: 'CLAIM_AGENCY_SLOT'; slot: string }
  // Glyphides : déchiffrer un jeton Glyphe sur un emplacement du plateau Traduction
  | { type: 'DECIPHER_GLYPH'; symbol: GlyphSymbol; slotIndex: number }
  // Interaction en cours
  | { type: 'CHOOSE'; choice: Choice }
  | { type: 'SKIP' }
  // Tour
  | { type: 'END_TURN' }
  // Mise en place de l'extension (tous les joueurs choisissent en même temps, en secret)
  | { type: 'SETUP_CHOICE'; agencyId: string; quickStartIds: string[] };
