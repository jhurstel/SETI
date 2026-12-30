import { useCallback, useRef, useState } from 'react';
import { ActiveTooltip } from '../hooks/useInteractiveTooltip';

/**
 * Infobulles du plateau Alien où la souris peut entrer (danger Exertien, paliers Centauriens, jetons à déchiffrer) : elles
 * sortent du plateau, qui se replierait en quittant le survol ; il reste ouvert (`isOpen`) tant qu'elles sont affichées
 */
export function usePinnedTooltip(setActiveTooltip: (tooltip: ActiveTooltip | null) => void) {
    const closeTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [isOpen, setIsOpen] = useState(false);

    /** La souris est entrée dans l'infobulle : elle ne se ferme plus */
    const hold = () => {
        if (closeTimeout.current) clearTimeout(closeTimeout.current);
    };
    const closeLater = () => {
        closeTimeout.current = setTimeout(() => {
            setActiveTooltip(null);
            setIsOpen(false);
        }, 200);
    };
    const show = (e: React.MouseEvent, content: React.ReactNode, handlers: Partial<ActiveTooltip> = {}) => {
        hold();
        setIsOpen(true);
        setActiveTooltip({ content, rect: e.currentTarget.getBoundingClientRect(), pointerEvents: 'auto', ...handlers });
    };
    /** Infobulle d'une carte de l'espèce : elle garde aussi le plateau ouvert si la souris peut y entrer */
    const setCardTooltip = useCallback((tooltip: ActiveTooltip | null) => {
        setIsOpen(tooltip?.pointerEvents === 'auto');
        setActiveTooltip(tooltip);
    }, [setActiveTooltip]);

    return { isOpen, hold, closeLater, show, setCardTooltip, unpin: () => setIsOpen(false) };
}

export type PinnedTooltip = ReturnType<typeof usePinnedTooltip>;
