import { useState } from 'react';
import { InteractionState } from '../../core/types';
import type { useTutorial } from '../hooks/useTutorial';
import type { MobileSheet } from '../player/MobileBoardTabs';

/**
 * Mobile : plateau du joueur (Exploration, Observation, Informatique, Missions) ouvert par une languette du système
 * solaire, et la fenêtre (`host`) où PlayerBoardUI l'affiche. Une case de l'ordinateur à choisir (ou l'analyse) garde
 * l'Informatique ouverte ; une étape du tutoriel qui décrit l'ordinateur ou les missions ouvre ce plateau, une fois le
 * choix en cours terminé (Télescope Lovell : son scan, carte de la rangée puis secteur, se fait sur le système solaire
 * avant le carré)
 */
export function useMobileSheet(interactionState: InteractionState, tutorial: ReturnType<typeof useTutorial>) {
  const [chosen, setSheet] = useState<MobileSheet | null>(null);
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const target = tutorial.active && !tutorial.finished ? tutorial.step?.target : undefined;
  const described: MobileSheet | null = (target === 'computer' || target === 'missions') && (interactionState.type === 'IDLE' || tutorial.duringChoice) ? target : null;
  const computing = interactionState.type === 'SELECTING_COMPUTER_SLOT' || interactionState.type === 'ANALYZING';
  return {
    sheet: computing ? 'computer' as const : described ?? chosen,
    /** Ouvert d'office : le joueur ne peut pas le refermer */
    forced: computing || described !== null,
    setSheet, host, setHost,
  };
}

export type MobileSheetState = ReturnType<typeof useMobileSheet>;
