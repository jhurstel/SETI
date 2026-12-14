import React, { useCallback, useRef } from 'react';
import { Game, TechnologyCategory } from '../../core/types';
import { MissionCardIcon, TechCategoryIcon } from '../components/ObjectiveSymbol';
import { PlayerKindIcon } from '../components/PlayerKindIcon';
import { useCloseOnOutsideClick } from '../hooks/useCloseOnOutsideClick';
import { MOBILE_LAYOUT_QUERY, useMediaQuery } from '../hooks/useMediaQuery';

/** Plateau du joueur ouvert depuis le système solaire sur mobile */
export type MobileSheet = 'exploration' | 'observation' | 'computer' | 'missions';

const BOARDS: { id: MobileSheet; label: string; icon: React.ReactNode }[] = [
  { id: 'exploration', label: 'Exploration', icon: <TechCategoryIcon category={TechnologyCategory.EXPLORATION} size={16} /> },
  { id: 'observation', label: 'Observation', icon: <TechCategoryIcon category={TechnologyCategory.OBSERVATION} size={16} /> },
  { id: 'computer', label: 'Informatique', icon: <TechCategoryIcon category={TechnologyCategory.COMPUTING} size={16} /> },
  { id: 'missions', label: 'Missions', icon: <MissionCardIcon size={16} /> },
];

/** Onglets des joueurs (mobile) : un appui sur eux ne referme pas la fenêtre du plateau */
const TABS_SELECTOR = '.seti-mobile-tabs';

/**
 * Mobile : fenêtre du plateau choisi (Exploration, Observation, Informatique, Missions), qui monte par-dessus le bas
 * du système solaire. `PlayerBoardUI` y déplace la section par portail (`setHost`). Un appui ailleurs (hors des
 * onglets) la referme, sauf si `forced` : choix en cours (case de l'ordinateur) ou étape du tutoriel.
 */
export const MobileBoardSheet: React.FC<{
  open: MobileSheet | null;
  forced?: boolean;
  onChange: (sheet: MobileSheet | null) => void;
  setHost: (el: HTMLDivElement | null) => void;
}> = ({ open, forced = false, onChange, setHost }) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => onChange(null), [onChange]);
  useCloseOnOutsideClick(rootRef, open !== null, close, !forced, TABS_SELECTOR);
  return (
    <div className={`seti-mobile-sheet-root${open ? ' open' : ''}`} ref={rootRef}>
      <div className="seti-mobile-sheet seti-thin-scroll" ref={setHost} />
    </div>
  );
};

/**
 * Mobile : onglets des joueurs sous le système solaire, posés sur le cadre du joueur affiché (ses ressources, ses
 * actions et sa main, `.seti-mobile-dock`). L'onglet du joueur affiché porte ses 4 plateaux : un appui en ouvre un
 * (`MobileBoardSheet`), un nouvel appui le referme. Un appui sur l'onglet d'un autre joueur affiche tout son plateau.
 */
export const MobilePlayerTabs: React.FC<{
  game: Game;
  /** Joueur dont le plateau est affiché */
  viewedId: string;
  /** Partie en ligne : joueurs humains d'un autre écran (silhouette humaine) */
  remoteHumanIds?: string[];
  onViewPlayer: (playerId: string) => void;
  open: MobileSheet | null;
  forced?: boolean;
  onChange: (sheet: MobileSheet | null) => void;
}> = ({ game, viewedId, remoteHumanIds, onViewPlayer, open, forced = false, onChange }) => {
  const isMobile = useMediaQuery(MOBILE_LAYOUT_QUERY);
  const activeId = game.players[game.currentPlayerIndex]?.id;
  return (
    // Tutoriel : le plateau du joueur, sur mobile (le plateau entier n'est pas affiché)
    // À 4 joueurs : icône, nom et couronne plus petits, pour que les 4 onglets tiennent dans la largeur
    <div className={`seti-mobile-tabs${game.players.length >= 4 ? ' crowded' : ''}`} role="tablist" data-tutorial={isMobile ? 'player-board' : undefined}>
      {game.players.map((p, index) => {
        const viewed = p.id === viewedId;
        return (
          <div key={p.id} role="tab" aria-selected={viewed}
            className={`seti-mobile-player-tab${viewed ? ' viewed' : ''}${p.id === activeId ? ' active' : ''}`}
            style={{ '--player-color': p.color || '#666' } as React.CSSProperties}
            onClick={() => { if (!viewed) onViewPlayer(p.id); }}>
            <span className="seti-mobile-player-name">
              <PlayerKindIcon player={remoteHumanIds?.includes(p.id) ? { type: 'human' } : p} />
              <span className="seti-mobile-player-label">{p.name}</span>
              {index === game.firstPlayerIndex && <span className="seti-mobile-player-first">👑</span>}
              {p.id === activeId && <span className="seti-player-tab-indicator" />}
            </span>
            {viewed && (
              <span className="seti-mobile-boards">
                {BOARDS.map(board => (
                  <button key={board.id} type="button" aria-label={board.label} aria-pressed={open === board.id}
                    className={`seti-mobile-tab${open === board.id ? ' active' : ''}`}
                    onClick={() => onChange(open === board.id && !forced ? null : board.id)}>
                    {board.icon}
                  </button>
                ))}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
};
