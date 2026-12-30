import React from 'react';
import { CelestialObject, LifeTraceType } from '../../core/types';
import { BonusIcons } from '../components/BonusIcons';
import { AsteroidFieldSvg, CometSvg } from '../components/CelestialBodies';
import { AnomalyIcon } from '../components/GameIcons';
import { calculateObjectPosition } from '../solarGeometry';
import { ObjectTooltip } from './ObjectTooltip';
import { PlanetBody } from './PlanetBody';
import type { PlanetWindowActions } from './PlanetWindow';
import type { SolarBoard } from './solarBoard';

interface SolarObjectProps {
  board: SolarBoard;
  obj: CelestialObject;
  actions: PlanetWindowActions;
  zIndex: number;
}

/** Survol d'un objet : son infobulle ; une sonde sélectionnée laisse passer la souris vers les cases accessibles */
const objectMouse = (board: SolarBoard, obj: CelestialObject, actions: PlanetWindowActions) => ({
  onMouseEnter: (e: React.MouseEvent<HTMLElement>) => {
    board.hover.hold();
    board.setActiveTooltip({
      content: <ObjectTooltip board={board} obj={obj} actions={actions} />,
      rect: e.currentTarget.getBoundingClientRect(),
      // La souris peut entrer dans l'infobulle (symboles avec la leur), sauf celle de la Terre
      ...(obj.id !== 'earth' ? { onMouseEnter: board.hover.hold, onMouseLeave: () => board.hover.closeLater(), pointerEvents: 'auto' as const } : {}),
    });
  },
  onMouseLeave: () => board.hover.closeLater(),
});

const ANOMALY_COLORS: Record<LifeTraceType, string> = {
  [LifeTraceType.RED]: '#ff6b6b',
  [LifeTraceType.BLUE]: '#4a9eff',
  [LifeTraceType.YELLOW]: '#ffd700',
  [LifeTraceType.ANY]: '#fff',
};
/** Décalage du jeton d'une anomalie vers l'extérieur (% du plateau) */
const ANOMALY_OFFSET = 7;

/** Jeton d'une anomalie : anneau de distorsion à sa couleur (anneau pointillé qui tourne), récompense au centre */
const AnomalyToken: React.FC<SolarObjectProps> = ({ board, obj, actions, zIndex }) => {
  if (!obj.anomalyData) return null;
  const { x, y, sectorCenterAngle } = calculateObjectPosition(obj.position.disk, obj.position.sector);
  const direction = (sectorCenterAngle - 90) * Math.PI / 180;
  const color = ANOMALY_COLORS[obj.anomalyData.color] || '#fff';
  return (
    <div
      className="seti-anomaly"
      style={{
        top: `calc(50% + ${y + ANOMALY_OFFSET * Math.sin(direction)}%)`,
        left: `calc(50% + ${x + ANOMALY_OFFSET * Math.cos(direction)}%)`,
        width: '34px',
        height: '34px',
        zIndex,
        position: 'absolute',
        transform: 'translate(-50%, -50%)',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        cursor: 'help',
        pointerEvents: board.selectedProbeId ? 'none' : 'auto',
        filter: `drop-shadow(0 0 4px ${color})`,
      }}
      data-tap-tooltip
      {...objectMouse(board, obj, actions)}
    >
      <AnomalyIcon color={color} size={34} className="solar-anomaly-svg" />
      <div className="solar-anomaly-token">
        <BonusIcons bonus={obj.anomalyData.bonus} size={11} empty={null} />
      </div>
    </div>
  );
};

/** Comète ou nuage d'astéroïdes : dessin centré sur la case */
const SmallObject: React.FC<React.PropsWithChildren<SolarObjectProps & { width: number; height: number }>> = ({ board, obj, actions, zIndex, width, height, children }) => {
  const { x, y } = calculateObjectPosition(obj.position.disk, obj.position.sector);
  return (
    <div
      className="seti-celestial-object"
      style={{
        top: `calc(50% + ${y}%)`,
        left: `calc(50% + ${x}%)`,
        width: `${width}px`,
        height: `${height}px`,
        zIndex,
        pointerEvents: board.selectedProbeId ? 'none' : 'auto',
      }}
      data-tap-tooltip
      {...objectMouse(board, obj, actions)}
    >
      {children}
    </div>
  );
};

const Comet: React.FC<SolarObjectProps> = props => {
  const { disk, sector } = props.obj.position;
  // Direction tangentielle dans le sens horaire (croissant 1→8) : angle - 90°
  const tailAngle = calculateObjectPosition(disk, sector).sectorCenterAngle - 90;
  return (
    <SmallObject {...props} width={20} height={20}>
      {/* Repère centré sur l'objet et tourné dans le sens de la queue ; le noyau est à l'avant */}
      <div className="seti-comet-anchor" style={{ transform: `rotate(${tailAngle}deg)` }}>
        <CometSvg length={disk === 'A' ? 30 : disk === 'B' ? 50 : 70} />
      </div>
    </SmallObject>
  );
};

/** Nuage d'astéroïdes : plus large vers l'extérieur, même dessin à chaque fois (graine : identifiant de l'objet) */
const AsteroidField: React.FC<SolarObjectProps> = props => {
  const { id, position: { disk } } = props.obj;
  const count = disk === 'A' ? 6 : disk === 'B' ? 8 : 10;
  const spread = disk === 'A' ? 10 : disk === 'B' ? 15 : 20;
  const seed = id.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
  return (
    <SmallObject {...props} width={spread * 3} height={spread * 2}>
      <AsteroidFieldSvg width={spread * 3} height={spread * 2} count={count} seed={seed} />
    </SmallObject>
  );
};

/** Objet du système solaire, dessiné selon son type (rien pour une case vide ou creuse) */
export const SolarObject: React.FC<SolarObjectProps> = props => {
  const { board, obj, actions, zIndex } = props;
  switch (obj.type) {
    case 'planet': return <PlanetBody board={board} obj={obj} zIndex={zIndex} mouse={objectMouse(board, obj, actions)} />;
    case 'comet': return <Comet {...props} />;
    case 'asteroid': return <AsteroidField {...props} />;
    case 'anomaly': return <AnomalyToken {...props} />;
    default: return null;
  }
};
