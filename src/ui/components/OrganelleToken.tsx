import React from 'react';
import { Bonus } from '../../core/types';
import { BonusIcons } from './BonusIcons';
import './AmoebaBoard.css';

/** Organite de l'Amibe : jeton rond, membrane claire, son bonus au centre */
export const OrganelleToken: React.FC<{ bonus: Bonus; size?: number }> = ({ bonus, size = 30 }) => (
  <span className="seti-organelle-token" style={{ width: size, height: size }} aria-label="Organite">
    <BonusIcons bonus={bonus} size={Math.round(size * 0.5)} empty={null} />
  </span>
);
