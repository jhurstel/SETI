import React from 'react';
import { AmoebaState, LifeTraceType } from '../../core/types';
import { AMOEBA_SECTIONS, AMOEBA_SLOT_COUNT, amoebaSectionName, nextAmoebaSlot } from '../../core/amoeba';
import { ResourceSystem } from '../../systems/ResourceSystem';
import { AmoebaSymbol } from './AmoebaIcons';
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

/** Angle (degrés, 0 = droite, sens horaire à l'écran) de chaque emplacement : extérieurs de 60° en 60°, intérieur face à sa section */
const SLOT_ANGLES = [-120, -60, 0, 60, 120, 180, -90, 30, 150];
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
      const section = amoebaSectionName(color);
      const tooltip = (
        <div className="seti-amoeba-tooltip">
          <div className="seti-amoeba-tooltip-title">{organelle ? 'Organite' : 'Emplacement libre'} <AmoebaSymbol color={color} size={14} /> section {section}</div>
          {organelle && <div>Bonus : {ResourceSystem.formatBonus(organelle.bonus).join(', ')}</div>}
          <div className="seti-amoeba-tooltip-hint">
            {organelle
              ? `Marquer une case de la piste ${section} pour gagner tous les organites de la section, ou un symbole Amibe ${section} d'une carte pour en gagner un ; il mute ensuite.`
              : `Mutation ${slot < 6 ? 'dans le sens horaire (cercle extérieur)' : 'dans le sens antihoraire (cercle intérieur)'}.`}
          </div>
        </div>
      );
      return (
        <HoverTooltip key={slot} content={tooltip} nested className="seti-amoeba-slot help-cursor"
          style={{ left: x - SLOT_SIZE / 2, top: y - SLOT_SIZE / 2, width: SLOT_SIZE, height: SLOT_SIZE, '--section-color': AMOEBA_COLORS[color] } as React.CSSProperties}>
          {organelle ? <OrganelleToken bonus={organelle.bonus} size={SLOT_SIZE - 6} /> : <span className="seti-amoeba-empty" />}
        </HoverTooltip>
      );
    })}
  </div>
);
