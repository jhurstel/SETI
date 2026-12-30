import { Game, InteractionState } from '../../core/types';
import type { choiceHandlers } from './choiceHandlers';
import type { HandlerContext } from './handlerContext';
import type { handHandlers } from './handHandlers';
import type { planetHandlers } from './planetHandlers';

/** Ce dont les fenêtres de choix ont besoin : la partie, l'interaction en cours, et de quoi y répondre */
export interface ChoiceModalsProps {
  game: Game;
  interactionState: InteractionState;
  handlers: Pick<HandlerContext, 'run' | 'choose'>
    & Pick<ReturnType<typeof handHandlers>, 'handleCardClick' | 'handleConfirmReservation' | 'handleConfirmDiscard' | 'handleConfirmTrade'>
    & Pick<ReturnType<typeof choiceHandlers>, 'handleMenuChoice' | 'handleCentaurienRewardClick' | 'handleExertienCardChoice' | 'handleCardRowClick' | 'handleSpeciesCardClick' | 'handleMissionRequirementChoice'>
    & Pick<ReturnType<typeof planetHandlers>, 'handleMascamiteClick'>;
}
