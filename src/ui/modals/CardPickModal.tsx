import React, { useEffect, useState } from 'react';
import { Card } from '../../core/types';
import { CardTooltip } from '../components/CardTooltip';
import { CardContent } from '../components/HandCard';
import { Tooltip } from '../Tooltip';
import { ChoiceModal, ChoiceFooterButton, RefuseOrConfirmButton } from './ChoiceModal';
import { useCloseTooltipOnClick } from '../hooks/useCloseTooltipOnClick';

type HighlightedAttribute = 'revenue' | 'scan' | 'freeAction';

/** Carte cliquable d'une fenêtre de choix, dessinée comme sur le plateau joueur */
export const ChoiceCardTile: React.FC<{
  card: Card;
  selected: boolean;
  highlightedAttribute: HighlightedAttribute;
  onClick: () => void;
  onHover: (tooltip: { content: React.ReactNode, rect: DOMRect } | null) => void;
  /** Carte qui ne peut pas être choisie : estompée, sans clic, la raison au-dessus de son infobulle */
  disabledReason?: string;
}> = ({ card, selected, highlightedAttribute, onClick, onHover, disabledReason }) => (
  <div
    onClick={disabledReason ? undefined : onClick}
    data-tap-tooltip
    aria-disabled={!!disabledReason}
    onMouseEnter={(e) => onHover({
      content: disabledReason ? <><div className="seti-choice-card-reason">{disabledReason}</div><CardTooltip card={card} /></> : <CardTooltip card={card} />,
      rect: e.currentTarget.getBoundingClientRect(),
    })}
    onMouseLeave={() => onHover(null)}
    className={`seti-common-card seti-card-wrapper seti-choice-card-tile ${selected ? 'selected' : ''}${disabledReason ? ' disabled' : ''}`}
    style={{
      width: '140px',
      height: '200px',
      padding: '6px',
      backgroundColor: selected ? 'rgba(74, 158, 255, 0.2)' : 'rgba(30, 30, 40, 0.9)',
      border: selected ? '2px solid #4a9eff' : '1px solid #555',
      borderRadius: '8px',
      cursor: 'pointer',
      transition: 'all 0.2s',
      transform: selected ? 'scale(1.05)' : 'scale(1)',
      display: 'flex',
      flexDirection: 'column',
      gap: '2px',
      position: 'relative'
    }}
  >
    <CardContent card={card} highlightedAttribute={highlightedAttribute} />
  </div>
);

interface CardPickModalProps {
  title: string;
  subtitle?: string;
  cards: Card[];
  /** Sélection tenue par l'appelant (état d'interaction) */
  selectedIds: string[];
  onToggle: (cardId: string) => void;
  highlightedAttribute: HighlightedAttribute;
  /** Ligne d'état au-dessus des cartes (ex : « Sélectionnées : 1 / 2 ») */
  status: string;
  confirmLabel: string;
  /** Symbole du bouton de validation (défausser, échanger…) */
  confirmIcon?: React.ReactNode;
  canConfirm: boolean;
  onConfirm: () => void;
  /** Renoncement par la touche Échap (choix facultatif, ex : échange) : pas de bouton, comme les autres fenêtres */
  onCancel?: () => void;
  /** Choix facultatif (« jusqu'à n cartes ») : sans carte sélectionnée, le bouton devient ce renoncement (cercle barré) */
  refuseLabel?: string;
}

/** Choix de plusieurs cartes de la main dans une fenêtre centrale (défausses, échange) */
export const CardPickModal: React.FC<CardPickModalProps> = ({ title, subtitle, cards, selectedIds, onToggle, highlightedAttribute, status, confirmLabel, confirmIcon, canConfirm, onConfirm, onCancel, refuseLabel }) => {
  const [activeTooltip, setActiveTooltip] = useState<{ content: React.ReactNode, rect: DOMRect } | null>(null);
  useCloseTooltipOnClick(() => setActiveTooltip(null));
  useEffect(() => {
    if (!onCancel) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  return (
    <>
      <ChoiceModal
        title={title}
        subtitle={subtitle}
        status={status}
        footer={refuseLabel
          ? <RefuseOrConfirmButton chosen={selectedIds.length > 0} refuseLabel={refuseLabel} onRefuse={onConfirm}
              confirmLabel={confirmLabel} confirmIcon={confirmIcon} onConfirm={onConfirm} confirmDisabled={!canConfirm} />
          : <ChoiceFooterButton onClick={onConfirm} disabled={!canConfirm} icon={confirmIcon}>{confirmLabel}</ChoiceFooterButton>}
        wide
      >
        {cards.map(card => (
          <ChoiceCardTile
            key={card.id}
            card={card}
            selected={selectedIds.includes(card.id)}
            highlightedAttribute={highlightedAttribute}
            onClick={() => onToggle(card.id)}
            onHover={setActiveTooltip}
          />
        ))}
      </ChoiceModal>
      {activeTooltip && <Tooltip content={activeTooltip.content} targetRect={activeTooltip.rect} />}
    </>
  );
};
