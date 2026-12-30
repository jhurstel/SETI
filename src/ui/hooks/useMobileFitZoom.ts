import { RefObject, useLayoutEffect } from 'react';
import { MOBILE_LAYOUT_QUERY } from './useMediaQuery';

/** Marge en haut et en bas du panneau ouvert, bandeau ouvert et cadre (styles.css, AlienBoardUI.css) */
const VERTICAL_MARGINS = 10 + 10;
const OPEN_HEADER = 28 + 2;

/**
 * Mobile : réduit le contenu d'un panneau posé en bas du système solaire (plateau Alien) pour qu'il tienne dans la
 * hauteur du plateau, quel que soit l'écran ; jamais plus grand que `maxZoom` (la réduction des autres panneaux).
 * Ailleurs, la feuille de style décide (zoom en ligne retiré).
 */
export function useMobileFitZoom(containerRef: RefObject<HTMLElement | null>, contentRef: RefObject<HTMLElement | null>, maxZoom: number): void {
  useLayoutEffect(() => {
    const container = containerRef.current;
    const content = contentRef.current;
    if (!container || !content || typeof window === 'undefined' || !window.matchMedia) return;
    const mobile = window.matchMedia(MOBILE_LAYOUT_QUERY);
    const area = container.offsetParent as HTMLElement | null;

    const fit = () => {
      if (!mobile.matches || !area) { content.style.zoom = ''; return; }
      content.style.zoom = String(maxZoom);
      const children = Array.from(content.children);
      if (children.length === 0) return;
      // Hauteur affichée du contenu à la réduction maximale (ses enfants ne sont pas tronqués par le panneau replié)
      const top = children[0].getBoundingClientRect().top;
      const bottom = Math.max(...children.map(child => child.getBoundingClientRect().bottom));
      const padding = parseFloat(getComputedStyle(content).paddingTop) * 2 * maxZoom;
      const height = bottom - top + padding;
      const available = area.clientHeight - VERTICAL_MARGINS - OPEN_HEADER;
      if (height > available && height > 0) content.style.zoom = String(Math.max(0.3, maxZoom * available / height));
    };

    fit();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => fit());
    if (area) observer.observe(area);
    Array.from(content.children).forEach(child => observer.observe(child));
    mobile.addEventListener?.('change', fit);
    return () => {
      observer.disconnect();
      mobile.removeEventListener?.('change', fit);
    };
  });
}
