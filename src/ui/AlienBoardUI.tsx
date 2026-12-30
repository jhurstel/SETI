import React, { useRef } from 'react';
import { AlienBoardType, Game, GlyphSymbol, InteractionState, LifeTraceLocation, LifeTraceType } from '../core/types';
import { DiscoveryTriangle } from './alien/DiscoveryTriangle';
import { SpeciesCardArea } from './alien/SpeciesCardArea';
import { SpeciesHeader } from './alien/SpeciesHeader';
import { SpeciesTrack } from './alien/SpeciesTrack';
import { usePinnedTooltip } from './alien/usePinnedTooltip';
import { AmoebaBoard } from './components/AmoebaBoard';
import { ArkhosBoard } from './components/ArkhosBoard';
import { TranslationBoard } from './components/TranslationBoard';
import { useFoldablePanel } from './hooks/useFoldablePanel';
import { ActiveTooltip } from './hooks/useInteractiveTooltip';
import { useMobileFitZoom } from './hooks/useMobileFitZoom';
import { useSpeciesMask } from './speciesMask';
import './AlienBoardUI.css';

interface AlienBoardUIProps {
    game: Game;
    boardIndex: number;
    interactionState: InteractionState;
    onPlaceLifeTrace: (boardIndex: number, color: LifeTraceType, slotType: LifeTraceLocation, slotIndex?: number) => void;
    onSpeciesCardClick: (speciesId: string, cardId: string) => void;
    setActiveTooltip: (tooltip: ActiveTooltip | null) => void;
    forceOpen?: boolean;
    /** Ouvre la documentation à une section (identifiant d'un titre de public/docs/documentation.md) */
    onOpenDocumentation?: (section: string) => void;
    /** Glyphides (extension) : déchiffrer un jeton sur le plateau Traduction */
    onDecipher?: (symbol: GlyphSymbol, slotIndex: number) => void;
}

/** Pistes et triangles de découverte, de gauche à droite */
const COLUMNS = [LifeTraceType.RED, LifeTraceType.YELLOW, LifeTraceType.BLUE] as const;

const AlienBoardUIView: React.FC<AlienBoardUIProps> = ({ game, boardIndex, interactionState, onPlaceLifeTrace, onSpeciesCardClick, setActiveTooltip, forceOpen, onOpenDocumentation, onDecipher }) => {
    const board = game.board.alienBoards[boardIndex];
    // Espèce masquée (chapitre « Traces de vie et espèces », pas encore rencontrée) : plateau découvert mais anonyme
    const mask = useSpeciesMask();
    const masked = board.isDiscovered && mask.species.includes(board.speciesId);
    const revealed = board.isDiscovered && !masked;
    const species = game.species.find(s => s.name === board.speciesId);
    const isPlacingTrace = interactionState.type === 'PLACING_LIFE_TRACE';
    // Trace limitée à certains plateaux (ex: espèce où le joueur a déjà une trace de cette couleur)
    const isBoardAllowed = interactionState.type !== 'PLACING_LIFE_TRACE' || !interactionState.boardIndices || interactionState.boardIndices.includes(boardIndex);
    const pinned = usePinnedTooltip(setActiveTooltip);
    const panelRef = useRef<HTMLDivElement>(null);
    // Ouvert par une trace à placer (ou forcé), il reste ouvert après le choix : le joueur le replie
    const panel = useFoldablePanel(panelRef, { tutorialTarget: 'species', forcedOpen: isPlacingTrace || !!forceOpen, closeWhenReleased: false });
    // Mobile : le plateau ouvert tient dans la hauteur du système solaire
    const containerRef = useRef<HTMLDivElement>(null);
    const contentRef = useRef<HTMLDivElement>(null);
    useMobileFitZoom(containerRef, contentRef, 0.6);

    const currentPlayer = game.players[game.currentPlayerIndex];
    /** Le joueur doit poser une trace de cette couleur sur ce plateau (triangle de découverte cliquable) */
    const isPlacingColor = (color: LifeTraceType) => interactionState.type === 'PLACING_LIFE_TRACE'
        && (interactionState.color === color || interactionState.color === LifeTraceType.ANY) && isBoardAllowed;

    return (
        <div ref={containerRef} className={`alien-board-container ${boardIndex === 0 ? 'left' : 'right'}`} data-tutorial="species">
            <div ref={panelRef} onMouseLeave={panel.onMouseLeave}
                className={`seti-foldable-container seti-icon-panel alien-foldable-container ${panel.isOpen || pinned.isOpen ? 'open' : 'collapsed'}${panel.noHover ? ' no-hover' : ''}`}>
                <div ref={contentRef} className="seti-foldable-content alien-foldable-content">
                    {masked && (
                        <>
                            <div className="alien-species-header">
                                <div className="alien-species-title-row"><div className="alien-species-id">Espèce découverte</div></div>
                            </div>
                            <div className="alien-masked-note">Découvrez cette espèce en partie pour voir ses règles, ses pistes et ses cartes.</div>
                        </>
                    )}
                    {revealed && <SpeciesHeader game={game} board={board} species={species} pinned={pinned} setActiveTooltip={setActiveTooltip} onOpenDocumentation={onOpenDocumentation} />}
                    {/* Arkhos : pas de pioche Alien (ses cartes Sécurité sont distribuées devant les joueurs) */}
                    {revealed && species && species.name !== AlienBoardType.ARKHOS && (
                        <SpeciesCardArea species={species} interactionState={interactionState} onCardClick={onSpeciesCardClick} setActiveTooltip={pinned.setCardTooltip} />
                    )}
                    {revealed && species?.amoeba && <AmoebaBoard state={species.amoeba} />}
                    {revealed && species?.arkhos && <ArkhosBoard state={species.arkhos} />}
                    {revealed && species?.glyphs && (
                        <TranslationBoard state={species.glyphs}
                            player={onDecipher && currentPlayer.type === 'human' && interactionState.type === 'IDLE' ? currentPlayer : undefined}
                            onDecipher={onDecipher}
                            showTooltip={(e, content) => pinned.show(e, content, { onMouseEnter: pinned.hold, onMouseLeave: pinned.closeLater })}
                            hideTooltip={pinned.closeLater} />
                    )}
                    {revealed && (
                        <div className="alien-tracks-container">
                            {COLUMNS.map(type => (
                                <div key={type} className="alien-track-column-wrapper">
                                    {species && (
                                        <SpeciesTrack game={game} board={board} species={species} type={type} interactionState={interactionState} isBoardAllowed={isBoardAllowed}
                                            onPlace={(color, index) => onPlaceLifeTrace(boardIndex, color, LifeTraceLocation.SPECIES, index)}
                                            setActiveTooltip={setActiveTooltip} setCardTooltip={pinned.setCardTooltip} />
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                    <div className="alien-triangles-container">
                        {COLUMNS.map(type => (
                            <div key={type} className="alien-track-column-wrapper">
                                <DiscoveryTriangle game={game} board={board} type={type} isClickable={isPlacingColor(type)}
                                    onPlace={() => onPlaceLifeTrace(boardIndex, type, LifeTraceLocation.TRIANGLE)} setActiveTooltip={setActiveTooltip} />
                            </div>
                        ))}
                    </div>
                </div>
                <div className="seti-foldable-header" onClick={() => { pinned.unpin(); panel.toggle(); }}>
                    {/* Icône grisée tant que l'espèce n'est pas découverte, verte ensuite */}
                    <span className={`panel-icon alien-panel-icon${board.isDiscovered ? ' discovered' : ''}`}>👽</span>
                    <span className="panel-title">Alien</span>
                </div>
            </div>
        </div>
    );
};

/** Mémoïsé : redessiné seulement quand ses props changent (partie, interaction…), pas à chaque rendu de BoardUI */
export const AlienBoardUI = React.memo(AlienBoardUIView);
AlienBoardUI.displayName = 'AlienBoardUI';
