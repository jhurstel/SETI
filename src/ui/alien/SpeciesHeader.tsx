import React from 'react';
import { AlienBoard, AlienBoardType, Game, Species } from '../../core/types';
import { ExplorationSymbol } from '../components/ArkhosIcons';
import { CentaurienMessageIcon, DocumentationIcon, MascamiteIcon, ResourceIcon } from '../components/GameIcons';
import { GlyphIcon } from '../components/GlyphIcon';
import { ActiveTooltip } from '../hooks/useInteractiveTooltip';
import { ArkhosPadlocksTooltip, CentaurienMilestonesTooltip, ExertienDangerTooltip, GlyphTokensTooltip, MascamiteSpecimensTooltip, TokensTooltip } from './speciesTooltips';
import { PinnedTooltip } from './usePinnedTooltip';

/** Section de la documentation de chaque espèce (titres « 3.x Nom » de public/docs/documentation.md) */
const SPECIES_DOC_SECTIONS: Record<AlienBoardType, string> = {
    [AlienBoardType.MASCAMITES]: 'mascamites',
    [AlienBoardType.ANOMALIES]: 'anomalies',
    [AlienBoardType.OUMUAMUA]: 'oumuamua',
    [AlienBoardType.CENTAURIENS]: 'centauriens',
    [AlienBoardType.EXERTIENS]: 'exertiens',
    [AlienBoardType.GLYPHIDES]: 'glyphides',
    [AlienBoardType.AMIBE]: 'amibe',
    [AlienBoardType.ARKHOS]: 'arkhos',
};

interface SpeciesHeaderProps {
    game: Game;
    board: AlienBoard;
    species?: Species;
    pinned: PinnedTooltip;
    setActiveTooltip: (tooltip: ActiveTooltip | null) => void;
    onOpenDocumentation?: (section: string) => void;
}

/** Symbole propre à l'espèce, à côté de son nom : son infobulle montre l'état de chaque joueur (tokens, paliers, jetons…) */
const SpeciesStatusIcon: React.FC<SpeciesHeaderProps> = ({ game, board, species, pinned, setActiveTooltip }) => {
    const simple = (content: React.ReactNode) => ({
        onMouseEnter: (e: React.MouseEvent) => setActiveTooltip({ content, rect: e.currentTarget.getBoundingClientRect() }),
        onMouseLeave: () => setActiveTooltip(null),
    });
    // Infobulle où la souris peut entrer (tuiles Message, symboles des gains, cartes)
    const enterable = (content: React.ReactNode) => ({
        onMouseEnter: (e: React.MouseEvent) => pinned.show(e, content),
        onMouseLeave: pinned.closeLater,
    });
    const mouse = { onEnter: pinned.hold, onLeave: pinned.closeLater };
    switch (board.speciesId) {
        case AlienBoardType.OUMUAMUA:
            return <div data-tap-tooltip className="alien-oumuamua-token" {...simple(<TokensTooltip game={game} />)}><ResourceIcon kind="token" size={22} /></div>;
        case AlienBoardType.CENTAURIENS:
            return <div data-tap-tooltip className="alien-centaurien-milestones" {...enterable(<CentaurienMilestonesTooltip game={game} species={species} {...mouse} />)}><CentaurienMessageIcon size={22} /></div>;
        case AlienBoardType.MASCAMITES:
            return <div data-tap-tooltip className="alien-mascamite-specimens" {...enterable(<MascamiteSpecimensTooltip game={game} {...mouse} />)}><MascamiteIcon size={22} /></div>;
        case AlienBoardType.ARKHOS:
            return <div className="alien-mascamite-specimens" {...simple(<ArkhosPadlocksTooltip game={game} />)}><ExplorationSymbol kind="minor" size={22} muted /></div>;
        case AlienBoardType.GLYPHIDES:
            return species?.glyphs ? <div className="alien-glyph-pile" {...simple(<GlyphTokensTooltip game={game} pileCount={species.glyphs.pile.length} />)}><GlyphIcon size={22} /></div> : null;
        case AlienBoardType.EXERTIENS:
            return <div data-tap-tooltip className="alien-exertien-danger" {...enterable(<ExertienDangerTooltip game={game} {...mouse} />)}>☣️</div>;
        default:
            return null;
    }
};

/** Nom de l'espèce découverte (description en infobulle), lien vers ses règles et symbole de son état */
export const SpeciesHeader: React.FC<SpeciesHeaderProps> = props => {
    const { board, species, setActiveTooltip, onOpenDocumentation } = props;
    return (
        <div className="alien-species-header">
            <div className="alien-species-title-row">
                {/* Écran tactile : un appui ouvre l'infobulle (description, icônes de l'espèce) et la laisse ouverte */}
                <div data-tap-tooltip
                    className="alien-species-id help-cursor"
                    onMouseEnter={(e) => {
                        if (species && species.description) {
                            const rect = e.currentTarget.getBoundingClientRect();
                            setActiveTooltip({
                                content: (
                                    <div className="alien-species-tooltip">
                                        <div className="alien-species-name">{species.name}</div>
                                        <div className="alien-species-description">{species.description}</div>
                                    </div>
                                ),
                                rect
                            });
                        }
                    }}
                    onMouseLeave={() => setActiveTooltip(null)}
                >
                    {board.speciesId}
                    {/* Documentation de l'espèce, en exposant de son nom */}
                    {onOpenDocumentation && board.speciesId && (
                        <button type="button" className="alien-species-doc-btn" aria-label={`Documentation : ${board.speciesId}`} data-long-press-tooltip
                            onClick={(e) => { e.stopPropagation(); setActiveTooltip(null); onOpenDocumentation(SPECIES_DOC_SECTIONS[board.speciesId]); }}
                            onMouseEnter={(e) => { e.stopPropagation(); setActiveTooltip({ content: `Règles des ${board.speciesId} dans la documentation`, rect: e.currentTarget.getBoundingClientRect() }); }}>
                            <DocumentationIcon size={13} />
                        </button>
                    )}
                </div>
                <SpeciesStatusIcon {...props} />
            </div>
        </div>
    );
};
