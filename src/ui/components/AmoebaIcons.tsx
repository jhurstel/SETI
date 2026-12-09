import React from 'react';
import { LifeTraceType } from '../../core/types';
import { AMOEBA_COLORS } from '../styles/amoebaColors';

/** Cellule Amibe dessinée dans un repère de 40 × 40 (contours irréguliers, noyau clair) */
const AmoebaShape: React.FC<{ fill: string }> = ({ fill }) => (
  <>
    <path d="M20 4 C26 4 27 9 31 10 C37 11 37 18 34 21 C32 24 37 29 33 33 C29 37 24 33 20 35 C15 37 10 35 9 30 C8 26 3 24 5 19 C7 14 5 9 10 7 C14 5 16 4 20 4 Z"
      fill={fill} stroke="#1b1f26" strokeWidth={1.8} strokeLinejoin="round" />
    <path d="M13 13 C16 10 21 10 23 12" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth={1.6} strokeLinecap="round" />
    <circle cx={21} cy={21} r={6} fill="rgba(255,255,255,0.85)" stroke="#1b1f26" strokeWidth={1.2} />
    <circle cx={22.5} cy={19.5} r={2} fill="rgba(27,31,38,0.55)" />
  </>
);

/**
 * Symbole Amibe d'une carte : une cellule à la couleur de la section ; il rapporte un organite au choix de la section.
 */
export const AmoebaSymbol: React.FC<{ color: LifeTraceType; size?: number }> = ({ color, size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 40 40" className="icon-inline" aria-label={`Symbole Amibe ${color.toLowerCase()}`}>
    <AmoebaShape fill={AMOEBA_COLORS[color]} />
  </svg>
);

/** Positions des trois cellules du symbole de section (en haut, en bas à gauche, en bas à droite), réduites de moitié */
const SECTION_CELLS = [{ x: 10, y: 0 }, { x: 0, y: 19 }, { x: 20, y: 19 }];

/**
 * Symbole Amibe de section : trois cellules en triangle ; il rapporte tous les organites de la section (case des pistes,
 * carte ET.74). Couleur quelconque (ET.74 : celle du marqueur retiré) : une cellule de chaque couleur.
 */
export const AmoebaSectionSymbol: React.FC<{ color: LifeTraceType; size?: number }> = ({ color, size = 18 }) => {
  const fills = color === LifeTraceType.ANY
    ? [AMOEBA_COLORS[LifeTraceType.YELLOW], AMOEBA_COLORS[LifeTraceType.RED], AMOEBA_COLORS[LifeTraceType.BLUE]]
    : [AMOEBA_COLORS[color], AMOEBA_COLORS[color], AMOEBA_COLORS[color]];
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className="icon-inline" aria-label={`Symbole Amibe de section ${color.toLowerCase()}`}>
      {SECTION_CELLS.map((cell, i) => (
        <g key={i} transform={`translate(${cell.x} ${cell.y}) scale(0.5)`}><AmoebaShape fill={fills[i]} /></g>
      ))}
    </svg>
  );
};
