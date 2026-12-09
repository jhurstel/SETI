import React from 'react';

/** Couleurs d'Arkhos : coque du vaisseau (cadenas), symboles d'exploration (rouge du livret, or pour la majeure) */
const HULL = '#7fa8c9';
const MINOR = '#e8435a';
const MAJOR = '#e0b84d';
/** Symbole gris de l'en-tête du plateau d'Arkhos (infobulle des cadenas des joueurs) */
const MUTED = '#8a94a3';

/**
 * Symbole d'exploration d'Arkhos, d'après le livret : écusson pointe en bas marqué d'un disque gris ; mineure rouge,
 * majeure dorée (le livret de l'extension ne la montre pas) ; `muted` : gris
 */
export const ExplorationSymbol: React.FC<{ kind: 'minor' | 'major'; size?: number; muted?: boolean }> = ({ kind, size = 16, muted = false }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true" className="seti-exploration-symbol">
    <path d="M3 2.5 H17 Q18.2 2.5 18 3.8 L17.4 9.4 Q17.2 10.6 16.4 11.5 L10.9 17.4 Q10 18.3 9.1 17.4 L3.6 11.5 Q2.8 10.6 2.6 9.4 L2 3.8 Q1.8 2.5 3 2.5 Z"
      fill={muted ? MUTED : kind === 'major' ? MAJOR : MINOR} stroke="#1d2833" strokeWidth="1.1" strokeLinejoin="round" />
    <circle cx="10" cy="8.2" r="3.6" fill="#9aa6b6" stroke="#4a5566" strokeWidth="0.9" />
    <circle cx="9" cy="7.2" r="1.1" fill="rgba(255,255,255,0.6)" />
  </svg>
);

/** Cadenas d'Arkhos (niveaux de sécurité, cartes Sécurité désactivées), avec un nombre facultatif */
export const PadlockIcon: React.FC<{ size?: number; amount?: number; open?: boolean }> = ({ size = 14, amount, open = false }) => (
  <span className="seti-padlock">
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
      <path d={open ? 'M5 7 V3 a3 3 0 0 1 6 0 V4' : 'M5 7 V4.5 a3 3 0 0 1 6 0 V7'} fill="none" stroke={HULL} strokeWidth="1.8" />
      <rect x="3" y="7" width="10" height="8" rx="1.5" fill={HULL} />
      <circle cx="8" cy="11" r="1.3" fill="#1d2833" />
    </svg>
    {amount !== undefined && <span className="seti-padlock-amount">{amount}</span>}
  </span>
);
