import { RefObject, useCallback, useEffect, useRef, useState } from 'react';

/** Zoom du plateau : échelle et décalage (en pixels du conteneur, origine en haut à gauche) */
export interface BoardZoom { scale: number; x: number; y: number }

const IDENTITY: BoardZoom = { scale: 1, x: 0, y: 0 };
const MAX_SCALE = 4;

/** Décalage borné : le plateau zoomé couvre toujours le conteneur (pas de vide sur un bord) */
function clampZoom(zoom: BoardZoom, width: number, height: number): BoardZoom {
  if (zoom.scale <= 1.02) return IDENTITY;
  const minX = width * (1 - zoom.scale);
  const minY = height * (1 - zoom.scale);
  return { scale: zoom.scale, x: Math.min(0, Math.max(minX, zoom.x)), y: Math.min(0, Math.max(minY, zoom.y)) };
}

/** Transformation CSS d'un zoom (vide à 1×) */
export function zoomTransform(zoom: BoardZoom): string | undefined {
  return zoom.scale > 1 ? `translate3d(${zoom.x}px, ${zoom.y}px, 0) scale(${zoom.scale})` : undefined;
}

/**
 * Zoom au pincement du plateau du système solaire (écran tactile), à la place du zoom de la page : celui-ci laissait
 * les infobulles et la bulle du tutoriel (position fixe) à côté de leur cible, et redessinait mal le plateau réduit.
 * Deux doigts : zoom autour du point entre les doigts ; un doigt, plateau zoomé : déplacement ; plateau à 1× : un doigt
 * fait défiler la page comme avant (passage d'un écran à l'autre).
 * Fluidité : pendant le geste, la transformation est posée directement sur `contentRef` (une fois par image, classe
 * `pinching` : calque composité, animations en pause) sans redessiner le plateau React ; l'état n'est mis à jour qu'à
 * la fin du geste.
 */
export function useBoardPinchZoom(containerRef: RefObject<HTMLElement | null>, contentRef: RefObject<HTMLElement | null>) {
  const [zoom, setZoom] = useState<BoardZoom>(IDENTITY);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let gesture: { startZoom: BoardZoom; dist: number; midX: number; midY: number } | null = null;
    let pan: { startZoom: BoardZoom; x: number; y: number; moved: boolean } | null = null;
    // Zoom en cours de geste (pas encore dans l'état React), image demandée, rectangle du conteneur au début du geste
    let live: BoardZoom | null = null;
    let frame = 0;
    let rect: DOMRect | null = null;

    const local = (t: Touch) => {
      const r = rect ?? el.getBoundingClientRect();
      return { x: t.clientX - r.left, y: t.clientY - r.top };
    };
    const paint = () => {
      frame = 0;
      const content = contentRef.current;
      if (content && live) content.style.transform = zoomTransform(live) ?? '';
    };
    const apply = (next: BoardZoom) => {
      const r = rect ?? el.getBoundingClientRect();
      live = clampZoom(next, r.width, r.height);
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const begin = () => {
      rect = el.getBoundingClientRect();
      contentRef.current?.classList.add('pinching');
    };
    const finish = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      const content = contentRef.current;
      content?.classList.remove('pinching');
      if (live) {
        if (content) content.style.transform = zoomTransform(live) ?? '';
        zoomRef.current = live;
        setZoom(live);
      }
      live = null;
      rect = null;
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        begin();
        const base = live ?? zoomRef.current;
        const a = local(e.touches[0]);
        const b = local(e.touches[1]);
        gesture = { startZoom: base, dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, midX: (a.x + b.x) / 2, midY: (a.y + b.y) / 2 };
        pan = null;
      } else if (e.touches.length === 1 && zoomRef.current.scale > 1) {
        begin();
        const p = local(e.touches[0]);
        pan = { startZoom: zoomRef.current, x: p.x, y: p.y, moved: false };
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (gesture && e.touches.length === 2) {
        e.preventDefault();
        const a = local(e.touches[0]);
        const b = local(e.touches[1]);
        const { startZoom, dist, midX, midY } = gesture;
        const scale = Math.min(MAX_SCALE, Math.max(1, startZoom.scale * Math.hypot(a.x - b.x, a.y - b.y) / dist));
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        // Le point du plateau sous les doigts au départ reste sous les doigts
        const k = scale / startZoom.scale;
        apply({ scale, x: mx - (midX - startZoom.x) * k, y: my - (midY - startZoom.y) * k });
      } else if (pan && e.touches.length === 1) {
        const p = local(e.touches[0]);
        const dx = p.x - pan.x;
        const dy = p.y - pan.y;
        if (!pan.moved && Math.hypot(dx, dy) < 6) return;
        pan.moved = true;
        e.preventDefault();
        apply({ scale: pan.startZoom.scale, x: pan.startZoom.x + dx, y: pan.startZoom.y + dy });
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) gesture = null;
      if (e.touches.length === 0) {
        pan = null;
        finish();
      } else if (e.touches.length === 1 && !pan && (live ?? zoomRef.current).scale > 1) {
        // Un doigt levé pendant le pincement : l'autre continue en déplacement
        const p = local(e.touches[0]);
        pan = { startZoom: live ?? zoomRef.current, x: p.x, y: p.y, moved: true };
      }
    };

    // iOS : pas de zoom de la page par geste sur le plateau
    const onGesture = (e: Event) => e.preventDefault();

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd);
    el.addEventListener('touchcancel', onTouchEnd);
    el.addEventListener('gesturestart', onGesture);
    el.addEventListener('gesturechange', onGesture);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      el.removeEventListener('gesturestart', onGesture);
      el.removeEventListener('gesturechange', onGesture);
    };
  }, [containerRef, contentRef]);

  const reset = useCallback(() => {
    if (contentRef.current) contentRef.current.style.transform = '';
    setZoom(IDENTITY);
  }, [contentRef]);
  return { zoom, reset };
}
