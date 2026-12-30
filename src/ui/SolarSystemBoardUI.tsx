import React, { useEffect, useRef } from 'react';
import { AlienBoardType, Game, InteractionState } from '../core/types';
import { SectorDetails } from './components/SectorDetails';
import { SectorStars } from './components/SectorStars';
import type { ActiveTooltip } from './hooks/useInteractiveTooltip';
import { highlightedSectors } from './solar/highlightedSectors';
import { OumuamuaSignals } from './solar/OumuamuaSignals';
import { PlanetFocusWindows } from './solar/PlanetWindow';
import { FixedPlateau, RotatingPlateau } from './solar/Plateaus';
import { ReachableCells } from './solar/ReachableCells';
import { SlotTooltipContent } from './solar/slotTooltip';
import type { SolarBoard } from './solar/solarBoard';
import { useBoardPinchZoom, zoomTransform } from './solar/useBoardPinchZoom';
import { useBoardSize } from './solar/useBoardSize';
import { useHoverDelay } from './solar/useHoverDelay';
import { usePlanetSlots } from './solar/usePlanetSlots';
import { useProbeSelection } from './solar/useProbeSelection';
import { useRotationAngles } from './solar/useRotationAngles';
import { useSpeciesMask } from './speciesMask';
import { Tooltip } from './Tooltip';
import './SolarSystemBoardUI.css';

interface SolarSystemBoardUIProps {
  game: Game;
  interactionState: InteractionState;
  onProbeMove: (probeId: string, path: string[]) => void;
  onPlanetClick: (planetId: string) => void;
  onOrbit: (planetId: string, slotIndex?: number) => void;
  onLand: (planetId: string, slotIndex?: number) => void;
  onBackgroundClick: () => void;
  onSectorClick: (sectorId: string) => void;
  setActiveTooltip: (tooltip: ActiveTooltip | null) => void;
  onMascamiteClick: (planetId: string, tokenIndex: number) => void;
  /** Action Orbite ou Atterrissage choisie : ouvre la fenêtre des planètes où elle est possible */
  planetFocus?: 'orbit' | 'land' | null;
}

const SolarSystemBoardUIView: React.FC<SolarSystemBoardUIProps> = ({ game, interactionState, onProbeMove, onPlanetClick, onOrbit, onLand, onBackgroundClick, onSectorClick, setActiveTooltip, onMascamiteClick, planetFocus }) => {
  // Anomalies d'une espèce masquée (chapitre « Traces de vie et espèces ») : jetons non dessinés
  const hideAnomalies = useSpeciesMask().species.includes(AlienBoardType.ANOMALIES);
  const angles = useRotationAngles(game);
  const { selectedProbeId, setSelectedProbeId, reachableCells, highlightedPath, setHighlightedPath, clearSelection } = useProbeSelection(game, interactionState, ...angles);
  const slots = usePlanetSlots();
  const hover = useHoverDelay(setActiveTooltip);
  const planetRefs = useRef(new Map<string, HTMLDivElement>());

  const containerRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef<HTMLDivElement>(null);
  const boardInnerRef = useRef<HTMLDivElement>(null);
  const { size, renderSize, scale } = useBoardSize(containerRef);
  const { zoom, reset: resetZoom } = useBoardPinchZoom(containerRef, zoomRef);

  // Clic hors du plateau (et hors des infobulles) : annule la sélection de sonde et ferme les fenêtres de planète
  // ouvertes par « Mettre en orbite » / « Poser une sonde ». Le fond du plateau est géré par ses propres calques.
  useEffect(() => {
    if (!selectedProbeId && !planetFocus) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target || boardInnerRef.current?.contains(target) || target.closest('.seti-tooltip')) return;
      if (selectedProbeId) clearSelection();
      if (planetFocus) onBackgroundClick();
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [selectedProbeId, planetFocus, onBackgroundClick, clearSelection]);

  const board: SolarBoard = {
    game, interactionState, selectedProbeId, setSelectedProbeId, setActiveTooltip, hover, slots, planetRefs, onPlanetClick, onMascamiteClick,
    viewerId: game.players.find(p => p.type === 'human')?.id,
    angles: [0, ...angles],
  };
  const actions = { onOrbit, onLand };

  return (
    <>
      <div className="seti-panel seti-solar-system-container" data-tutorial="solar-system">
        <div ref={containerRef} className="seti-board-container">
          {/* Zoom au pincement (écran tactile) : le plateau entier, autour du point entre les doigts */}
          <div ref={zoomRef} className="seti-board-zoom" style={zoom.scale > 1 ? { transform: zoomTransform(zoom) } : undefined}>
            <div
              ref={boardInnerRef}
              className="seti-board-inner"
              style={{
                width: size ? `${renderSize}px` : '0px',
                height: size ? `${renderSize}px` : '0px',
                transform: scale < 1 ? `scale(${scale})` : undefined,
                opacity: size ? 1 : 0,
                pointerEvents: slots.removingItem ? 'none' : 'auto',
              }}>
              {/* Zone de clic arrière-plan pour annuler l'interaction (z-index 0, sous les planètes) */}
              <div className="seti-background-click-area" onClick={() => { if (!selectedProbeId) onBackgroundClick(); }} />

              {/* Étoiles qui donnent leur nom aux secteurs, en fond */}
              {game.board.sectors && <SectorStars sectors={game.board.sectors} />}

              <FixedPlateau board={board} actions={actions} hideAnomalies={hideAnomalies} />
              <RotatingPlateau board={board} actions={actions} level={1}>
                {/* Signaux d'Oumuamua (attachés au plateau niveau 1) */}
                <svg className="seti-rotating-sector-svg solar-oumuamua-layer" viewBox="0 0 200 200"><OumuamuaSignals game={game} interactionState={interactionState} rotationAngle1={angles[0]} onSectorClick={onSectorClick} setActiveTooltip={setActiveTooltip} /></svg>
              </RotatingPlateau>
              <RotatingPlateau board={board} actions={actions} level={2} />
              <RotatingPlateau board={board} actions={actions} level={3} />

              {/* Clic à côté des cases accessibles : désélectionne la sonde */}
              {selectedProbeId && <div className="seti-probe-selection-backdrop" onClick={(e) => { e.stopPropagation(); clearSelection(); }} />}
              {selectedProbeId && (
                <ReachableCells cells={reachableCells} highlightedPath={highlightedPath} setHighlightedPath={setHighlightedPath} setActiveTooltip={setActiveTooltip}
                  onMove={path => { onProbeMove(selectedProbeId, path); clearSelection(); }} />
              )}

              {/* Détails des secteurs sur le disque E (Noms + Slots) : dans le carré du plateau pour le suivre */}
              <SectorDetails game={game} interactionState={interactionState} highlightedSectorSlots={highlightedSectors(game, interactionState)} onSectorClick={onSectorClick} setActiveTooltip={setActiveTooltip} />
            </div>
          </div>
          {zoom.scale > 1 && (
            <button type="button" className="seti-board-zoom-reset" onClick={resetZoom} aria-label="Revenir au plateau entier">1×</button>
          )}
          <PlanetFocusWindows board={board} planetFocus={planetFocus} actions={actions} />
        </div>
      </div>

      {/* Infobulle de l'emplacement survolé dans une fenêtre de planète (recalculée à chaque rendu) */}
      {slots.hoveredSlot && !slots.removingItem && (
        <Tooltip
          content={<SlotTooltipContent game={game} interactionState={interactionState} slot={slots.hoveredSlot} actions={{ orbit: !!onOrbit, land: !!onLand }} />}
          targetRect={slots.hoveredSlot.rect}
          pointerEvents="auto"
          disableCollision={true}
        />
      )}
    </>
  );
};

/** Mémoïsé : redessiné seulement quand ses props changent (partie, interaction…), pas à chaque rendu de BoardUI */
export const SolarSystemBoardUI = React.memo(SolarSystemBoardUIView);
SolarSystemBoardUI.displayName = 'SolarSystemBoardUI';
