import { useEffect, useRef, useState } from 'react';
import { Game } from '../../core/types';
import { sectorToIndex } from '../../core/SolarSystemPosition';

/** Angle affiché d'un plateau : suit celui de la partie quand il change vraiment (plus d'un degré) */
function useRotationAngle(gameAngle: number): number {
  const [angle, setAngle] = useState(gameAngle);
  const previousRef = useRef(gameAngle);
  useEffect(() => {
    if (Math.abs(gameAngle - previousRef.current) > 1 && Math.abs(gameAngle - angle) > 1) {
      setAngle(gameAngle);
      previousRef.current = gameAngle;
    }
  }, [gameAngle, angle]);
  return angle;
}

/** Angles des trois plateaux rotatifs (ceux de la mise en place tant qu'aucune rotation n'a eu lieu) */
export function useRotationAngles(game: Game): [number, number, number] {
  const solar = game.board.solarSystem;
  return [
    useRotationAngle(solar.rotationAngleLevel1 ?? (sectorToIndex[solar.initialSectorLevel1] || 0) * 45),
    useRotationAngle(solar.rotationAngleLevel2 ?? (sectorToIndex[solar.initialSectorLevel2] || 0) * 45),
    useRotationAngle(solar.rotationAngleLevel3 ?? (sectorToIndex[solar.initialSectorLevel3] || 0) * 45),
  ];
}
