import React, { useEffect, useState } from 'react';
import { MOBILE_LAYOUT_QUERY, useMediaQuery } from '../hooks/useMediaQuery';
import { CardPreview } from './CardPreview';
import { Card } from '../../core/types';
import { CardTooltip } from '../components/CardTooltip';
import { CardContent } from '../components/HandCard';
import { Tooltip } from '../Tooltip';
import { ChoiceModal, ChoiceFooterButton } from './ChoiceModal';
import { useCloseTooltipOnClick } from '../hooks/useCloseTooltipOnClick';

type HighlightedAttribute = 'revenue' | 'scan' | 'freeAction';

/**
 * Carte cliquable d'une fenêtre de choix, dessinée comme sur le plateau joueur. À la souris : clic = sélection,
 * survol = infobulle. Sur mobile, un appui ne peut pas faire les deux : il ouvre la carte en grand (`CardPreview`) avec
 * un bouton pour la choisir (ou la retirer de la sélection).
 */
export const ChoiceCardTile: React.FC<{
  card: Card;
  selected: boolean;
  highlightedAttribute: HighlightedAttribute;
  onClick: () => void;
  onHover: (tooltip: { content: React.ReactNode, rect: DOMRect } | null) => void;
}> = ({ card, selected, highlightedAttribute, onClick, onHover }) => {
  const isMobile = useMediaQuery(MOBILE_LAYOUT_QUERY);
  const [preview, setPreview] = useState(false);
  return (
    <>
      <div
        onClick={isMobile ? () => setPreview(true) : onClick}
        data-tap-tooltip={isMobile ? undefined : true}
        onMouseEnter={isMobile ? undefined : (e) => onHover({ content: <CardTooltip card={card} />, rect: e.currentTarget.getBoundingClientRect() })}
        onMouseLeave={isMobile ? undefined : () => onHover(null)}
        className={`seti-common-card seti-card-wrapper seti-choice-card-tile${selected ? ' selected' : ''}`}
      >
        <CardContent card={card} highlightedAttribute={highlightedAttribute} />
      </div>
      {preview && (
        <CardPreview card={card} onClose={() => setPreview(false)}
          action={<ChoiceFooterButton secondary={selected} onClick={() => { onClick(); setPreview(false); }}>{selected ? 'Retirer' : 'Choisir'}</ChoiceFooterButton>} />
      )}
    </>
  );
};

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
}

/** Choix de plusieurs cartes de la main dans une fenêtre centrale (défausses, échange) */
export const CardPickModal: React.FC<CardPickModalProps> = ({ title, subtitle, cards, selectedIds, onToggle, highlightedAttribute, status, confirmLabel, confirmIcon, canConfirm, onConfirm, onCancel }) => {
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
        footer={<ChoiceFooterButton onClick={onConfirm} disabled={!canConfirm} icon={confirmIcon}>{confirmLabel}</ChoiceFooterButton>}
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
