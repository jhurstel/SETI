import React, { useRef, useState, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';

/** Positions des infobulles affichées, partagées entre instances pour éviter qu'elles se chevauchent */
interface TooltipPlacement {
  id: string;
  rect: { left: number; top: number; right: number; bottom: number };
}

declare global {
  interface Window {
    __SETI_TOOLTIPS__?: TooltipPlacement[];
  }
}

/** Bord gauche d'une infobulle posée à droite ou à gauche d'une zone (du côté le plus proche de l'élément d'abord) ; undefined sans place */
function sideLeft(zone: DOMRect, target: DOMRect, width: number, viewportWidth: number): number | undefined {
  const gap = 8;
  const right = zone.right + gap + width <= viewportWidth - gap ? zone.right + gap : undefined;
  const left = zone.left - gap - width >= gap ? zone.left - gap - width : undefined;
  return target.left + target.right >= zone.left + zone.right ? right ?? left : left ?? right;
}

export const Tooltip = ({ content, targetRect, pointerEvents = 'none', onMouseEnter, onMouseLeave, disableCollision = false, below = false, avoid }: { content: React.ReactNode, targetRect: DOMRect, pointerEvents?: 'none' | 'auto', onMouseEnter?: () => void, onMouseLeave?: () => void, disableCollision?: boolean, /** Sous l'élément plutôt qu'au-dessus (s'il y a la place) */ below?: boolean, /** Zone à ne pas recouvrir (fenêtre de choix) : infobulle à côté d'elle, du côté de l'élément, s'il y a la place */ avoid?: DOMRect }) => {
  const tooltipRef = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<React.CSSProperties>({ opacity: 0 });
  const tooltipId = useRef(Math.random().toString(36).substr(2, 9));

  useLayoutEffect(() => {
    if (tooltipRef.current && targetRect) {
      const rect = tooltipRef.current.getBoundingClientRect();
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;
      const margin = 8;
      const padding = 10;

      let left = targetRect.left + (targetRect.width / 2) - (rect.width / 2);

      if (left < padding) left = padding;
      if (left + rect.width > viewportWidth - padding) {
        left = viewportWidth - rect.width - padding;
      }

      let top = targetRect.top - rect.height - margin;
      // Sous l'élément de préférence (nom de l'agence : sa face juste en dessous), s'il y a la place
      if (below && targetRect.bottom + margin + rect.height <= viewportHeight - padding) top = targetRect.bottom + margin;

      if (top < padding) {
        const bottomPosition = targetRect.bottom + margin;
        if (bottomPosition + rect.height <= viewportHeight - padding) {
            top = bottomPosition;
        } else {
            if (targetRect.top > (viewportHeight - targetRect.bottom)) {
                top = padding;
            } else {
                top = viewportHeight - rect.height - padding;
            }
        }
      }

      // À côté de la zone à ne pas recouvrir, sinon à côté de l'élément : sa consigne reste lisible
      const side = avoid && (sideLeft(avoid, targetRect, rect.width, viewportWidth) ?? sideLeft(targetRect, targetRect, rect.width, viewportWidth));
      if (side !== undefined) {
        left = side;
        top = targetRect.top;
      }

      // Gestion des superpositions (Collision Detection)
      let finalTop = top;
      let finalLeft = left;
      
      if (!disableCollision) {
        const width = rect.width;
        const height = rect.height;
        
        const others = (window.__SETI_TOOLTIPS__ || []).filter((t) => t.id !== tooltipId.current);
        let collision = true;
        let iterations = 0;

        while (collision && iterations < 10) {
            collision = false;
            const myRect = { left: finalLeft, top: finalTop, right: finalLeft + width, bottom: finalTop + height };
            
            for (const other of others) {
                const otherRect = other.rect;
                if (myRect.left < otherRect.right &&
                    myRect.right > otherRect.left &&
                    myRect.top < otherRect.bottom &&
                    myRect.bottom > otherRect.top) {
                    
                    // Collision détectée : on décale vers le bas
                    finalTop = otherRect.bottom + 5;
                    collision = true;
                    
                    // Si on sort de l'écran en bas, on essaie de décaler à droite
                    if (finalTop + height > viewportHeight - 10) {
                        finalTop = top; // Reset top
                        finalLeft = otherRect.right + 5;
                    }
                    break;
                }
            }
            iterations++;
        }
      }

      // Décalée pour éviter une autre infobulle, elle reste dans l'écran (téléphone surtout)
      finalLeft = Math.max(padding, Math.min(finalLeft, viewportWidth - rect.width - padding));
      finalTop = Math.max(padding, Math.min(finalTop, viewportHeight - rect.height - padding));

      // Enregistrer la position finale
      if (!disableCollision) {
        const registry = window.__SETI_TOOLTIPS__ || [];
        window.__SETI_TOOLTIPS__ = [...registry.filter((t) => t.id !== tooltipId.current), { id: tooltipId.current, rect: { left: finalLeft, top: finalTop, right: finalLeft + rect.width, bottom: finalTop + rect.height } }];
      }

      setStyle({
        top: finalTop,
        left: finalLeft,
        opacity: 1
      });

      const id = tooltipId.current;
      return () => {
          if (!disableCollision) {
            const reg = window.__SETI_TOOLTIPS__ || [];
            window.__SETI_TOOLTIPS__ = reg.filter((t) => t.id !== id);
          }
      };
    }
    return;
  }, [targetRect, content, disableCollision, below, avoid]);

  return createPortal(
    <div
      ref={tooltipRef}
      className="seti-tooltip"
      style={{ pointerEvents, ...style }}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      {content}
    </div>
  , document.body);
};
