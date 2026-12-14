import React from 'react';
import { DocumentationIcon, FullscreenIcon, SettingsIcon } from '../components/GameIcons';
import { useFullscreen } from '../hooks/useFullscreen';

/**
 * Plein écran (si le navigateur le permet), documentation et paramètres : icônes de même taille, alignées. À droite des
 * onglets des joueurs sur ordinateur, à droite du toast au-dessus du système solaire sur mobile.
 */
export const HeaderIcons: React.FC<{
  className?: string;
  onDocumentationClick: () => void;
  onSettingsClick: () => void;
  handleTooltipHover: (e: React.MouseEvent, content: React.ReactNode) => void;
  handleTooltipLeave: () => void;
}> = ({ className, onDocumentationClick, onSettingsClick, handleTooltipHover, handleTooltipLeave }) => {
  const fullscreen = useFullscreen();
  const tip = (label: string) => (e: React.MouseEvent) => handleTooltipHover(e, <div className="seti-tooltip-content">{label}</div>);
  return (
    <div className={`seti-header-icons${className ? ` ${className}` : ''}`}>
      {fullscreen.supported && (
        <button type="button" onClick={fullscreen.toggle} className="seti-header-icon-btn" aria-label={fullscreen.active ? 'Quitter le plein écran' : 'Plein écran'}
          onMouseEnter={tip(fullscreen.active ? 'Quitter le plein écran' : 'Plein écran')} onMouseLeave={handleTooltipLeave}>
          <FullscreenIcon exit={fullscreen.active} />
        </button>
      )}
      <button type="button" onClick={onDocumentationClick} className="seti-header-icon-btn" aria-label="Documentation"
        onMouseEnter={tip('Documentation')} onMouseLeave={handleTooltipLeave}>
        <DocumentationIcon />
      </button>
      <button type="button" onClick={onSettingsClick} className="seti-header-icon-btn" aria-label="Paramètres"
        onMouseEnter={tip('Paramètres')} onMouseLeave={handleTooltipLeave}>
        <SettingsIcon />
      </button>
    </div>
  );
};
