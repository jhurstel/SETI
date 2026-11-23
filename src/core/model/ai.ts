/** Robots : décision d'action principale et niveaux */
import type { Technology } from './board';
import { ActionType } from './enums';

export type AIDecision =
  // xenolab : coût réduit d'une tuile Xenolab (extension) ; prepared : carte préparée par Futurespan, jouée gratuitement
  | { action: ActionType.RESEARCH_TECH; data: { tech: Technology; xenolab?: boolean } }
  | { action: ActionType.PLAY_CARD; data: { cardId: string; prepared?: boolean } }
  | { action: ActionType.ORBIT | ActionType.LAND; data: { probeId: string; planetId: string } }
  | { action: ActionType.PASS; data: { cardsToKeep: string[] } }
  | { action: ActionType.LAUNCH_PROBE | ActionType.SCAN_SECTOR; data?: { xenolab?: boolean } }
  | { action: ActionType.ANALYZE_DATA; data?: undefined };

/**
 * Niveaux des robots. PASS : niveau des tests (actions gratuites au hasard, puis passe) ;
 * IDLE : adversaire passif du tutoriel (passe aussitôt, sans hasard), jamais proposé pour une partie.
 */
export type AIDifficulty = 'PASS' | 'IDLE' | 'EASY' | 'MEDIUM' | 'EXPERT';
