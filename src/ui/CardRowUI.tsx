import React, { useRef } from 'react';
import { RowCardIcon } from './components/GameIcons';
import { useFoldablePanel } from './hooks/useFoldablePanel';
import { MOBILE_LAYOUT_QUERY, useMediaQuery } from './hooks/useMediaQuery';
import { useInteractiveTooltip, ActiveTooltip } from './hooks/useInteractiveTooltip';
import { Game, InteractionState } from '../core/types';
import { HandCard } from './components/HandCard';
import { DeckPile } from './components/CardBack';
import './CardRowUI.css';

interface CardRowUIProps {
    game: Game;
    interactionState: InteractionState;
    onCardClick: (cardId?: string) => void;
    setActiveTooltip: (tooltip: ActiveTooltip | null) => void;
}

const CardRowUIView: React.FC<CardRowUIProps> = ({ game, interactionState, onCardClick, setActiveTooltip }) => {
    const isActive = interactionState.type === 'ACQUIRING_CARD' || interactionState.type === 'SELECTING_SCAN_CARD';
    // Mobile : le choix se fait dans une fenêtre centrale (AcquireCardModal) ; la rangée reste repliée, pour que
    // « Voir le plateau » montre le système solaire
    const isMobile = useMediaQuery(MOBILE_LAYOUT_QUERY);
    const forcedOpen = isActive && !isMobile;
    const panelRef = useRef<HTMLDivElement>(null);
    // Tutoriel : la rangée s'ouvre quand l'étape la décrit
    const panel = useFoldablePanel(panelRef, { tutorialTarget: 'card-row', forcedOpen, initiallyOpen: forcedOpen });

    const currentPlayer = game.players[game.currentPlayerIndex];

    // Infobulles des cartes : on peut y entrer pour survoler leurs symboles
    const { show: handleTooltipHover, scheduleClose: handleTooltipLeave } = useInteractiveTooltip(setActiveTooltip);

    return (
        <div ref={panelRef} data-tutorial="card-row" className={`seti-foldable-container seti-icon-panel seti-card-row-container ${panel.stateClass} ${isActive ? 'active' : ''}`}
            onMouseLeave={panel.onMouseLeave}
        >
            <div className="seti-foldable-header" onClick={panel.toggle}>
                <span className="panel-icon"><RowCardIcon size={24} /></span>
                <span className="panel-title">Rangée Principale</span>
            </div>
            <div className="seti-foldable-content">
                <div className="seti-card-row-content">
                    {/* Pile de pioche */}
                    <DeckPile count={game.decks.cards.length}
                        className={`seti-deck-card ${interactionState.type === 'ACQUIRING_CARD' ? 'active' : ''}`}
                        onClick={() => onCardClick(undefined)}
                        onMouseEnter={(e) => {
                            const rect = e.currentTarget.getBoundingClientRect();
                            setActiveTooltip({ content: <div>{game.decks.cards.length} cartes restantes</div>, rect });
                        }}
                        onMouseLeave={handleTooltipLeave}
                    />

                    {/* Ligne de cartes */}
                    {game.decks.cardRow && game.decks.cardRow.map(card => (
                        <div key={card.id} className="seti-row-card-wrapper">
                            <HandCard
                                card={card}
                                game={game}
                                currentPlayerId={currentPlayer.id}
                                interactionState={interactionState}
                                highlightedCardId={null}
                                setHighlightedCardId={() => {}}
                                onCardClick={(id) => onCardClick(id)}
                                onPlayCard={() => {}}
                                onDiscardCardAction={() => {}}
                                handleTooltipHover={handleTooltipHover}
                                handleTooltipLeave={handleTooltipLeave}
                                renderActionButton={() => null}
                                disableGrayOut={true}
                                defaultAttribute="scan"
                                defaultClickable={false}
                                cardOrigin="row"
                            />
                        </div>
                    ))}
                    {(!game.decks.cardRow || game.decks.cardRow.length === 0) && (
                        <div className="seti-card-row-empty">Aucune carte disponible</div>
                    )}
                </div>
            </div>
        </div>
    );
};

/** Mémoïsé : redessiné seulement quand ses props changent (partie, interaction…), pas à chaque rendu de BoardUI */
export const CardRowUI = React.memo(CardRowUIView);
