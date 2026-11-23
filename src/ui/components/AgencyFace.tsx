import React from 'react';
import { Agency, QuickStartCard, SectorType } from '../../core/types';
import { BonusIcons } from './BonusIcons';
import './AgencyFace.css';

/** Couleur de bandeau de chaque agence (d'après les cartes du livret), par numéro */
const AGENCY_COLORS: Record<number, string> = {
  1: '#e8731c', 2: '#c62f35', 3: '#5d6b5f', 4: '#b1185f', 5: '#1f7fb6', 6: '#4a5a6a',
  7: '#5b3f9e', 8: '#2e8a8a', 9: '#2b4f8c', 10: '#d39b1e', 11: '#1d7a52',
};

/**
 * Face d'une agence (extension) : bandeau au nom et à la couleur de l'agence, ressources de départ et réservations,
 * revenus, capacité passive, action gratuite une fois par manche (marquée utilisée, cliquable si `onAction`).
 */
export const AgencyFace: React.FC<{
  agency: Agency;
  compact?: boolean;
  /** Action gratuite déjà utilisée cette manche */
  actionUsed?: boolean;
  /** Action gratuite déclenchable (plateau du joueur) ; absente : face seule */
  onAction?: () => void;
  /** Raison d'une action gratuite impossible (grisée) */
  actionDisabledReason?: string;
  children?: React.ReactNode;
}> = ({ agency, compact = false, actionUsed = false, onAction, actionDisabledReason, children }) => (
  <div className={`seti-agency-face ${compact ? 'compact' : ''}`} style={{ '--agency-color': AGENCY_COLORS[agency.number] ?? '#3a4a5a' } as React.CSSProperties}>
    <div className="seti-agency-header">
      <span className="seti-agency-name">{agency.name}</span>
      <span className="seti-agency-number">{agency.number}</span>
    </div>
    {!compact && <div className="seti-agency-flavor">{agency.flavor}</div>}
    <div className="seti-agency-row">
      <span className="seti-agency-label">Départ</span>
      <span className="seti-agency-icons">
        <BonusIcons bonus={{ ...agency.start, ...(agency.reservations > 0 ? { revenue: agency.reservations } : {}) }} size={18} empty={null} />
      </span>
    </div>
    <div className="seti-agency-row">
      <span className="seti-agency-label">Revenus</span>
      <span className="seti-agency-icons"><BonusIcons bonus={agency.revenue} size={18} empty={null} /></span>
    </div>
    {agency.passiveText && <div className="seti-agency-passive">{agency.passiveText}</div>}
    {agency.action && (
      <button type="button"
        className={`seti-agency-action ${actionUsed ? 'used' : ''} ${onAction ? 'clickable' : ''}`}
        disabled={!onAction || actionUsed || !!actionDisabledReason}
        onClick={onAction}
        aria-label={`Action gratuite de ${agency.name}`}
      >
        <span className="seti-agency-action-badge">{actionUsed ? '✓' : '1×'}</span>
        <span className="seti-agency-action-text">{agency.actionText}</span>
        {actionDisabledReason && !actionUsed && onAction && <span className="seti-agency-action-reason">{actionDisabledReason}</span>}
      </button>
    )}
    {!agency.action && agency.actionText && <div className="seti-agency-passive">{agency.actionText}</div>}
    {children}
  </div>
);

/** Carte Démarrage rapide : moitié haute (ce qui est posé sans récompense) et moitié basse (ce qui est gagné) */
export const QuickStartFace: React.FC<{ card: QuickStartCard; selected?: boolean; onClick?: () => void }> = ({ card, selected = false, onClick }) => {
  const top = card.top;
  return (
    <button type="button" className={`seti-quickstart-face ${selected ? 'selected' : ''}`} onClick={onClick} disabled={!onClick} aria-pressed={selected}>
      <span className="seti-quickstart-top">
        {top.signals && <BonusIcons bonus={{ signals: [{ amount: top.signals.amount, scope: top.signals.sector as SectorType }] }} size={20} empty={null} />}
        {top.orbiter && <span className="seti-quickstart-text">Orbiteur</span>}
        {top.lifeTrace && <BonusIcons bonus={{ lifetraces: [{ amount: 1, scope: top.lifeTrace }] }} size={20} empty={null} />}
        {!top.signals && !top.orbiter && !top.lifeTrace && <span className="seti-quickstart-text">—</span>}
      </span>
      <span className="seti-quickstart-bottom">
        <BonusIcons bonus={card.bottom} size={18} empty={null} />
        {card.revenueTuck && <span className="seti-quickstart-text">Revenu +1</span>}
      </span>
      <span className="seti-quickstart-name">{card.name}</span>
    </button>
  );
};
