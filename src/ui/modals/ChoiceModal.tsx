import React, { useEffect, useState } from 'react';
import { HoverTooltip } from '../components/HoverTooltip';
import { setActiveTooltip } from '../tooltipStore';

/**
 * Fenêtre de choix commune (fin de manche, réservation, messages Centauriens, paliers Exertiens, bonus…) :
 * titre, explication, options, et bouton « Voir le plateau » pour masquer la fenêtre le temps de regarder le jeu.
 */
export const ChoiceModal = ({ title, subtitle, status, children, footer, wide = false }: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Ligne d'état au-dessus des options (ex : « Sélectionnées : 1 / 2 ») */
  status?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** Fenêtre large (choix de cartes) */
  wide?: boolean;
}) => {
  const [minimized, setMinimized] = useState(false);
  // Fenêtre ouverte (ou rouverte) : l'infobulle restée ouverte sur le plateau (carte de la main touchée avant de la
  // jouer…) se ferme, sinon elle resterait par-dessus la fenêtre
  useEffect(() => {
    if (!minimized) setActiveTooltip(null);
  }, [minimized]);
  return (
    <>
      <button className={`seti-minimize-modal-btn ${minimized ? 'minimized' : ''}`} onClick={() => setMinimized(!minimized)}>
        {minimized ? 'Revenir au choix' : 'Voir le plateau'}
      </button>
      {!minimized && (
        <div className="seti-modal-overlay">
          <div className={`seti-choice-modal ${wide ? 'wide' : ''}`}>
            <div className="seti-choice-modal-title">{title}</div>
            {subtitle && <div className="seti-choice-modal-subtitle">{subtitle}</div>}
            {status && <div className="seti-choice-modal-status">{status}</div>}
            <div className="seti-choice-modal-options">{children}</div>
            {footer && <div className="seti-choice-modal-footer">{footer}</div>}
          </div>
        </div>
      )}
    </>
  );
};

/**
 * Une option d'une fenêtre de choix : tuile de taille fixe qui montre seulement des symboles (`icon`),
 * le texte (`label`, `detail`) étant dans son infobulle. Sans symbole, le libellé s'affiche dans la tuile.
 * Indisponible, elle est grisée et son infobulle explique pourquoi (ex : « Déjà choisi par R2-D2 »).
 */
export const ChoiceOption = ({ icon, label, detail, onClick, disabled = false, disabledReason, selected = false, done = false }: {
  icon?: React.ReactNode;
  label: React.ReactNode;
  detail?: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  disabledReason?: React.ReactNode;
  selected?: boolean;
  done?: boolean;
}) => (
  <HoverTooltip content={
    <div className="seti-choice-option-tooltip">
      <div className="seti-choice-option-label">{label}</div>
      {detail && <div className="seti-choice-option-detail">{detail}</div>}
      {disabled && disabledReason && <div className="seti-choice-option-reason">{disabledReason}</div>}
    </div>
  }>
    <button
      className={`seti-choice-option ${selected ? 'selected' : ''} ${done ? 'done' : ''}`}
      onClick={onClick}
      disabled={disabled || done}
    >
      {icon ? <span className="seti-choice-option-icon">{icon}</span> : <span className="seti-choice-option-text">{label}</span>}
      {done && <span className="seti-choice-option-check">✓</span>}
    </button>
  </HoverTooltip>
);

/** Bouton d'action en pied de fenêtre (confirmer, passer, terminer…) */
export const ChoiceFooterButton = ({ children, onClick, disabled = false, secondary = false, icon }: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  secondary?: boolean;
  /** Symbole de l'action, devant le libellé (réserver, défausser, échanger…) */
  icon?: React.ReactNode;
}) => (
  <button className={`seti-choice-footer-btn ${secondary ? 'secondary' : ''}`} onClick={onClick} disabled={disabled}>
    {icon && <span className="seti-choice-footer-icon">{icon}</span>}
    {children}
  </button>
);
