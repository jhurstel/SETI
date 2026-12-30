import { useMemo, useRef } from 'react';
import { closeTooltipLater } from '../tooltipStore';

/** Fermeture différée des infobulles du plateau où la souris peut entrer (fenêtre d'une planète, symboles à infobulle) */
export function useHoverDelay(setActiveTooltip: (tooltip: null) => void) {
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  return useMemo(() => {
    /** La souris est sur l'objet ou dans son infobulle : elle reste ouverte */
    const hold = () => { if (timeoutRef.current) clearTimeout(timeoutRef.current); };
    const closeLater = (delay = 300) => { timeoutRef.current = closeTooltipLater(() => setActiveTooltip(null), delay); };
    return { timeoutRef, hold, closeLater };
  }, [setActiveTooltip]);
}

export type HoverDelay = ReturnType<typeof useHoverDelay>;
