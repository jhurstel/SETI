import React from 'react';
import { LifeTraceType } from '../../core/types';
import { AMOEBA_COLORS } from '../styles/amoebaColors';

/**
 * Symbole Amibe : cellule aux contours irréguliers (pseudopodes), à la couleur de la section, noyau clair. Sur une case de
 * piste, il rapporte les organites de toute la section ; sur une carte, un organite au choix de la section.
 */
export const AmoebaSymbol: React.FC<{ color: LifeTraceType; size?: number }> = ({ color, size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 40 40" className="icon-inline" aria-label={`Symbole Amibe ${color.toLowerCase()}`}>
    <path d="M20 4 C26 4 27 9 31 10 C37 11 37 18 34 21 C32 24 37 29 33 33 C29 37 24 33 20 35 C15 37 10 35 9 30 C8 26 3 24 5 19 C7 14 5 9 10 7 C14 5 16 4 20 4 Z"
      fill={AMOEBA_COLORS[color]} stroke="#1b1f26" strokeWidth={1.8} strokeLinejoin="round" />
    <path d="M13 13 C16 10 21 10 23 12" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth={1.6} strokeLinecap="round" />
    <circle cx={21} cy={21} r={6} fill="rgba(255,255,255,0.85)" stroke="#1b1f26" strokeWidth={1.2} />
    <circle cx={22.5} cy={19.5} r={2} fill="rgba(27,31,38,0.55)" />
  </svg>
);
