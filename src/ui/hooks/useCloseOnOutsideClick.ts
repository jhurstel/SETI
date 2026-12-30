import { RefObject, useEffect } from 'react';

/**
 * Ferme un panneau ouvert quand on clique en dehors (les infobulles, affichées hors du panneau, et la bulle du
 * tutoriel ne comptent pas).
 * Désactivé quand le jeu force le panneau ouvert (ex : technologie à choisir, trace de vie à placer).
 * `ignore` : sélecteur d'éléments hors du panneau dont le clic ne le ferme pas non plus (ses boutons d'ouverture).
 */
export function useCloseOnOutsideClick(ref: RefObject<HTMLElement | null>, isOpen: boolean, close: () => void, enabled: boolean = true, ignore?: string) {
  useEffect(() => {
    if (!isOpen || !enabled) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      // Les infobulles et la bulle du tutoriel (« Suivant »…) ne comptent pas comme un clic ailleurs
      if (!target || ref.current?.contains(target) || target.closest('.seti-tooltip, .seti-tutorial-bubble') || (ignore && target.closest(ignore))) return;
      close();
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [ref, isOpen, close, enabled, ignore]);
}
