import { CelestialObject, DiskName, DISK_NAMES, SectorNumber } from '../core/types';
import { INITIAL_ROTATING_LEVEL1_OBJECTS, INITIAL_ROTATING_LEVEL2_OBJECTS, INITIAL_ROTATING_LEVEL3_OBJECTS, sectorToIndex } from '../core/SolarSystemPosition';

/**
 * Géométrie du dessin du système solaire (coordonnées SVG, arcs, aspect des secteurs des anneaux).
 * Sert seulement à l'affichage : les règles (positions, rotations, déplacements) sont dans core/SolarSystemPosition.
 */

/** Rayon du soleil et largeur de chaque anneau (A à E), en % du plateau : A de 4 à 12 %, … E de 36 à 44 % */
export const SUN_RADIUS = 4;
export const RING_WIDTH = 8;

// Fonction helper pour calculer la position d'un objet céleste
// Les secteurs sont rendus avec un offset de -90° pour commencer à 12h
export function calculateObjectPosition(disk: DiskName, sector: SectorNumber, rotationAngle: number = 0) {
  const diskIndex = DISK_NAMES[disk];
  const sectorIndex = sectorToIndex[sector];
  const innerRadius = SUN_RADIUS + (diskIndex * RING_WIDTH);
  const outerRadius = SUN_RADIUS + ((diskIndex + 1) * RING_WIDTH);
  const objectRadius = (innerRadius + outerRadius) / 2;
  // Utiliser le même calcul que pour le rendu des secteurs (avec -90° offset)
  const sectorStartAngle = -(360 / 8) * sectorIndex - 90;
  const sectorEndAngle = -(360 / 8) * (sectorIndex + 1) - 90;
  const sectorCenterAngle = (sectorStartAngle + sectorEndAngle) / 2;
  // Appliquer la rotation
  const rotatedAngle = sectorCenterAngle + rotationAngle;
  const { x, y } = polarToCartesian(0, 0, objectRadius, rotatedAngle);
  return { x, y, sectorCenterAngle, diskIndex }
}

export function polarToCartesian(centerX: number, centerY: number, radius: number, angleInDegrees: number) {
  const angleInRadians = (angleInDegrees) * Math.PI / 180.0;
  return {
    x: centerX + (radius * Math.cos(angleInRadians)),
    y: centerY + (radius * Math.sin(angleInRadians))
  }
}

/** Avance d'un caractère du nom d'un secteur (capitales grasses de taille 2,5, espacement 0,5), en unités SVG */
export const SECTOR_NAME_CHAR_ADVANCE = 2.2;

/** Marqueurs des joueurs qui ont couvert un secteur (●, police 2em), écrits à la suite du nom : avance de chacun,
 *  décalage avant le premier et entre les suivants, en unités SVG */
export const SECTOR_MARKER_DOT_ADVANCE = 3.5;
export const SECTOR_MARKER_FIRST_DX = 2;
export const SECTOR_MARKER_NEXT_DX = 0.1;

/** Longueur des marqueurs de couverture écrits à la suite du nom d'un secteur (0 sans marqueur) */
export function sectorMarkersLength(count: number): number {
  return count === 0 ? 0 : SECTOR_MARKER_FIRST_DX + count * SECTOR_MARKER_DOT_ADVANCE + (count - 1) * SECTOR_MARKER_NEXT_DX;
}

/**
 * Angles (degrés) des symboles posés avant le nom d'un secteur, centré sur `centerAngle` le long d'un arc de rayon
 * `radius` : largeur du nom estimée d'après son nombre de caractères, puis un écart, puis les symboles côte à côte,
 * du plus proche du nom au plus éloigné. `reversed` : nom des secteurs du bas, lu dans le sens inverse des angles.
 * `trailingLength` : ce qui suit le nom dans le même texte centré (marqueurs de couverture), qui recule le début du nom.
 */
export function sectorNamePrefixAngles(centerAngle: number, nameLength: number, radius: number, reversed: boolean, count: number, symbolSize: number, trailingLength = 0, gap = 1): number[] {
  const toDegrees = (length: number) => length / radius * 180 / Math.PI;
  const halfName = toDegrees((nameLength * SECTOR_NAME_CHAR_ADVANCE + trailingLength) / 2);
  // Le nom commence (sens de lecture) du côté des angles décroissants en haut, croissants en bas
  const side = reversed ? 1 : -1;
  return Array.from({ length: count }, (_, i) => centerAngle + side * (halfName + toDegrees(gap + symbolSize / 2 + i * (symbolSize + 0.4))));
}

export function describeArc(x: number, y: number, radius: number, startAngle: number, endAngle: number, reverse: boolean = false) {
  const start = polarToCartesian(x, y, radius, endAngle);
  const end = polarToCartesian(x, y, radius, startAngle);
  const largeArcFlag = Math.abs(endAngle - startAngle) <= 180 ? "0" : "1";

  if (reverse) {
    // Sens anti-horaire (Start -> End) pour le texte du bas
    return ["M", end.x, end.y, "A", radius, radius, 0, largeArcFlag, 0, start.x, start.y].join(" ");
  }

  // Sens horaire (End -> Start) pour le texte du haut
  return ["M", start.x, start.y, "A", radius, radius, 0, largeArcFlag, 1, end.x, end.y].join(" ");
}

// Fonction helper pour déterminer le type de secteur (normal, hollow, empty) pour tous les niveaux
export function getSectorType(level: number, disk: DiskName, relativeSector: SectorNumber): 'normal' | 'hollow' | 'empty' {
  let obj: CelestialObject | undefined;

  // Chercher dans le bon tableau selon le niveau
  if (level === 1) {
    obj = INITIAL_ROTATING_LEVEL1_OBJECTS.find(
      o => o.level === level && o.position.disk === disk && o.position.sector === relativeSector
    );
  } else if (level === 2) {
    obj = INITIAL_ROTATING_LEVEL2_OBJECTS.find(
      o => o.level === level && o.position.disk === disk && o.position.sector === relativeSector
    );
  } else if (level === 3) {
    obj = INITIAL_ROTATING_LEVEL3_OBJECTS.find(
      o => o.level === level && o.position.disk === disk && o.position.sector === relativeSector
    );
  }

  if (obj?.type === 'hollow') return 'hollow';
  if (obj?.type === 'empty') return 'empty';
  return 'normal';
}
