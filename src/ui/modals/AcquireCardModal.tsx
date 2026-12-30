import React, { useState } from 'react';
import { Card } from '../../core/types';
import { DeckPile } from '../components/CardBack';
import { ResourceIcon } from '../components/GameIcons';
import { useCloseTooltipOnClick } from '../hooks/useCloseTooltipOnClick';
import { Tooltip } from '../Tooltip';
import { ChoiceCardTile } from './CardPickModal';
import { ChoiceFooterButton, ChoiceModal } from './ChoiceModal';

/** Pioche choisie (pas de carte de la rangée) */
const DECK = 'deck';

/**
 * Mobile : prise d'une carte de la rangée principale ou de la rangée d'une espèce Alien, ou de leur pioche, dans une
 * fenêtre centrale (les rangées des coins du système solaire sont trop petites pour le doigt). Un appui sélectionne
 * la carte et l'affiche en grand, le bouton la prend ; `onConfirm` reçoit l'identifiant de la carte, ou rien pour
 * la pioche. Sans `deckCount` (signal d'une carte de la rangée), seules les cartes de la rangée se choisissent.
 */
export const AcquireCardModal: React.FC<{
  title: string;
  subtitle?: string;
  cards: Card[];
  /** Cartes de la pioche ; absent : pas de pioche à choisir */
  deckCount?: number;
  /** Pioche d'une espèce Alien : son symbole sur le dos */
  species?: string;
  /** Élément de la carte mis en avant (secteur, action gratuite…), comme dans la rangée */
  highlightedAttribute?: 'revenue' | 'scan' | 'freeAction';
  /** Bouton de validation (par défaut : « Prendre », symbole d'une carte) */
  confirmLabel?: string;
  confirmIcon?: React.ReactNode;
  onConfirm: (cardId?: string) => void;
}> = ({ title, subtitle, cards, deckCount, species, highlightedAttribute = 'freeAction', confirmLabel = 'Prendre', confirmIcon, onConfirm }) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeTooltip, setActiveTooltip] = useState<{ content: React.ReactNode, rect: DOMRect } | null>(null);
  useCloseTooltipOnClick(() => setActiveTooltip(null));
  // Carte prise entre-temps (rangée remplie de nouveau) : plus sélectionnée
  const selection = selectedId === DECK ? (deckCount ? DECK : null) : cards.some(c => c.id === selectedId) ? selectedId : null;

  const confirm = () => {
    if (!selection) return;
    setSelectedId(null);
    setActiveTooltip(null);
    onConfirm(selection === DECK ? undefined : selection);
  };

  return (
    <>
      <ChoiceModal
        title={title}
        subtitle={subtitle}
        footer={<ChoiceFooterButton onClick={confirm} disabled={!selection} icon={confirmIcon ?? <ResourceIcon kind="anyCard" amount={1} size={22} />}>{confirmLabel}</ChoiceFooterButton>}
        wide
      >
        {deckCount !== undefined && (
        <div data-tap-tooltip className="seti-choice-deck-tile"
          onClick={() => { if (deckCount > 0) setSelectedId(DECK); }}
          onMouseEnter={(e) => setActiveTooltip({ content: <div>{deckCount > 0 ? `Pioche : ${deckCount} carte${deckCount > 1 ? 's' : ''} restante${deckCount > 1 ? 's' : ''}` : 'Pioche vide'}</div>, rect: e.currentTarget.getBoundingClientRect() })}
          onMouseLeave={() => setActiveTooltip(null)}>
          <DeckPile count={deckCount} species={species} className={`seti-choice-card-tile${selection === DECK ? ' selected' : ''}`} />
        </div>
        )}
        {cards.map(card => (
          <ChoiceCardTile
            key={card.id}
            card={card}
            selected={selection === card.id}
            highlightedAttribute={highlightedAttribute}
            onClick={() => setSelectedId(card.id)}
            onHover={setActiveTooltip}
          />
        ))}
      </ChoiceModal>
      {activeTooltip && <Tooltip content={activeTooltip.content} targetRect={activeTooltip.rect} />}
    </>
  );
};
