import React, { useRef, useState } from 'react';
import { useCloseTooltipOnClick } from '../hooks/useCloseTooltipOnClick';

/** Emplacement d'orbite ou d'atterrissage d'une planète ou d'une lune */
type PlanetSlot = { type: 'orbiter' | 'lander', planetId: string, index: number };

/** Durée de l'animation de retrait d'un orbiteur ou d'un atterrisseur */
const REMOVAL_MS = 500;

/** Emplacement survolé et clic sur un emplacement (avec l'animation de retrait) dans les fenêtres des planètes */
export function usePlanetSlots() {
  const [hoveredSlot, setHoveredSlot] = useState<PlanetSlot & { rect: DOMRect } | null>(null);
  useCloseTooltipOnClick(() => setHoveredSlot(null));
  const [removingItem, setRemovingItem] = useState<PlanetSlot | null>(null);
  const processingRef = useRef(false);

  const handleSlotClick = (
    e: React.MouseEvent,
    isClickable: boolean,
    actionFn: ((planetId: string, index: number) => void) | undefined,
    planetId: string,
    index: number,
    removalType?: PlanetSlot['type'],
  ) => {
    if (processingRef.current || !isClickable || !actionFn) return;
    e.stopPropagation();
    // La fenêtre de la planète se ferme avant que la souris ne quitte l'emplacement : son infobulle aussi
    setHoveredSlot(null);
    if (!removalType) {
      actionFn(planetId, index);
      return;
    }
    processingRef.current = true;
    setRemovingItem({ type: removalType, planetId, index });
    setTimeout(() => {
      actionFn(planetId, index);
      setRemovingItem(null);
      processingRef.current = false;
    }, REMOVAL_MS);
  };

  return { hoveredSlot, setHoveredSlot, removingItem, handleSlotClick };
}

export type PlanetSlots = ReturnType<typeof usePlanetSlots>;
