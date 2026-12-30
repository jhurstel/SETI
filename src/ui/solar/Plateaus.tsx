import React from 'react';
import { CelestialObject, DISK_NAMES, DiskName, RotationDisk, SectorNumber } from '../../core/types';
import { FIXED_OBJECTS, INITIAL_ROTATING_LEVEL1_OBJECTS, INITIAL_ROTATING_LEVEL2_OBJECTS, INITIAL_ROTATING_LEVEL3_OBJECTS } from '../../core/SolarSystemPosition';
import { SunSvg } from '../components/CelestialBodies';
import { RotationDiskSector } from '../components/RotationDiskSector';
import { calculateObjectPosition, polarToCartesian, RING_WIDTH, SUN_RADIUS } from '../solarGeometry';
import type { PlanetWindowActions } from './PlanetWindow';
import { ProbePiece } from './ProbePiece';
import { SolarObject } from './SolarObject';
import type { SolarBoard } from './solarBoard';

interface PlateauProps {
  board: SolarBoard;
  actions: PlanetWindowActions;
}

const SECTORS = [0, 1, 2, 3, 4, 5, 6, 7];

/** Objets ajoutés en cours de partie (Oumuamua, anomalies) sur le plateau d'un niveau */
const extraObjects = ({ game }: SolarBoard, level: number) => (game.board.solarSystem.extraCelestialObjects || []).filter(o => o.level === level);

/** Sondes et capsules posées sur le plateau d'un niveau */
const Probes: React.FC<{ board: SolarBoard; level: number }> = ({ board, level }) => (
  <>{(board.game.board.solarSystem.probes || []).filter(p => p.solarPosition?.level === level).map(probe => <ProbePiece key={probe.id} board={board} probe={probe} />)}</>
);

/** Plateau fixe : soleil, séparations des 8 secteurs, 5 anneaux (A à E), objets et sondes qui ne tournent pas */
export const FixedPlateau: React.FC<PlateauProps & { hideAnomalies: boolean }> = ({ board, actions, hideAnomalies }) => (
  <div className="seti-fixed-plateau">
    <div className="seti-sun"><SunSvg /></div>
    {/* Séparations : 0° = midi (12h), sens horaire, -90° pour CSS */}
    {SECTORS.map(index => <div key={`sector-${index}`} className="seti-sector-separator" style={{ transform: `translate(-50%, 0%) rotate(${-(360 / 8) * index - 90}deg)` }} />)}
    {Object.keys(DISK_NAMES).map((disk, index) => {
      const outerRadius = SUN_RADIUS + (index + 1) * RING_WIDTH;
      const innerRadius = SUN_RADIUS + index * RING_WIDTH;
      return (
        <React.Fragment key={disk}>
          <div className={`seti-solar-disk disk-${disk}`} style={{ width: `${outerRadius * 2}%`, height: `${outerRadius * 2}%`, zIndex: 2 + index }} />
          {/* Cercle intérieur pour créer l'anneau (masquer l'intérieur) */}
          <div className={`seti-solar-disk-inner disk-${disk}`} style={{ width: `${innerRadius * 2}%`, height: `${innerRadius * 2}%`, zIndex: 2 + index + 0.5 }} />
        </React.Fragment>
      );
    })}
    {[...FIXED_OBJECTS, ...extraObjects(board, 0)]
      .filter(obj => !(hideAnomalies && obj.type === 'anomaly'))
      .map(obj => <SolarObject key={obj.id} board={board} obj={obj} actions={actions} zIndex={10} />)}
    <Probes board={board} level={0} />
  </div>
);

/** Un plateau rotatif : ses anneaux de l'extérieur vers l'intérieur, ses objets, et les chevrons qui annoncent sa rotation */
interface RotatingLevel {
  disks: DiskName[];
  objects: CelestialObject[];
  /** Chevrons adossés à la tuile d'une planète, ou à celle qui est `offset` secteurs plus loin */
  indicators: { planetId: string; offset: number }[];
}

const ROTATING_LEVELS: Record<1 | 2 | 3, RotatingLevel> = {
  1: { disks: ['C', 'B', 'A'], objects: INITIAL_ROTATING_LEVEL1_OBJECTS, indicators: [{ planetId: 'saturn', offset: 0 }, { planetId: 'jupiter', offset: 1 }] },
  2: { disks: ['B', 'A'], objects: INITIAL_ROTATING_LEVEL2_OBJECTS, indicators: [{ planetId: 'mars', offset: 0 }, { planetId: 'mars', offset: 5 }] },
  3: { disks: ['A'], objects: INITIAL_ROTATING_LEVEL3_OBJECTS, indicators: [{ planetId: 'earth', offset: 0 }, { planetId: 'mercury', offset: 0 }] },
};

/** Chevron de rotation (signe >), sur le bord extérieur du disque et vers le bord du secteur */
const RotationIndicator: React.FC<{ obj: CelestialObject; level: number; offset: number }> = ({ obj, level, offset }) => {
  const sector = ((obj.position.sector - 1 + offset) % 8) + 1 as SectorNumber;
  const { sectorCenterAngle, diskIndex } = calculateObjectPosition(obj.position.disk, sector);
  const angle = sectorCenterAngle - (diskIndex === 0 ? 30 : diskIndex === 1 ? 27 : 25);
  const { x, y } = polarToCartesian(0, 0, SUN_RADIUS + (diskIndex + 1) * RING_WIDTH - 1.7, angle);
  return (
    <div
      className={`seti-rotation-indicator level-${level}`}
      style={{ left: `calc(50% + ${x}%)`, top: `calc(50% + ${y}%)`, transform: `translate(-50%, -50%) rotate(${angle + 270}deg)` }}
    >
      &gt;
    </div>
  );
};

/** Plateau rotatif d'un niveau, posé sur les précédents ; `children` : calque entre les anneaux et les sondes */
export const RotatingPlateau: React.FC<React.PropsWithChildren<PlateauProps & { level: 1 | 2 | 3 }>> = ({ board, actions, level, children }) => {
  const { game, angles, selectedProbeId } = board;
  const { disks, objects, indicators } = ROTATING_LEVELS[level];
  return (
    <div className={`seti-rotating-overlay seti-rotating-level-${level}`} style={{ transform: `translate(-50%, -50%) rotate(${angles[level]}deg)` }}>
      {disks.map(diskName => SECTORS.map(sectorIndex => {
        const disk: RotationDisk = { id: `disk${level}${diskName}-${sectorIndex}`, sectorIndex, diskName, level };
        return <RotationDiskSector key={disk.id} obj={disk} zIndex={1} game={game} selectedProbeId={selectedProbeId} />;
      }))}
      {children}
      <Probes board={board} level={level} />
      {/* Les anomalies sont toutes sur le plateau fixe */}
      {[...objects, ...extraObjects(board, level)]
        .filter(obj => obj.type !== 'anomaly')
        .map(obj => <SolarObject key={obj.id} board={board} obj={obj} actions={actions} zIndex={obj.type === 'planet' ? 3 : 2} />)}
      {game.board.solarSystem.nextRingLevel === level && indicators.map(({ planetId, offset }) => {
        const obj = objects.find(o => o.id === planetId);
        return obj && <RotationIndicator key={`${planetId}-${offset}`} obj={obj} level={level} offset={offset} />;
      })}
    </div>
  );
};
