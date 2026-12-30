import React from 'react';
import { DiskName, SectorNumber } from '../../core/types';
import type { ActiveTooltip } from '../hooks/useInteractiveTooltip';
import { calculateObjectPosition, RING_WIDTH } from '../solarGeometry';
import type { ReachableCell } from './useProbeSelection';

interface ReachableCellsProps {
  cells: Map<string, ReachableCell>;
  /** Chemin de la case survolée */
  highlightedPath: string[];
  setHighlightedPath: (path: string[]) => void;
  onMove: (path: string[]) => void;
  setActiveTooltip: (tooltip: ActiveTooltip | null) => void;
}

/** Surbrillance des cases accessibles depuis la sonde sélectionnée, et du chemin vers la case survolée */
export const ReachableCells: React.FC<ReachableCellsProps> = ({ cells, highlightedPath, setHighlightedPath, onMove, setActiveTooltip }) => (
  <>
    {[...cells].map(([cellKey, { movements, media, path }]) => {
      const { x, y } = calculateObjectPosition(cellKey[0] as DiskName, parseInt(cellKey.substring(1)) as SectorNumber, 0);
      const isPathStep = highlightedPath.includes(cellKey);
      const isTarget = highlightedPath[highlightedPath.length - 1] === cellKey;
      return (
        <div
          key={`reachable-${cellKey}`}
          className="seti-reachable-cell"
          onClick={(e) => { e.stopPropagation(); onMove(path); }}
          onMouseEnter={(e) => {
            setHighlightedPath(path);
            setActiveTooltip({ content: `Accessible en ${movements} déplacement(s)${media > 0 ? ` (+${media} Média)` : ''}`, rect: e.currentTarget.getBoundingClientRect() });
          }}
          onMouseLeave={() => { setHighlightedPath([]); setActiveTooltip(null); }}
          style={{
            top: `calc(50% + ${y}%)`,
            left: `calc(50% + ${x}%)`,
            width: `${RING_WIDTH * 0.8}%`,
            height: `${RING_WIDTH * 0.8}%`,
            border: isPathStep ? '2px solid #ffeb3b' : '2px solid #00ff00',
            backgroundColor: isTarget ? 'rgba(255, 235, 59, 0.5)' : (isPathStep ? 'rgba(255, 235, 59, 0.3)' : 'rgba(0, 255, 0, 0.2)'),
            zIndex: isTarget ? 2002 : (isPathStep ? 2001 : 2000),
          }}
        >
          {isPathStep && <span className="seti-reachable-cell-text">{highlightedPath.indexOf(cellKey)}</span>}
        </div>
      );
    })}
  </>
);
