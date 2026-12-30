import { useSyncExternalStore } from 'react';
import type { ActiveTooltip } from './hooks/useInteractiveTooltip';

/*
 * Infobulle active de l'écran de jeu, hors de l'état de BoardUI : un survol ne redessine que TooltipLayer,
 * pas tout le plateau (avant : un rendu complet par infobulle ouverte ou fermée, système solaire compris).
 * `setActiveTooltip` est stable : les composants le reçoivent comme avant (prop setActiveTooltip).
 */

let current: ActiveTooltip | null = null;
/** Numéro de la dernière infobulle ouverte (voir closeTooltipLater) */
let generation = 0;
const listeners = new Set<() => void>();

export function setActiveTooltip(tooltip: ActiveTooltip | null): void {
  if (tooltip === current) return;
  if (tooltip) generation++;
  current = tooltip;
  listeners.forEach(listener => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

const snapshot = () => current;

/** Une infobulle est affichée (écran tactile : un nouvel appui sur son élément la referme) */
export function hasActiveTooltip(): boolean {
  return current !== null;
}

/** Infobulle active (null : aucune), relue à chaque changement */
export function useActiveTooltip(): ActiveTooltip | null {
  return useSyncExternalStore(subscribe, snapshot);
}

/**
 * Fermeture différée d'une infobulle (souris sortie de son élément) : annulée si une autre infobulle s'est ouverte
 * entre-temps. Sans cela, quitter une carte d'un plateau refermait, 250 ms plus tard, l'infobulle qu'un autre plateau
 * venait d'ouvrir (écran tactile surtout : l'appui sur un nouvel élément fait d'abord « sortir » du précédent).
 */
export function closeTooltipLater(close: () => void, delay: number): ReturnType<typeof setTimeout> {
  const shown = generation;
  return setTimeout(() => { if (generation === shown) close(); }, delay);
}
