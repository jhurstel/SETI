import { RefObject, useEffect, useState } from 'react';

/** Diamètre de l'anneau extérieur (E) rapporté au côté du plateau */
const OUTER_RING_RATIO = 0.88;
/** Taille (px) en dessous de laquelle le plateau est dessiné à cette taille puis réduit en entier (proportions gardées) */
const MIN_BOARD_RENDER_SIZE = 700;

/**
 * Côté du plateau, carré, dans son conteneur. Planètes, sondes, astéroïdes, comètes et chevrons ont une taille fixe en
 * pixels : sur un petit écran (mobile), le plateau est dessiné à `renderSize` puis réduit en entier de `scale`
 */
export function useBoardSize(containerRef: RefObject<HTMLElement | null>) {
  const [size, setSize] = useState(0);
  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      for (const { contentRect: { width, height } } of entries) {
        // L'anneau extérieur (88 % du plateau) occupe toute la hauteur (le toast est au-dessus du panneau) ;
        // les marges vides du carré peuvent déborder du conteneur
        setSize(Math.min(width, height / OUTER_RING_RATIO));
      }
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [containerRef]);
  const renderSize = Math.max(size, MIN_BOARD_RENDER_SIZE);
  return { size, renderSize, scale: size / renderSize };
}
