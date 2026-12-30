import React from 'react';
import { createPortal } from 'react-dom';
import { Game, Planet, ProbeState } from '../../core/types';
import { FIXED_OBJECTS, INITIAL_ROTATING_LEVEL1_OBJECTS, INITIAL_ROTATING_LEVEL2_OBJECTS, INITIAL_ROTATING_LEVEL3_OBJECTS } from '../../core/SolarSystemPosition';
import { ProbeSystem } from '../../systems/ProbeSystem';
import { PlanetGlyphToken, PlanetIcon } from '../components/PlanetIcon';
import { MOBILE_LAYOUT_QUERY, useMediaQuery } from '../hooks/useMediaQuery';
import { Tooltip } from '../Tooltip';
import { findPlanet } from './planets';
import { activePlayer, SolarBoard } from './solarBoard';

export interface PlanetWindowActions {
  onOrbit: (planetId: string, slotIndex?: number) => void;
  onLand: (planetId: string, slotIndex?: number) => void;
}

/** Fenêtre d'une planète : ses emplacements d'orbite et d'atterrissage, lunes comprises */
export const PlanetWindow: React.FC<{ board: SolarBoard; planet: Planet; actions: PlanetWindowActions; size?: number; subtitle?: React.ReactNode }> = ({ board, planet, actions, size = 220, subtitle }) => (
  <div className="planet-window">
    <div className="planet-window-header">
      <div className="planet-window-title">
        {planet.name}
      </div>
      {subtitle}
    </div>
    <div className="planet-window-body">
      <PlanetGlyphToken game={board.game} planetId={planet.id} />
      <PlanetIcon id={planet.id} size={planet.id === 'oumuamua' ? 80 : size} planetData={planet} game={board.game} interactionState={board.interactionState}
        onOrbit={actions.onOrbit} onLand={actions.onLand} handleSlotClick={board.slots.handleSlotClick} removingItem={board.slots.removingItem}
        hoverTimeoutRef={board.hover.timeoutRef} setHoveredSlot={board.slots.setHoveredSlot} />
    </div>
  </div>
);

/** Planètes où le joueur a une sonde */
function planetsWithProbes(game: Game, playerId: string): string[] {
  const objects = [...FIXED_OBJECTS, ...INITIAL_ROTATING_LEVEL1_OBJECTS, ...INITIAL_ROTATING_LEVEL2_OBJECTS, ...INITIAL_ROTATING_LEVEL3_OBJECTS, ...(game.board.solarSystem.extraCelestialObjects || [])];
  const planets = new Set<string>();
  for (const { ownerId, state, solarPosition } of game.board.solarSystem.probes) {
    if (ownerId !== playerId || state !== ProbeState.IN_SOLAR_SYSTEM || !solarPosition) continue;
    const planet = objects.find(o => o.type === 'planet' && o.position.disk === solarPosition.disk
      && o.position.sector === solarPosition.sector && (o.level || 0) === (solarPosition.level || 0));
    if (planet) planets.add(planet.id);
  }
  return [...planets];
}

/** Fenêtres persistantes des planètes : atterrissage bonus (Dragonfly…) ou action Orbite/Atterrissage choisie (`planetFocus`) */
export const PlanetFocusWindows: React.FC<{ board: SolarBoard; planetFocus?: 'orbit' | 'land' | null; actions: PlanetWindowActions }> = ({ board, planetFocus, actions }) => {
  // Mobile : une pile centrée (les fenêtres placées à côté de chaque planète se décalaient hors de l'écran)
  const isMobile = useMediaQuery(MOBILE_LAYOUT_QUERY);
  const { game, interactionState } = board;
  const chosenAction = interactionState.type === 'IDLE' ? planetFocus : null;
  if (interactionState.type !== 'LANDING_PROBE' && !chosenAction) return null;

  const playerId = activePlayer(game).id;
  const planetIds = chosenAction ? ProbeSystem.getPlayablePlanets(game, playerId, chosenAction) : planetsWithProbes(game, playerId);
  const windows = planetIds.map(planetId => {
    const element = board.planetRefs.current.get(planetId);
    const planet = findPlanet(game, planetId);
    if (!element || !planet) return null;
    const content = <PlanetWindow key={planetId} board={board} planet={planet} actions={actions} size={isMobile ? 170 : 220} />;
    return isMobile ? content : <Tooltip key={`landing-tooltip-${planetId}`} content={content} targetRect={element.getBoundingClientRect()} pointerEvents="auto" />;
  });
  return isMobile
    ? createPortal(<div className="seti-tooltip seti-planet-focus-stack seti-thin-scroll">{windows}</div>, document.body)
    : <>{windows}</>;
};
