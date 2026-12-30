import React from 'react';
import { SignalIcon } from '../components/GameIcons';
import { AcquireCardModal } from '../modals/AcquireCardModal';
import { useSpeciesMask } from '../speciesMask';
import type { ChoiceModalsProps } from './choiceModalProps';

/** Mobile : prise d'une carte de la rangée ou d'une carte Alien dans une fenêtre centrale, au lieu du panneau */
export const MobileCardModals: React.FC<ChoiceModalsProps> = ({ game, interactionState, handlers }) => {
  const mask = useSpeciesMask();
  return (
    <>
      {/* Mobile : carte à prendre dans la rangée principale ou sa pioche */}
      {interactionState.type === 'ACQUIRING_CARD' && (
        <AcquireCardModal
          title={`Prenez ${interactionState.count > 1 ? `${interactionState.count} cartes` : 'une carte'}`}
          subtitle="Une carte de la rangée principale ou la première de la pioche."
          cards={game.decks.cardRow}
          deckCount={game.decks.cards.length}
          highlightedAttribute={interactionState.triggerFreeAction ? 'freeAction' : 'scan'}
          onConfirm={handlers.handleCardRowClick}
        />
      )}

      {/* Mobile : carte de la rangée dont le secteur reçoit un signal (scan, bonus de signal de la rangée) */}
      {interactionState.type === 'SELECTING_SCAN_CARD' && (
        <AcquireCardModal
          title="Signal d'une carte de la rangée"
          subtitle="La carte est défaussée et le secteur de sa couleur reçoit le signal."
          cards={game.decks.cardRow}
          highlightedAttribute="scan"
          confirmLabel="Marquer"
          confirmIcon={<SignalIcon badge="card" size={22} />}
          onConfirm={handlers.handleCardRowClick}
        />
      )}

      {/* Mobile : carte Alien à prendre dans la rangée de l'espèce ou sa pioche */}
      {interactionState.type === 'ACQUIRING_ALIEN_CARD' && (() => {
        const species = game.species.find(s => s.id === interactionState.speciesId);
        if (!species) return null;
        // Tutoriel : l'espèce masquée n'est pas nommée
        const masked = mask.species.includes(species.name);
        return (
          <AcquireCardModal
            title={`Prenez ${interactionState.count > 1 ? `${interactionState.count} cartes` : 'une carte'} ${masked ? 'Alien' : species.name}`}
            subtitle="Une carte face visible de l'espèce ou la première de sa pioche."
            cards={species.cardRow ?? []}
            deckCount={species.cards.length}
            species={masked ? undefined : species.name}
            onConfirm={cardId => handlers.handleSpeciesCardClick(species.id, cardId ?? 'deck')}
          />
        );
      })()}
    </>
  );
};
