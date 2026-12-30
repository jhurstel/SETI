import React, { lazy, Suspense } from 'react';
import { GamePhase, Player } from '../../core/types';
import type { ChoiceModalsProps } from './choiceModalProps';

// Fenêtres de l'extension Agences spatiales : chargées seulement quand une partie les demande
const SetupChoiceModal = lazy(() => import('../modals/SetupChoiceModal').then(m => ({ default: m.SetupChoiceModal })));
const ExpansionChoiceModals = lazy(() => import('./ExpansionChoiceModals').then(m => ({ default: m.ExpansionChoiceModals })));

/** Fenêtres propres à l'extension Agences spatiales ; rien dans une partie du jeu de base */
export const ExpansionModals: React.FC<ChoiceModalsProps & { player: Player }> = props => {
  const { game, handlers } = props;
  if (!game.options?.expansion) return null;
  const chooser = game.phase === GamePhase.SETUP ? game.players.find(p => p.type === 'human' && p.setupOffer && !p.setupOffer.chosen) : undefined;
  return (
    <Suspense fallback={null}>
      {/* Mise en place : agence et cartes Démarrage rapide (choix secret). Au nom du joueur qui choisit, même quand un
          robot a la main (premier joueur) : tous choisissent en même temps */}
      {chooser && <SetupChoiceModal game={game} player={chooser} onConfirm={(agencyId, quickStartIds) => handlers.run({ type: 'SETUP_CHOICE', agencyId, quickStartIds }, chooser.id)} />}
      {game.phase !== GamePhase.SETUP && <ExpansionChoiceModals {...props} />}
    </Suspense>
  );
};
