import React from 'react';
import { glyphState } from '../../core/glyphs';
import { ActionType, CelestialObject, Game, GamePhase, GlyphSymbol, InteractionState, MascamitesToken, Planet, ProbeState } from '../../core/types';
import { ProbeSystem } from '../../systems/ProbeSystem';
import { ResourceSystem } from '../../systems/ResourceSystem';
import { SpeciesSystem } from '../../systems/SpeciesSystem';
import { BonusIcons } from '../components/BonusIcons';
import { OumuamuaSvg, PlanetGlobe } from '../components/CelestialBodies';
import { MascamiteIcon } from '../components/GameIcons';
import { GlyphToken } from '../components/GlyphIcon';
import { PLANET_GLYPH_HINT } from '../components/PlanetIcon';
import { calculateObjectPosition, polarToCartesian } from '../solarGeometry';
import { PLANET_SIZES, PLANET_STYLES } from '../styles/celestialStyles';
import { tutorialAllows, useTutorialFocus } from '../tutorialFocus';
import { findPlanet } from './planets';
import { activePlayer, piecesOnObject, selectOwnPiece, SolarBoard } from './solarBoard';

/** Rotation propre d'Oumuamua sur sa case (degrés) */
const OUMUAMUA_TILT = 60;

/** La planète est-elle à cliquer : retrait d'un orbiteur ou d'un atterrisseur, lancement, orbite ou atterrissage possible */
function canInteractWith(game: Game, interactionState: InteractionState, obj: CelestialObject, planet: Planet | undefined, tutorialFocus: ReturnType<typeof useTutorialFocus>): boolean {
  const player = activePlayer(game);
  if (interactionState.type === 'REMOVING_ORBITER') return !!planet?.orbiters.some(p => p.ownerId === player.id);
  if (interactionState.type === 'REMOVING_LANDER') {
    // Planète où le joueur a un atterrisseur, sur elle ou sur une de ses lunes (carte 84)
    const bodies = ProbeSystem.landerBodies(game, player.id);
    return bodies.includes(obj.id) || !!planet?.satellites?.some(s => bodies.includes(s.id));
  }
  if (player.hasPerformedMainAction || player.type === 'robot' || game.phase === GamePhase.SETUP || game.phase === GamePhase.FINAL_SCORING) return false;
  if (obj.id === 'earth') return ProbeSystem.canLaunchProbe(game, player.id).canLaunch && tutorialAllows(tutorialFocus, ActionType.LAUNCH_PROBE);
  const probe = player.probes.find(p =>
    p.ownerId === player.id &&
    p.state === ProbeState.IN_SOLAR_SYSTEM &&
    p.solarPosition.disk === obj.position.disk &&
    p.solarPosition.sector === obj.position.sector &&
    p.solarPosition.level === obj.level
  );
  if (!probe) return false;
  return (ProbeSystem.canOrbit(game, player.id, probe.id).canOrbit && tutorialAllows(tutorialFocus, ActionType.ORBIT))
    || (ProbeSystem.canLand(game, player.id, probe.id).canLand && tutorialAllows(tutorialFocus, ActionType.LAND));
}

/** Orbiteurs : un point à la couleur du joueur par orbiteur, répartis sur l'anneau et tournant autour de la planète */
const OrbiterRing: React.FC<{ game: Game; planet: Planet; size: number }> = ({ game, planet, size }) => (
  <div className="seti-planet-orbit-ring" style={{ width: `${size + 15}px`, height: `${size + 15}px` }}>
    <div className="seti-planet-orbiters">
      {planet.orbiters.map((probe, i) => {
        const color = game.players.find(p => p.id === probe.ownerId)?.color || '#8888ff';
        return (
          <div key={probe.id} className="seti-planet-orbiter-arm" style={{ transform: `rotate(${(360 / planet.orbiters.length) * i}deg)` }}>
            <div className="seti-planet-orbiter" style={{ background: color, boxShadow: `0 0 3px ${color}` }} />
          </div>
        );
      })}
    </div>
  </div>
);

/** Anneau fixe et anneau qui s'agrandit, comme pour les slots de signaux */
const InteractionRings: React.FC<{ size: number }> = ({ size }) => (
  <>
    <div className="seti-planet-interaction-ring" style={{ width: `${size + 10}px`, height: `${size + 10}px` }} />
    <div className="seti-planet-interaction-ring seti-pulse-green" style={{ width: `${size + 10}px`, height: `${size + 10}px` }} />
  </>
);

/**
 * Glyphides : jeton de la planète, à la même place dans la case quelle que soit la rotation des disques (vers
 * l'extérieur, en avant dans le sens de lecture), symbole tenu droit malgré la rotation du disque (et celle d'Oumuamua)
 */
const PlanetGlyph: React.FC<{ glyph: GlyphSymbol; size: number; sectorAngle: number; turned: number }> = ({ glyph, size, sectorAngle, turned }) => {
  const offset = polarToCartesian(0, 0, size / 2 + 8, sectorAngle - 40);
  return (
    <span className="solar-planet-glyph" style={{ top: `calc(50% + ${offset.y}px)`, left: `calc(50% + ${offset.x}px)`, transform: `translate(-50%, -50%) rotate(${-turned}deg)` }}>
      <GlyphToken symbol={glyph} hint={PLANET_GLYPH_HINT} size={18} />
    </span>
  );
};

/** Spécimen Mascamite posé sur la planète, face cachée pour qui n'a pas le droit de le voir */
const SpecimenToken: React.FC<{ board: SolarBoard; planetId: string; token: MascamitesToken; index: number; position: { x: number; y: number } }> = ({ board, planetId, token, index, position }) => {
  const { game, interactionState, viewerId, hover, setActiveTooltip, onMascamiteClick } = board;
  const isClickable = (interactionState.type === 'COLLECTING_SPECIMEN' && interactionState.planetId === planetId)
    || (interactionState.type === 'CONSULTING_SPECIMEN' && SpeciesSystem.consultablePlanets(game, activePlayer(game).id, interactionState).includes(planetId));
  const visible = !!viewerId && SpeciesSystem.canSeeSpecimens(game, viewerId, planetId);
  return (
    <div
      className={`solar-specimen-token ${isClickable ? 'clickable' : ''}`}
      style={{ top: `calc(50% + ${position.y}px)`, left: `calc(50% + ${position.x}px)` }}
      onClick={(e) => {
        if (isClickable) { e.stopPropagation(); onMascamiteClick(planetId, index); }
      }}
      onMouseEnter={(e) => {
        e.stopPropagation();
        hover.hold();
        // Infobulle où la souris peut entrer : chaque gain a la sienne
        setActiveTooltip({
          content: (
            <div className="solar-specimen-tooltip">
              <div className="solar-specimen-title">Spécimen Mascamite</div>
              <div className="solar-tooltip-bonus">
                {visible
                  ? (ResourceSystem.formatBonus(token.bonus).length > 0 ? <BonusIcons bonus={token.bonus} size={16} tooltips /> : 'Aucune récompense')
                  : 'Spécimen inconnu (face cachée)'}
              </div>
            </div>
          ),
          rect: e.currentTarget.getBoundingClientRect(),
          pointerEvents: 'auto',
          onMouseEnter: hover.hold,
          onMouseLeave: () => setActiveTooltip(null),
        });
      }}
      onMouseLeave={(e) => {
        e.stopPropagation();
        hover.closeLater(250);
      }}
    >
      <MascamiteIcon size={16} hidden={!visible} />
    </div>
  );
};

/** Planète du système solaire : globe, orbiteurs, jetons posés dessus, anneau vert quand elle est à cliquer */
export const PlanetBody: React.FC<{
  board: SolarBoard;
  obj: CelestialObject;
  zIndex: number;
  mouse: { onMouseEnter: (e: React.MouseEvent<HTMLElement>) => void; onMouseLeave: () => void };
}> = ({ board, obj, zIndex, mouse }) => {
  const { game, interactionState, planetRefs } = board;
  // Tutoriel : seules les actions permises par l'étape en cours font clignoter la Terre ou une planète
  const tutorialFocus = useTutorialFocus();
  const isOumuamua = obj.id === 'oumuamua';
  const { sectorCenterAngle, ...center } = calculateObjectPosition(obj.position.disk, obj.position.sector);
  const { x, y } = isOumuamua ? polarToCartesian(0, 0, 24, sectorCenterAngle + 14) : center;
  const size = PLANET_SIZES[obj.id] || 24;
  const glyph = glyphState(game)?.onPlanets[obj.id];
  const planet = findPlanet(game, obj.id);
  const specimens = planet?.mascamiteTokens ?? [];

  /** Sélectionne la sonde ou la capsule du joueur qui s'y trouve (la suivante à chaque clic), sinon l'action de la planète */
  const handleClick = () => {
    const removing = interactionState.type === 'REMOVING_ORBITER' || interactionState.type === 'REMOVING_LANDER';
    if (removing || !selectOwnPiece(board, piecesOnObject(game, obj))) board.onPlanetClick(obj.id);
  };

  return (
    <div
      className="seti-planet"
      ref={(el) => {
        if (el) planetRefs.current.set(obj.id, el);
        else planetRefs.current.delete(obj.id);
      }}
      style={{
        top: `calc(50% + ${y}%)`,
        left: `calc(50% + ${x}%)`,
        width: `${size}px`,
        height: `${size}px`,
        zIndex,
        pointerEvents: board.selectedProbeId ? 'none' : 'auto',
        filter: 'drop-shadow(0 0 1px rgba(255,255,255,0.4))',
        transform: isOumuamua ? `translate(-50%, -50%) rotate(${OUMUAMUA_TILT}deg)` : PLANET_STYLES[obj.id]?.transform,
      }}
      data-tap-tooltip
      {...mouse}
      onClick={handleClick}
    >
      {!!planet?.orbiters?.length && <OrbiterRing game={game} planet={planet} size={size} />}
      {canInteractWith(game, interactionState, obj, planet, tutorialFocus) && <InteractionRings size={size} />}
      <div className="seti-planet-globe">
        {isOumuamua ? <OumuamuaSvg width={(size - 4) * 2.8} height={(size - 4) * 0.6} /> : <PlanetGlobe id={obj.id} size={size - 4} />}
      </div>
      {glyph && <PlanetGlyph glyph={glyph} size={size} sectorAngle={sectorCenterAngle} turned={board.angles[obj.level || 0] + (isOumuamua ? OUMUAMUA_TILT : 0)} />}
      {specimens.map((token, i) => (
        <SpecimenToken key={`masc-${i}`} board={board} planetId={obj.id} token={token} index={i}
          position={polarToCartesian(0, 0, specimens.length === 1 ? 0 : size * 0.35, (360 / specimens.length) * i - 90)} />
      ))}
    </div>
  );
};
