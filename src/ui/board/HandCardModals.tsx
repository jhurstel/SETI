import React from 'react';
import { GAME_CONSTANTS, Player } from '../../core/types';
import { CardSystem } from '../../systems/CardSystem';
import { ResourceSystem } from '../../systems/ResourceSystem';
import { DiscardCardIcon, ResourceIcon, ResourceIconKind, SignalGainIcon } from '../components/GameIcons';
import { ReservationIcon } from '../components/ObjectiveSymbol';
import { CardPickModal } from '../modals/CardPickModal';
import { PassModal } from '../modals/PassModal';
import type { ChoiceModalsProps } from './choiceModalProps';

/** Symbole de la ressource gagnée par un échange de cartes (bouton « Échanger ») */
const TRADE_GAINS: ResourceIconKind[] = ['credit', 'energy', 'card'];
const tradeGainIcon = (targetGain: string) => {
  const kind = TRADE_GAINS.find(k => k === targetGain.toLowerCase());
  // Carte gagnée par l'échange : rangée ou pioche, au choix
  return kind ? <ResourceIcon kind={kind === 'card' ? 'anyCard' : kind} amount={1} size={22} /> : undefined;
};

/** Choix de cartes du joueur : fin de manche, réservation, défausses, échange */
export const HandCardModals: React.FC<ChoiceModalsProps & { player: Player; onCancelTrade: () => void }> = ({ game, interactionState, handlers, player, onCancelTrade }) => {
  const { choose } = handlers;
  return (
    <>
      {/* Carte de fin de manche, découverte et choisie une fois passé */}
      {interactionState.type === 'CHOOSING_ROUND_CARD' && (
        <PassModal
          visible
          cards={game.decks.roundDecks[interactionState.round] || []}
          onConfirm={(cardId) => choose({ kind: 'CARD', cardId })}
          currentRound={interactionState.round}
          confirmLabel="Choisir"
          confirmIcon={<ResourceIcon kind="anyCard" amount={1} size={22} />}
        />
      )}

      {/* Modale de réservation de carte (mise en place et bonus de réservation) */}
      {interactionState.type === 'RESERVING_CARD' && (
        <PassModal
          visible
          cards={CardSystem.getHandCards(player)}
          onConfirm={(selectedCardId) => handlers.handleConfirmReservation([selectedCardId])}
          currentRound={game.currentRound}
          title={`Réservez une carte${interactionState.count > 1 ? ` (${interactionState.count} réservations restantes)` : ''}`}
          subtitle="La carte réservée est glissée sous votre plateau : vous gagnez aussitôt son revenu, puis à chaque manche."
          confirmLabel="Réserver"
          confirmIcon={<ReservationIcon size={20} />}
          highlightedAttribute="revenue"
        />
      )}

      {/* ET.15 : une des cartes piochées défaussée pour son action gratuite, puis une autre pour son revenu */}
      {interactionState.type === 'DISCARDING_DRAWN_CARD' && (
        <PassModal
          visible
          cards={player.cards.filter(c => interactionState.cardIds.includes(c.id))}
          onConfirm={(cardId) => choose({ kind: 'CARD', cardId })}
          currentRound={game.currentRound}
          title={interactionState.step === 'FREE_ACTION' ? 'Défaussez une carte pour son action gratuite' : 'Défaussez une carte pour son revenu'}
          subtitle={interactionState.step === 'FREE_ACTION'
            ? "Vie Quotidienne : vous gagnez l'action gratuite indiquée dans le coin de la carte."
            : 'Vie Quotidienne : vous gagnez 1 ressource du type de son revenu.'}
          confirmLabel="Défausser"
          confirmIcon={<DiscardCardIcon size={20} />}
          highlightedAttribute={interactionState.step === 'FREE_ACTION' ? 'freeAction' : 'revenue'}
        />
      )}

      {/* Défausse de fin de manche (garder 4 cartes) : action gratuite en surbrillance */}
      {interactionState.type === 'DISCARDING_CARD' && (() => {
        const hand = CardSystem.getHandCards(player);
        const toDiscard = CardSystem.cardsToDiscardAtPass(player);
        return (
          <CardPickModal
            title={`Défaussez ${toDiscard} carte${toDiscard > 1 ? 's' : ''}`}
            subtitle={`Vous ne gardez que ${GAME_CONSTANTS.HAND_SIZE_AFTER_PASS} cartes en main pour la manche suivante.`}
            cards={hand}
            selectedIds={interactionState.selectedCards}
            onToggle={handlers.handleCardClick}
            highlightedAttribute="freeAction"
            status={`Sélectionnées : ${interactionState.selectedCards.length} / ${toDiscard}`}
            confirmLabel="Défausser"
            confirmIcon={<DiscardCardIcon size={20} />}
            canConfirm={interactionState.selectedCards.length === toDiscard}
            onConfirm={handlers.handleConfirmDiscard}
          />
        );
      })()}

      {/* Échange de 2 cartes de la main contre une ressource */}
      {interactionState.type === 'TRADING_CARD' && (
        <CardPickModal
          title={`Échangez ${interactionState.count} cartes contre ${ResourceSystem.formatResource(1, interactionState.targetGain)}`}
          subtitle="Les cartes échangées sont défaussées."
          cards={CardSystem.getHandCards(player)}
          selectedIds={interactionState.selectedCards}
          onToggle={handlers.handleCardClick}
          highlightedAttribute="freeAction"
          status={`Sélectionnées : ${interactionState.selectedCards.length} / ${interactionState.count}`}
          confirmLabel="Échanger"
          confirmIcon={tradeGainIcon(interactionState.targetGain)}
          canConfirm={interactionState.selectedCards.length === interactionState.count}
          onConfirm={handlers.handleConfirmTrade}
          onCancel={onCancelTrade}
        />
      )}

      {/* Défausse pour marquer des signaux : signal en surbrillance */}
      {interactionState.type === 'DISCARDING_FOR_SIGNAL' && (
        <CardPickModal
          title={`Défaussez jusqu'à ${interactionState.count} carte${interactionState.count > 1 ? 's' : ''}`}
          subtitle="Chaque carte défaussée marque un signal dans un secteur de sa couleur."
          cards={CardSystem.getHandCards(player)}
          selectedIds={interactionState.selectedCards}
          onToggle={handlers.handleCardClick}
          highlightedAttribute="scan"
          status={`Sélectionnées : ${interactionState.selectedCards.length} / ${interactionState.count}`}
          confirmLabel="Défausser"
          confirmIcon={<SignalGainIcon badge="discard" size={22} />}
          refuseLabel="Ne pas défausser"
          canConfirm
          onConfirm={handlers.handleConfirmDiscard}
        />
      )}
    </>
  );
};
