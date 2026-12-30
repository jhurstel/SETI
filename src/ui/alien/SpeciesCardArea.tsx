import React from 'react';
import { Card, InteractionState, LifeTraceType, Species } from '../../core/types';
import { PadlockIcon } from '../components/ArkhosIcons';
import { DeckPile } from '../components/CardBack';
import { CardTooltip } from '../components/CardTooltip';
import { CardContent } from '../components/HandCard';
import { SlotTooltip } from '../components/SlotTooltip';
import { ActiveTooltip, useInteractiveTooltip } from '../hooks/useInteractiveTooltip';
import { SLOT_COLORS } from '../styles/slotColors';
import { PadlockTooltip } from './speciesTooltips';
import { TRACE_WORDS } from './tracks';

/**
 * Arkhos : carte Sécurité du joueur de cet écran pour une colonne du vaisseau, face visible (les adversaires ne la voient
 * pas ici). Active : grisée sous un gros cadenas ; désactivée (elle est dans sa main) : emplacement vide.
 */
export const SecurityCardSlot: React.FC<{ card?: Card; color: LifeTraceType; setActiveTooltip: (tooltip: ActiveTooltip | null) => void }> = ({ card, color, setActiveTooltip }) => {
    const { show, scheduleClose } = useInteractiveTooltip(setActiveTooltip);
    if (!card) {
        return (
            <div className="arkhos-security-slot empty"
                onMouseEnter={e => setActiveTooltip({ content: <SlotTooltip status="Carte Sécurité désactivée" statusColor={SLOT_COLORS.neutral} note={`La carte Sécurité ${TRACE_WORDS[color]} est dans votre main`} />, rect: e.currentTarget.getBoundingClientRect() })}
                onMouseLeave={() => setActiveTooltip(null)}>
                {/* Carte désactivée : cadenas ouvert en filigrane */}
                <span className="arkhos-security-watermark"><PadlockIcon size={30} open /></span>
            </div>
        );
    }
    return (
        <div className="arkhos-security-slot active">
            <div className="arkhos-security-card" data-tap-tooltip onMouseEnter={e => show(e, <CardTooltip card={card} />)} onMouseLeave={scheduleClose}><CardContent card={card} highlightedAttribute="freeAction" /></div>
            <div className="arkhos-security-lock">
                <span className="arkhos-security-lock-icon" onMouseEnter={e => show(e, <PadlockTooltip colors={[color]} />)} onMouseLeave={scheduleClose}>
                    <PadlockIcon size={30} />
                </span>
            </div>
        </div>
    );
};

/** Pioche et rangée de cartes de l'espèce */
export const SpeciesCardArea: React.FC<{
    species: Species;
    interactionState: InteractionState;
    onCardClick: (speciesId: string, cardId: string) => void;
    setActiveTooltip: (tooltip: ActiveTooltip | null) => void;
}> = ({ species, interactionState, onCardClick, setActiveTooltip }) => {
    const deck = species.cards;
    const row = species.cardRow || [];
    const isAcquiring = interactionState.type === 'ACQUIRING_ALIEN_CARD' && interactionState.speciesId === species.id;

    // Infobulle d'une carte : on peut y entrer pour survoler ses symboles
    const { show, scheduleClose } = useInteractiveTooltip(setActiveTooltip);
    const handleCardHover = (e: React.MouseEvent, card: Card) => show(e, <CardTooltip card={card} />);

    return (
        <div className="seti-card-row-content alien-species-card-area">
            {/* Deck */}
            <DeckPile count={deck.length} species={species.name}
                className={`seti-deck-card alien-small-card ${isAcquiring ? 'acquiring active' : 'default'}`}
                onClick={(e) => { e.stopPropagation(); onCardClick(species.id, 'deck'); }}
                onMouseEnter={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    setActiveTooltip({ content: <div>{deck.length} cartes restantes</div>, rect });
                }}
                onMouseLeave={() => setActiveTooltip(null)}
            />
            {/* Row */}
            {row.map(card => (
                <div key={card.id}
                    onClick={(e) => { e.stopPropagation(); onCardClick(species.id, card.id); }}
                    data-tap-tooltip
                    onMouseEnter={(e) => handleCardHover(e, card)}
                    onMouseLeave={scheduleClose}
                    className={`seti-common-card seti-row-card alien-small-card ${isAcquiring ? 'acquiring' : 'default'}`}
                >
                    {/* Même contenu que les cartes des joueurs, réduit à la taille des petites cartes */}
                    <div className="alien-card-content"><CardContent card={card} highlightedAttribute="freeAction" /></div>
                </div>
            ))}
        </div>
    );
};
