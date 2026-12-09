import React from 'react';
import { AmoebaState, LifeTraceType } from '../../core/types';
import { AMOEBA_SECTIONS, AMOEBA_SLOT_COUNT, nextAmoebaSlot } from '../../core/amoeba';
import { AmoebaSectionSymbol, AmoebaSymbol } from './AmoebaIcons';
import { BonusIcons } from './BonusIcons';
import { SlotTooltip } from './SlotTooltip';
import { SLOT_COLORS } from '../styles/slotColors';
import { AMOEBA_COLORS } from '../styles/amoebaColors';
import { OrganelleToken } from './OrganelleToken';
import { HoverTooltip } from './HoverTooltip';
import './AmoebaBoard.css';

/** Géométrie du dessin (pixels) : taille du plateau, rayons des deux cercles, taille d'un emplacement */
const SIZE = 210;
const CENTER = SIZE / 2;
const OUTER_RADIUS = 78;
const INNER_RADIUS = 34;
const SLOT_SIZE = 36;

/**
 * Angle (degrés, 0 = droite, sens horaire à l'écran) de chaque emplacement : les deux extérieurs d'une section resserrés
 * (22° de part et d'autre de son axe), l'intérieur face à sa section
 */
const SLOT_ANGLES = [-112, -68, 8, 52, 128, 172, -90, 30, 150];
/** Marge du contour d'une section autour de ses emplacements */
const SECTION_MARGIN = 4;
const radiusOf = (slot: number) => (slot < 6 ? OUTER_RADIUS : INNER_RADIUS);
const pointAt = (radius: number, angle: number) => ({
  x: CENTER + radius * Math.cos(angle * Math.PI / 180),
  y: CENTER + radius * Math.sin(angle * Math.PI / 180),
});

/** Flèche de mutation entre un emplacement et le suivant, en arc sur le cercle, écartée des deux emplacements */
const arrowPath = (slot: number): string => {
  const radius = radiusOf(slot);
  const from = SLOT_ANGLES[slot];
  let to = SLOT_ANGLES[nextAmoebaSlot(slot)];
  const clockwise = slot < 6;
  // Sens du parcours : horaire (angles croissants) dehors, antihoraire dedans
  if (clockwise && to < from) to += 360;
  if (!clockwise && to > from) to -= 360;
  const gap = (SLOT_SIZE / 2 + 4) / radius * 180 / Math.PI;
  const start = pointAt(radius, from + (clockwise ? gap : -gap));
  const end = pointAt(radius, to + (clockwise ? -gap : gap));
  return `M ${start.x} ${start.y} A ${radius} ${radius} 0 0 ${clockwise ? 1 : 0} ${end.x} ${end.y}`;
};

/**
 * Contour arrondi d'une section : enveloppe de ses trois emplacements, écartée d'un rayon (côtés décalés vers l'extérieur,
 * arcs autour de chaque emplacement)
 */
const sectionOutline = (color: LifeTraceType): string => {
  let points = AMOEBA_SECTIONS.flatMap((c, slot) => (c === color ? [pointAt(radiusOf(slot), SLOT_ANGLES[slot])] : []));
  // Parcours dans le sens horaire à l'écran (y vers le bas : aire signée positive)
  const area = points.reduce((sum, p, i) => { const q = points[(i + 1) % points.length]; return sum + p.x * q.y - q.x * p.y; }, 0);
  if (area < 0) points = [...points].reverse();
  const radius = SLOT_SIZE / 2 + SECTION_MARGIN;
  const edges = points.map((a, i) => {
    const b = points[(i + 1) % points.length];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const n = { x: (b.y - a.y) / length * radius, y: -(b.x - a.x) / length * radius };
    return { from: { x: a.x + n.x, y: a.y + n.y }, to: { x: b.x + n.x, y: b.y + n.y } };
  });
  return edges.map((edge, i) => {
    const next = edges[(i + 1) % edges.length].from;
    return `${i === 0 ? `M ${edge.from.x} ${edge.from.y} ` : ''}L ${edge.to.x} ${edge.to.y} A ${radius} ${radius} 0 0 1 ${next.x} ${next.y}`;
  }).join(' ') + ' Z';
};

/**
 * Plateau des organites de l'Amibe : 6 emplacements sur le cercle extérieur, 3 sur l'intérieur, à la couleur de leur
 * section (rouge en bas à gauche, jaune en haut, bleue en bas à droite) ; flèches de mutation, horaires dehors,
 * antihoraires dedans ; organites dessinés en grand, avec leur bonus et comment les gagner en infobulle.
 */
export const AmoebaBoard: React.FC<{ state: AmoebaState }> = ({ state }) => (
  <div className="seti-amoeba-board" style={{ width: SIZE, height: SIZE }} data-tutorial="amoeba-board">
    <svg className="seti-amoeba-rings" width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} style={{ width: SIZE, height: SIZE }} aria-hidden="true">
      <defs>
        <marker id="amoeba-arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0 1 L9 5 L0 9 Z" fill="rgba(220, 230, 245, 0.8)" />
        </marker>
      </defs>
      {[LifeTraceType.YELLOW, LifeTraceType.BLUE, LifeTraceType.RED].map(color => (
        <path key={color} d={sectionOutline(color)} className="seti-amoeba-section" style={{ stroke: AMOEBA_COLORS[color] }} />
      ))}
      <circle cx={CENTER} cy={CENTER} r={OUTER_RADIUS} className="seti-amoeba-ring" />
      <circle cx={CENTER} cy={CENTER} r={INNER_RADIUS} className="seti-amoeba-ring" />
      {Array.from({ length: AMOEBA_SLOT_COUNT }, (_, slot) => (
        <path key={slot} d={arrowPath(slot)} className="seti-amoeba-arrow" markerEnd="url(#amoeba-arrow)" />
      ))}
    </svg>
    {Array.from({ length: AMOEBA_SLOT_COUNT }, (_, slot) => {
      const { x, y } = pointAt(radiusOf(slot), SLOT_ANGLES[slot]);
      const color = AMOEBA_SECTIONS[slot] as LifeTraceType;
      const organelle = state.slots[slot];
      // Même modèle que les autres emplacements : état, bonus, puis comment le gagner (bleu) ou pourquoi il est vide (rouge)
      const tooltip = organelle
        ? <SlotTooltip status="Organite" statusColor={AMOEBA_COLORS[color]} value={<BonusIcons bonus={organelle.bonus} size={14} />}
            noteColor={SLOT_COLORS.available}
            note={<>Jouer <AmoebaSymbol color={color} size={13} /> ou <AmoebaSectionSymbol color={color} size={13} /> pour gagner le bonus et muter l'organite</>} />
        : <SlotTooltip status="Emplacement libre" statusColor={SLOT_COLORS.neutral} value="Aucun"
            noteColor={SLOT_COLORS.unavailable} note="Nécessite la mutation d'un organite" />;
      return (
        <HoverTooltip key={slot} content={tooltip} nested className="seti-amoeba-slot help-cursor"
          style={{ left: x - SLOT_SIZE / 2, top: y - SLOT_SIZE / 2, width: SLOT_SIZE, height: SLOT_SIZE, '--section-color': AMOEBA_COLORS[color] } as React.CSSProperties}>
          {organelle ? <OrganelleToken bonus={organelle.bonus} size={SLOT_SIZE - 6} /> : <span className="seti-amoeba-empty" />}
        </HoverTooltip>
      );
    })}
  </div>
);
