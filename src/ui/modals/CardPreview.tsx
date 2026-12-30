import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Card } from '../../core/types';
import { CardTooltip } from '../components/CardTooltip';
import { ChoiceFooterButton } from './ChoiceModal';

/**
 * Carte en grand au-dessus de tout (mobile : appui sur une carte d'une fenêtre de choix, de la documentation…), avec
 * une action facultative (« Choisir ») ; un appui hors de la carte ou Échap la referme.
 */
export const CardPreview: React.FC<{ card: Card; onClose: () => void; action?: React.ReactNode }> = ({ card, onClose, action }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return createPortal(
    <div className="seti-card-preview-overlay" onClick={e => { e.stopPropagation(); onClose(); }}>
      <div className="seti-card-preview" onClick={e => e.stopPropagation()}>
        <CardTooltip card={card} />
        <div className="seti-card-preview-actions">
          {action}
          <ChoiceFooterButton secondary onClick={onClose}>Fermer</ChoiceFooterButton>
        </div>
      </div>
    </div>,
    document.body,
  );
};
