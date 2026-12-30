import React from 'react';
import { AlienBoard, Game, LifeTraceLocation, LifeTraceType } from '../../core/types';
import { LIFE_TRACE_VIEWBOX, LifeTraceShape } from '../components/GameIcons';
import { ActiveTooltip } from '../hooks/useInteractiveTooltip';
import { LIFE_TRACE_COLORS } from '../styles/lifeTraceColors';
import { DiscoveryTooltip } from './speciesTooltips';
import { markerColor, TRACE_ICON_COLORS } from './tracks';

/** Triangle de découverte d'une couleur : premier marqueur au centre, les suivants dessous */
export const DiscoveryTriangle: React.FC<{
    game: Game;
    board: AlienBoard;
    type: LifeTraceType;
    /** Une trace de cette couleur est à poser ici */
    isClickable: boolean;
    onPlace: () => void;
    setActiveTooltip: (tooltip: ActiveTooltip | null) => void;
}> = ({ game, board, type, isClickable, onPlace, setActiveTooltip }) => {
    const color = TRACE_ICON_COLORS[type];
    const [first, ...others] = board.lifeTraces.filter(t => t.type === type && (t.location === LifeTraceLocation.TRIANGLE || t.location === undefined));
    return (
        <div
            className={`alien-triangle-slot ${isClickable ? 'clickable' : 'help'} pointer-auto`}
            onMouseEnter={e => setActiveTooltip({ content: <DiscoveryTooltip game={game} board={board} color={type} />, rect: e.currentTarget.getBoundingClientRect() })}
            onMouseLeave={() => setActiveTooltip(null)}
            onClick={(e) => { e.stopPropagation(); if (isClickable) onPlace(); }}
        >
            <svg width="60" height="50" viewBox={LIFE_TRACE_VIEWBOX} preserveAspectRatio="xMidYMid meet" className="alien-triangle-svg"
                style={{ opacity: isClickable ? 0.75 : 0.4, transition: 'all 0.3s ease', filter: isClickable ? `drop-shadow(0 0 4px ${LIFE_TRACE_COLORS[color]})` : 'none' }}>
                <LifeTraceShape color={color} />
                {isClickable && (
                    <animate attributeName="opacity" values="1;0.6;1" dur="1.5s" repeatCount="indefinite" />
                )}
            </svg>
            <div className="alien-triangle-content">
                {first && <div className="alien-triangle-marker-main" style={{ backgroundColor: markerColor(game, first.playerId) }} />}
                <div className="alien-triangle-markers-container">
                    {others.map((trace, idx) => <div key={idx} className="alien-triangle-marker-small" style={{ backgroundColor: markerColor(game, trace.playerId) }} />)}
                </div>
            </div>
        </div>
    );
};
