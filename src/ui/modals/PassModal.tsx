import React, { useState } from 'react';
import { Card } from '../../core/types';
import { Tooltip } from '../Tooltip';
import { ChoiceCardTile, ChoiceCardTooltip } from './CardPickModal';
import { ChoiceModal, ChoiceFooterButton, RefuseOrConfirmButton } from './ChoiceModal';
import { useCloseTooltipOnClick } from '../hooks/useCloseTooltipOnClick';

interface PassModalProps {
  visible: boolean;
  cards: Card[];
  onConfirm: (selectedCardId: string) => void;
  currentRound: number;
  /** Titre et bouton personnalisés (ex: réservation de carte) ; par défaut, choix de fin de manche */
  title?: string;
  subtitle?: string;
  confirmLabel?: string;
  /** Symbole du bouton de validation (réserver, défausser…) */
  confirmIcon?: React.ReactNode;
  /** Attribut mis en surbrillance, comme sur le plateau joueur (revenu pour une réservation) */
  highlightedAttribute?: 'revenue' | 'scan' | 'freeAction';
  /** Choix facultatif : renoncer (bouton à bascule, cercle barré tant qu'aucune carte n'est choisie) */
  onRefuse?: () => void;
  refuseLabel?: string;
  /** Raison pour laquelle une carte ne peut pas être choisie (estompée) ; undefined si elle le peut */
  disabledReason?: (card: Card) => string | undefined;
}

/**
 * Une seule carte à choisir, dans une fenêtre centrale (fin de manche, réservation, actions d'agence) : clic sur une carte =
 * sélection, bouton de pied = validation ; choix facultatif (`onRefuse`) : un seul bouton, qui bascule entre le renoncement
 * et la validation
 */
export const PassModal: React.FC<PassModalProps> = ({ visible, cards, onConfirm, currentRound, title, subtitle, confirmLabel, confirmIcon, highlightedAttribute = 'freeAction', onRefuse, refuseLabel, disabledReason }) => {
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [activeTooltip, setActiveTooltip] = useState<ChoiceCardTooltip | null>(null);
  useCloseTooltipOnClick(() => setActiveTooltip(null));

  if (!visible) return null;

  const confirm = () => {
    if (selectedCardId) {
      onConfirm(selectedCardId);
      setSelectedCardId(null);
    }
  };

  return (
    <>
      <ChoiceModal
        title={title ?? `Fin de manche ${currentRound} : choisissez une carte`}
        subtitle={subtitle}
        footer={onRefuse
          ? <RefuseOrConfirmButton chosen={!!selectedCardId} refuseLabel={refuseLabel ?? 'Annuler'} onRefuse={() => { setSelectedCardId(null); onRefuse(); }}
              confirmLabel={confirmLabel ?? 'Choisir'} confirmIcon={confirmIcon} onConfirm={confirm} />
          : <ChoiceFooterButton onClick={confirm} disabled={!selectedCardId} icon={confirmIcon}>{confirmLabel ?? 'Confirmer et passer'}</ChoiceFooterButton>}
        wide
      >
          {cards.map(card => (
            <ChoiceCardTile
              key={card.id}
              card={card}
              selected={selectedCardId === card.id}
              highlightedAttribute={highlightedAttribute}
              onClick={() => setSelectedCardId(selectedCardId === card.id && onRefuse ? null : card.id)}
              onHover={setActiveTooltip}
              disabledReason={disabledReason?.(card)}
            />
          ))}
      </ChoiceModal>
      {activeTooltip && (
        <Tooltip content={activeTooltip.content} targetRect={activeTooltip.rect} avoid={activeTooltip.avoid} />
      )}
    </>
  );
};
