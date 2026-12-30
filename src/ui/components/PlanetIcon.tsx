import React from 'react';
import { NEUTRAL_MARKER_COLOR } from '../markerOwner';
import { NEUTRAL_ID } from '../../core/expansion';
import { SLOT_COLORS } from '../styles/slotColors';
import { ActionType, Game, Planet, ProbeState, InteractionState } from '../../core/types';
import { tutorialAllows, useTutorialFocus } from '../tutorialFocus';
import { ProbeSystem } from '../../systems/ProbeSystem';
import { FIXED_OBJECTS, INITIAL_ROTATING_LEVEL1_OBJECTS, INITIAL_ROTATING_LEVEL2_OBJECTS, INITIAL_ROTATING_LEVEL3_OBJECTS } from '../../core/SolarSystemPosition';
import { polarToCartesian } from '../solarGeometry';
import { SATELLITE_STYLES } from '../styles/celestialStyles';
import { OumuamuaSvg, PlanetGlobe } from './CelestialBodies';
import { SvgBonus, SvgExtraGains, SvgSlotBonus } from './SvgBonus';
import { hasExtraGains, atAngle, splitSlotBonuses } from './bonusLayout';
import { BonusIcons } from './BonusIcons';
import { GlyphToken } from './GlyphIcon';
import { glyphState } from '../../core/glyphs';

/** Glyphides : comment récupérer le jeton Glyphide d'une planète (premier orbiteur ou atterrisseur, lunes comprises) */
export const PLANET_GLYPH_HINT = 'Orbiter ou Atterrir pour récupérer';

/** Jeton Glyphide de la planète, en grand sous le titre de sa fenêtre (coin haut droit) */
export const PlanetGlyphToken: React.FC<{ game: Game; planetId: string }> = ({ game, planetId }) => {
  const glyph = glyphState(game)?.onPlanets[planetId];
  return glyph ? <GlyphToken symbol={glyph} hint={PLANET_GLYPH_HINT} size={36} className="planet-window-glyph" nested /> : null;
};

interface PlanetIconProps {
  id: string;
  size: number;
  planetData?: Planet;
  game: Game;
  interactionState: InteractionState;
  onOrbit: (planetId: string, slotIndex?: number) => void;
  onLand: (planetId: string, slotIndex?: number) => void;
  handleSlotClick: (e: React.MouseEvent, isClickable: boolean, actionFn: ((planetId: string, index: number) => void) | undefined, planetId: string, index: number, removalType?: 'orbiter' | 'lander') => void;
  removingItem: { type: 'orbiter' | 'lander', planetId: string, index: number } | null;
  hoverTimeoutRef: React.MutableRefObject<ReturnType<typeof setTimeout> | null>;
  setHoveredSlot: (slot: { type: 'orbiter' | 'lander', planetId: string, index: number, rect: DOMRect } | null) => void;
  isInteractive?: boolean;
}

export const PlanetIcon: React.FC<PlanetIconProps> = ({ id, size, planetData, game, interactionState, onOrbit, onLand, handleSlotClick, removingItem, hoverTimeoutRef, setHoveredSlot, isInteractive = true }) => {
  // Logique d'interaction (Orbite / Atterrissage)
  const currentPlayer = game.players[game.currentPlayerIndex];
  const isRobot = currentPlayer.type === 'robot';

  // Trouver l'objet céleste correspondant à l'ID de la planète pour vérifier la position
  const targetObj = [...FIXED_OBJECTS, ...INITIAL_ROTATING_LEVEL1_OBJECTS, ...INITIAL_ROTATING_LEVEL2_OBJECTS, ...INITIAL_ROTATING_LEVEL3_OBJECTS, ...(game.board.solarSystem.extraCelestialObjects || [])].find(o => o.id === id);

  // Vérifier si le joueur a une sonde sur cette planète
  const playerProbe = targetObj && game.board.solarSystem.probes.find(p =>
    p.ownerId === currentPlayer.id &&
    p.state === ProbeState.IN_SOLAR_SYSTEM &&
    p.solarPosition.disk === targetObj.position.disk &&
    p.solarPosition.sector === targetObj.position.sector &&
    p.solarPosition.level === targetObj.level
  );

  // Tutoriel : seul l'emplacement de l'action permise par l'étape en cours est proposé
  const tutorialFocus = useTutorialFocus();
  let canOrbit = false;
  if (playerProbe) {
    if (!currentPlayer.hasPerformedMainAction && !isRobot) {
      canOrbit = ProbeSystem.canOrbit(game, currentPlayer.id, playerProbe.id).canOrbit && tutorialAllows(tutorialFocus, ActionType.ORBIT);
    }
  }

  let canLand = false;
  if (playerProbe) {
    const isBonusLanding = interactionState.type === 'LANDING_PROBE';
    if ((!currentPlayer.hasPerformedMainAction || isBonusLanding) && !isRobot) {
      // Un atterrissage bonus est un choix en cours : jamais filtré par le tutoriel
      canLand = ProbeSystem.canLand(game, currentPlayer.id, playerProbe.id, !isBonusLanding).canLand
        && (isBonusLanding || tutorialAllows(tutorialFocus, ActionType.LAND));
    }
  }

  // Choix d'un emplacement en cours sur cette planète : l'emplacement à prendre est mis en avant (halo qui pulse),
  // les emplacements libres indisponibles sont grisés (les occupés restent à la couleur de leur joueur) ;
  // sinon, tous gardent leur aspect normal
  const choosingSlot = canOrbit || canLand || interactionState.type === 'REMOVING_ORBITER' || interactionState.type === 'REMOVING_LANDER';
  const slotClass = (clickable: boolean, occupied: boolean) => (clickable ? 'seti-slot-highlight' : choosingSlot && !occupied ? 'seti-slot-dimmed' : undefined);

  const renderSatellites = () => {
    if (!planetData || !planetData.satellites || planetData.satellites.length === 0) return null;

    const count = planetData.satellites.length;
    // Centre à 5h (environ 60 degrés, car 3h=0°, 6h=90°)
    const centerAngle = 50;
    const step = 40;
    const startAngle = centerAngle - ((count - 1) * step / 2);

    return planetData.satellites.map((satellite, index) => {
      const satSize = size * 0.25;
      const angleDeg = startAngle + (index * step);

      // Distance du centre: rayon planète + un peu moins pour chevaucher
      const dist = (size / 2) * 0.85;
      const { x, y } = polarToCartesian(0, 0, dist, angleDeg);

      // Conversion en top/left par rapport au coin haut-gauche (0,0) du conteneur
      const top = (size / 2) + y - (satSize / 2);
      const left = (size / 2) + x - (satSize / 2);

      const bonus = satellite.landBonus;
      const probe = satellite.landers && satellite.landers.length > 0 ? satellite.landers[satellite.landers.length - 1] : undefined;
      const player = probe ? game.players.find(p => p.id === probe.ownerId) : null;

      const satelliteSlotOpen = ProbeSystem.canLandOnSlot(game, satellite.id, 0, ProbeSystem.allowsOccupiedLanding(interactionState)).canLand;
      const satelliteAllowed = ProbeSystem.canLandOnSatellite(game, currentPlayer.id, satellite.id, interactionState.type === 'LANDING_PROBE' && interactionState.ignoreSatelliteLimit).canLand;
      const removingLander = interactionState.type === 'REMOVING_LANDER';
      const isSatClickable = removingLander
        ? !removingItem && player?.id === currentPlayer.id && !!onLand
        : satelliteSlotOpen && canLand && !!onLand && satelliteAllowed;

      return (
        <div
          key={`sat-${index}`}
          style={{
            position: 'absolute',
            top: `${top}px`,
            left: `${left}px`,
            width: `${satSize}px`,
            height: `${satSize}px`,
            borderRadius: '50%',
            background: SATELLITE_STYLES[satellite.id] || 'radial-gradient(circle at 30% 30%, #d0d0d0, #808080)',
            // Ombrage : côté nuit en bas à droite, lumière sur le bord en haut à gauche, ombre portée
            boxShadow: `inset ${-satSize * 0.18}px ${-satSize * 0.16}px ${satSize * 0.28}px rgba(0, 0, 0, 0.7), inset ${satSize * 0.05}px ${satSize * 0.05}px ${satSize * 0.1}px rgba(255, 255, 255, 0.3), 2px 2px 6px rgba(0, 0, 0, 0.6)`,
            zIndex: 10 + index,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center'
          }}
        >
          <div className="planet-icon-name">
            {satellite.name}
          </div>

          <svg width="100%" height="100%" viewBox="0 0 40 40" className="svg-visible">
            <g transform="translate(20, 20)" className={slotClass(isSatClickable, !!player)}
              style={{ cursor: isSatClickable ? 'pointer' : 'help', pointerEvents: 'auto', '--slot-glow': SLOT_COLORS.available } as React.CSSProperties} onClick={(e) => {
              if (removingLander) handleSlotClick(e, isSatClickable, onLand, satellite.id, 0, 'lander');
              else if (isSatClickable && onLand) { e.stopPropagation(); setHoveredSlot(null); onLand(satellite.id, 0); }
            }}
              onMouseEnter={(e) => {
                setHoveredSlot({ type: 'lander', planetId: satellite.id, index: 0, rect: e.currentTarget.getBoundingClientRect() });
              }}
              onMouseLeave={() => setHoveredSlot(null)}
            >
              <circle r="10" fill={player?.color || (probe?.ownerId === NEUTRAL_ID ? NEUTRAL_MARKER_COLOR : 'rgba(0,0,0,0.5)')} stroke="rgba(255,255,255,0.9)" strokeWidth="1.5" />
              {!player && (
                <g transform="scale(0.8)">
                  <SvgBonus bonus={bonus} />
                </g>
              )}
            </g>
          </svg>
          {/* Autres gains de la lune (comme sur le plateau : réservations, énergie, Médias, données, traces…) */}
          {!player && hasExtraGains(bonus) && (
            // À 135° (en bas à droite de la lune), comme les gains des cases sur le plateau
            <div className="seti-satellite-gains" style={{ left: `${satSize / 2 + atAngle(satSize / 2, 135).x - 4}px`, top: `${satSize / 2 + atAngle(satSize / 2, 135).y - 4}px` }}>
              <BonusIcons bonus={{ ...bonus, pv: undefined }} size={12} empty={null} tooltips />
            </div>
          )}
        </div>
      );
    });
  };

  const svgMultiplier = id === 'oumuamua' ? 4 : 3;
  return (
    <div style={{ width: `${size}px`, height: `${size}px`, position: 'relative', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
      {id === 'oumuamua' ? (
        // Astéroïde allongé en diagonale ; dans la fenêtre de la planète, il s'étire entre ses emplacements
        <div className="seti-planet-icon-body oumuamua-icon-body" style={{ width: `${size - 4}px`, height: `${size - 4}px` }}>
          <div className="oumuamua-body">
            <OumuamuaSvg width={isInteractive ? (size - 4) * 3.4 : size * 1.5} height={isInteractive ? (size - 4) * 0.8 : size * 0.48} />
          </div>
        </div>
      ) : (
        <div className="seti-planet-icon-body" style={{ width: `${size - 4}px`, height: `${size - 4}px`, overflow: 'visible', borderRadius: 0 }}>
          <PlanetGlobe id={id} size={size - 4} />
        </div>
      )}

      {/* Marqueurs d'orbite et d'atterrissage (Overlay) */}
      {planetData && isInteractive && (
        <svg
          style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: `${size * svgMultiplier}px`,
            height: `${size * svgMultiplier}px`,
            pointerEvents: 'none',
            overflow: 'visible',
            zIndex: 3,
          }}
          viewBox={`-${size * (svgMultiplier / 2)} -${size * (svgMultiplier / 2)} ${size * svgMultiplier} ${size * svgMultiplier}`}
        >
          {/* Définition des slots */}
          {(() => {
            const orbitSlots = planetData.orbitSlots || [];
            const landSlots = planetData.landSlots || [];

            const isOumuamua = planetData.id === 'oumuamua';
            // Gains communs à toutes les cases d'une piste (affichés une fois) et gains propres à chaque case
            const orbitSplit = splitSlotBonuses(orbitSlots);
            const landSplit = splitSlotBonuses(landSlots);
            const orbiterCircleRadius = 15;
            const orbitRadius = size / 2 + (isOumuamua ? 80 : 25);
            const landerCircleRadius = 15;
            const landRadius = isOumuamua ? size * 0.7 : size * 0.3;

            // Calcul des positions des orbiteurs (Arc supérieur)
            const orbitPositions = orbitSlots.map((_, i) => {
              const count = orbitSlots.length;

              // Calculer l'angle pour que les cercles soient collés (ou très proches)
              // step = 2 * asin((r + padding) / R)
              const stepRad = 2 * Math.asin((orbiterCircleRadius + 1) / orbitRadius);
              const stepDeg = stepRad * (180 / Math.PI);

              const centerAngle = 255;
              const totalArcAngle = (count - 1) * stepDeg;
              const startAngle = centerAngle - (totalArcAngle / 2);
              const angleDeg = startAngle + (i * stepDeg);
              const { x, y } = polarToCartesian(0, 0, orbitRadius, angleDeg);

              return {
                x, y,
                angle: angleDeg
              };
            });

            // Calcul des positions des atterrisseurs (Sur la planète)
            const landPositions = landSlots.map((_, i) => {
              const count = landSlots.length;

              const startAngle = 180;
              const endAngle = 300;
              const angleDeg = count > 1
                ? startAngle + (i) * ((endAngle - startAngle) / (count - 1))
                : 240;

              const { x, y } = polarToCartesian(0, 0, landRadius, angleDeg);
              return {
                x, y,
                angle: angleDeg
              };
            });

            return (
              <>
                {/* Dégradé pour le couloir Orbiteurs */}
                {orbitPositions.length > 1 && (
                  <defs>
                    <linearGradient id={`corridor-grad-${planetData.id}`} gradientUnits="userSpaceOnUse" x1={orbitPositions[0].x} y1={orbitPositions[0].y} x2={orbitPositions[orbitPositions.length - 1].x} y2={orbitPositions[orbitPositions.length - 1].y}>
                      <stop offset="0%" stopColor="white" stopOpacity="0.5" />
                      <stop offset="100%" stopColor="white" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                )}

                {/* Dégradé pour le couloir Atterrisseurs */}
                {landPositions.length > 1 && (
                  <defs>
                    <linearGradient id={`land-corridor-grad-${planetData.id}`} gradientUnits="userSpaceOnUse" x1={landPositions[0].x} y1={landPositions[0].y} x2={landPositions[landPositions.length - 1].x} y2={landPositions[landPositions.length - 1].y}>
                      <stop offset="0%" stopColor="white" stopOpacity="0.5" />
                      <stop offset="100%" stopColor="white" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                )}

                {/* Couloir reliant les orbiteurs */}
                {orbitPositions.length > 1 && (() => {
                  const startAngle = orbitPositions[0].angle;
                  const endAngle = orbitPositions[orbitPositions.length - 1].angle;
                  const innerR = orbitRadius - orbiterCircleRadius;
                  const outerR = orbitRadius + orbiterCircleRadius;
                  const innerStart = polarToCartesian(0, 0, innerR, startAngle);
                  const innerEnd = polarToCartesian(0, 0, innerR, endAngle);
                  const outerStart = polarToCartesian(0, 0, outerR, startAngle);
                  const outerEnd = polarToCartesian(0, 0, outerR, endAngle);

                  return (
                    <>
                      <path d={`M ${innerStart.x} ${innerStart.y} A ${innerR} ${innerR} 0 0 1 ${innerEnd.x} ${innerEnd.y}`} fill="none" stroke={`url(#corridor-grad-${planetData.id})`} strokeWidth="2" />
                      <path d={`M ${outerStart.x} ${outerStart.y} A ${outerR} ${outerR} 0 0 1 ${outerEnd.x} ${outerEnd.y}`} fill="none" stroke={`url(#corridor-grad-${planetData.id})`} strokeWidth="2" />
                    </>
                  );
                })()}

                {/* Couloir reliant les atterrisseurs */}
                {landPositions.length > 1 && (() => {
                  const startAngle = landPositions[0].angle;
                  const endAngle = landPositions[landPositions.length - 1].angle;
                  const innerR = landRadius - landerCircleRadius;
                  const outerR = landRadius + landerCircleRadius;
                  const innerStart = polarToCartesian(0, 0, innerR, startAngle);
                  const innerEnd = polarToCartesian(0, 0, innerR, endAngle);
                  const outerStart = polarToCartesian(0, 0, outerR, startAngle);
                  const outerEnd = polarToCartesian(0, 0, outerR, endAngle);

                  return (
                    <>
                      <path d={`M ${innerStart.x} ${innerStart.y} A ${innerR} ${innerR} 0 0 1 ${innerEnd.x} ${innerEnd.y}`} fill="none" stroke={`url(#land-corridor-grad-${planetData.id})`} strokeWidth="2" />
                      <path d={`M ${outerStart.x} ${outerStart.y} A ${outerR} ${outerR} 0 0 1 ${outerEnd.x} ${outerEnd.y}`} fill="none" stroke={`url(#land-corridor-grad-${planetData.id})`} strokeWidth="2" />
                    </>
                  );
                })()}

                {/* Slots Orbiteurs */}
                {orbitSlots.map((_, i) => {
                  const pos = orbitPositions[i];
                  const probe = planetData.orbiters[i];
                  const player = probe ? game.players.find(p => p.id === probe.ownerId) : null;

                  const isRemoving = removingItem?.type === 'orbiter' && removingItem?.planetId === planetData.id && removingItem?.index === i;
                  // Orbiteur posé (joueur, ou neutre de la mise en place à 2 joueurs) : la case est prise, son bonus caché
                  const isOccupied = !!probe;
                  // Pas de limite d'orbiteurs : quand toutes les cases sont prises, la dernière reste ouverte (bonus des suivants)
                  const isNextAvailable = i === Math.min(planetData.orbiters.length, orbitSlots.length - 1);

                  let isClickable = false;
                  if (interactionState.type === 'REMOVING_ORBITER') {
                    isClickable = !removingItem && isOccupied && player?.id === currentPlayer.id && !!onOrbit;
                  } else {
                    isClickable = !removingItem && isNextAvailable && canOrbit && !!onOrbit;
                  }

                  const isFirst = i === 0;
                  const showFullToken = isFirst || isOccupied;

                  return (
                    <g key={`orb-slot-${i}`} transform={`translate(${pos.x}, ${pos.y})`} className={slotClass(isClickable && !removingItem, isOccupied)}
                      style={{ cursor: isClickable ? 'pointer' : 'help', pointerEvents: 'auto', '--slot-glow': SLOT_COLORS.available } as React.CSSProperties}
                      onClick={(e) => handleSlotClick(e, isClickable, onOrbit, planetData.id, i, interactionState.type === 'REMOVING_ORBITER' ? 'orbiter' : undefined)}
                      onMouseEnter={(e) => {
                        if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current); // Garde le tooltip principal ouvert
                        setHoveredSlot({ type: 'orbiter', planetId: planetData.id, index: i, rect: e.currentTarget.getBoundingClientRect() });
                      }}
                      onMouseLeave={() => setHoveredSlot(null)}
                    >
                      {showFullToken ? (
                        <>
                          <circle
                            r={orbiterCircleRadius}
                            fill={player?.color || (probe?.ownerId === NEUTRAL_ID ? NEUTRAL_MARKER_COLOR : '#222')}
                            stroke="#fff"
                            strokeWidth="1.5"
                            style={{
                              transition: 'all 0.5s ease',
                              opacity: isRemoving ? 0 : 1,
                              transform: isRemoving ? 'scale(0)' : 'scale(1)',
                              transformBox: 'fill-box',
                              transformOrigin: 'center'
                            }}
                          />
                          {/* Dans la case : ce qui lui est propre ; à côté de la 1re case : ce que toutes les cases donnent */}
                          {!isOccupied && <SvgSlotBonus bonus={orbitSplit.specific[i]} radius={orbiterCircleRadius} withoutExtras />}
                        </>
                      ) : (
                        <circle
                          r={4}
                          fill={`url(#corridor-grad-${planetData.id})`}
                          style={{
                            transition: 'all 0.5s ease',
                            opacity: isRemoving ? 0 : 1,
                            transform: isRemoving ? 'scale(0)' : 'scale(1)',
                            transformBox: 'fill-box',
                            transformOrigin: 'center'
                          }}
                        />
                      )}
                    </g>
                  );
                })}

                {/* Slots Atterrisseurs */}
                {landSlots.map((_, i) => {
                  const pos = landPositions[i];

                  const probesOnSlot = planetData.landers.filter(p => p.planetSlotIndex === i);
                  const probe = probesOnSlot.length > 0 ? probesOnSlot[probesOnSlot.length - 1] : undefined;
                  const player = probe ? game.players.find(p => p.id === probe.ownerId) : null;
                  const isRemoving = removingItem?.type === 'lander' && removingItem?.planetId === planetData.id && removingItem?.index === i;

                  const isOccupied = !!player;
                  // Emplacement envoyé au moteur : case suivante (au-delà des cases imprimées, depuis la dernière), ou case occupée avec Dragonfly
                  const landTarget = ProbeSystem.landingSlotForClick(game, planetData.id, i, ProbeSystem.allowsOccupiedLanding(interactionState));

                  let isClickable = false;
                  if (interactionState.type === 'REMOVING_LANDER') {
                    isClickable = !removingItem && isOccupied && player?.id === currentPlayer.id && !!onLand;
                  } else {
                    isClickable = !removingItem && landTarget !== null && (canLand || interactionState.type === 'LANDING_PROBE') && !!onLand;
                  }
                  
                  const isFullSlot = i === 0 || (planetData.id === 'mars' && i === 1) || (planetData.id === 'oumuamua' && i === 1) || (planetData.id === 'oumuamua' && i === 2);
                  const showFullToken = isFullSlot || !!player;

                  return (
                    <g key={`land-slot-${i}`} transform={`translate(${pos.x}, ${pos.y})`} className={slotClass(isClickable && !removingItem, isOccupied)}
                      style={{ cursor: isClickable ? 'pointer' : 'help', pointerEvents: 'auto', '--slot-glow': SLOT_COLORS.available } as React.CSSProperties}
                      onClick={(e) => handleSlotClick(e, isClickable, onLand, planetData.id, interactionState.type === 'REMOVING_LANDER' ? i : landTarget ?? i, interactionState.type === 'REMOVING_LANDER' ? 'lander' : undefined)}
                      onMouseEnter={(e) => {
                        if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current); // Garde le tooltip principal ouvert
                        setHoveredSlot({ type: 'lander', planetId: planetData.id, index: i, rect: e.currentTarget.getBoundingClientRect() });
                      }}
                      onMouseLeave={() => setHoveredSlot(null)}
                    >
                      {showFullToken ? (
                        <>
                          <circle
                            r={landerCircleRadius}
                            fill={player?.color || (probe?.ownerId === NEUTRAL_ID ? NEUTRAL_MARKER_COLOR : 'rgba(0,0,0,0.6)')}
                            stroke="rgba(255,255,255,0.8)"
                            strokeWidth="1.5"
                            style={{
                              transition: 'all 0.5s ease',
                              opacity: isRemoving ? 0 : 1,
                              transform: isRemoving ? 'scale(0)' : 'scale(1)',
                              transformBox: 'fill-box',
                              transformOrigin: 'center'
                            }}
                          />
                          {!player && <SvgSlotBonus bonus={landSplit.specific[i]} radius={landerCircleRadius} withoutExtras />}
                        </>
                      ) : (
                        <circle r={4} fill={`url(#land-corridor-grad-${planetData.id})`}
                          style={{
                            transition: 'all 0.5s ease',
                            opacity: isRemoving ? 0 : 1,
                            transform: isRemoving ? 'scale(0)' : 'scale(1)',
                            transformBox: 'fill-box',
                            transformOrigin: 'center'
                          }}
                        />
                      )}
                    </g>
                  );
                })}

                {/* Gains posés à côté des cases (hors de leur zone de survol) : une infobulle par symbole */}
                {[
                  { positions: orbitPositions, split: orbitSplit, radius: orbiterCircleRadius, occupied: (i: number) => !!planetData.orbiters[i] },
                  { positions: landPositions, split: landSplit, radius: landerCircleRadius, occupied: (i: number) => planetData.landers.some(p => p.planetSlotIndex === i) },
                ].map(({ positions, split, radius, occupied }, track) => positions.map((pos, i) => (
                  <g key={`gains-${track}-${i}`} transform={`translate(${pos.x}, ${pos.y})`}>
                    {!occupied(i) && !!split.specific[i].pv && <SvgExtraGains bonus={split.specific[i]} radius={radius} tooltips={isInteractive} />}
                    {i === 0 && <SvgExtraGains bonus={split.common} radius={radius} withPv tooltips={isInteractive} />}
                  </g>
                )))}
              </>
            );
          })()}
        </svg>
      )}

      {/* Satellites */}
      {planetData && isInteractive && renderSatellites()}
    </div>
  );
};
