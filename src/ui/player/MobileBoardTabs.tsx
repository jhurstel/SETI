import React, { useCallback, useRef } from 'react';
import { TechnologyCategory } from '../../core/types';
import { MissionCardIcon, TechCategoryIcon } from '../components/ObjectiveSymbol';
import { useCloseOnOutsideClick } from '../hooks/useCloseOnOutsideClick';

/** Plateau du joueur ouvert depuis le système solaire sur mobile */
export type MobileSheet = 'exploration' | 'observation' | 'computer' | 'missions';

const TABS: { id: MobileSheet; label: string; icon: React.ReactNode }[] = [
  { id: 'exploration', label: 'Exploration', icon: <TechCategoryIcon category={TechnologyCategory.EXPLORATION} size={22} /> },
  { id: 'observation', label: 'Observation', icon: <TechCategoryIcon category={TechnologyCategory.OBSERVATION} size={22} /> },
  { id: 'computer', label: 'Informatique', icon: <TechCategoryIcon category={TechnologyCategory.COMPUTING} size={22} /> },
  { id: 'missions', label: 'Missions', icon: <MissionCardIcon size={22} /> },
];

/**
 * Mobile : 4 languettes en bas du système solaire (Exploration, Observation, Informatique, Missions) ; un appui ouvre
 * le plateau correspondant du joueur affiché dans une fenêtre qui monte au-dessus d'elles (`PlayerBoardUI` y déplace la
 * section par portail, dans `setHost`), un nouvel appui ou un appui ailleurs la referme. `forced` : un choix en cours
 * (case de l'ordinateur à choisir) garde la fenêtre ouverte.
 */
export const MobileBoardTabs: React.FC<{
  open: MobileSheet | null;
  forced?: boolean;
  onChange: (sheet: MobileSheet | null) => void;
  setHost: (el: HTMLDivElement | null) => void;
}> = ({ open, forced = false, onChange, setHost }) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => onChange(null), [onChange]);
  useCloseOnOutsideClick(rootRef, open !== null, close, !forced);
  return (
    <div className={`seti-mobile-tabs-root${open ? ' open' : ''}`} ref={rootRef}>
      <div className="seti-mobile-sheet seti-thin-scroll" ref={setHost} />
      <div className="seti-mobile-tabs" role="tablist">
        {TABS.map(tab => (
          <button key={tab.id} type="button" role="tab" aria-selected={open === tab.id} aria-label={tab.label}
            className={`seti-mobile-tab${open === tab.id ? ' active' : ''}`}
            onClick={() => onChange(open === tab.id && !forced ? null : tab.id)}>
            {tab.icon}
          </button>
        ))}
      </div>
    </div>
  );
};
