import React from 'react';
import { HourglassIcon, TechTileIcon } from './GameIcons';
import { ReservationIcon } from './ObjectiveSymbol';

/**
 * Emplacement d'une tuile Technologie sur une piste du plateau joueur (ordinateur, observation).
 * Toutes les tuiles ont la même taille : le cadre aussi, quel que soit son contenu (centré).
 */
export const TechSpot: React.FC<{
  /** Une technologie occupe l'emplacement */
  acquired?: boolean;
  /** L'emplacement peut être choisi (ex : placer une technologie informatique) */
  selectable?: boolean;
  /** Tuile de cette technologie, dessinée en fond (pâle tant qu'elle n'est pas acquise) */
  tile?: string;
  /** Empruntée ce tour (Turing Systems) : petit sablier ; convertie (Helion Assembly) : symbole Réservation */
  mark?: 'borrowed' | 'converted';
  className?: string;
  onClick?: () => void;
  onMouseOver?: (e: React.MouseEvent) => void;
  onMouseLeave?: () => void;
  children: React.ReactNode;
}> = ({ acquired, selectable, tile, mark, className, onClick, onMouseOver, onMouseLeave, children }) => (
  <div
    className={`seti-tech-spot ${acquired || mark === 'converted' ? 'acquired' : ''} ${selectable ? 'selectable' : ''} ${className ?? ''}`}
    onClick={onClick}
    onMouseOver={onMouseOver}
    onMouseLeave={onMouseLeave}
  >
    {tile && <div className={`seti-tech-spot-tile ${acquired || mark === 'converted' ? 'acquired' : ''}`}><TechTileIcon techId={tile} width={56} height={80} /></div>}
    {children}
    {mark === 'borrowed' && <span className="seti-tech-spot-borrowed"><HourglassIcon size={14} /></span>}
    {mark === 'converted' && <span className="seti-tech-spot-borrowed"><ReservationIcon size={13} /></span>}
  </div>
);
