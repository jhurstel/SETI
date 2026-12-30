import { useSyncExternalStore } from 'react';

/*
 * Étape en cours d'un choix tenu par l'interface (fenêtre d'une action d'agence : échange, carte préparée…), hors des
 * interactions du moteur : le bandeau d'aide de BoardUI l'affiche à la place du message habituel tant qu'elle est posée.
 */

let current: string | null = null;
const listeners = new Set<() => void>();

export function setLocalChoice(label: string | null): void {
  if (label === current) return;
  current = label;
  listeners.forEach(listener => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Étape du choix local en cours (null : aucun) */
export function useLocalChoice(): string | null {
  return useSyncExternalStore(subscribe, () => current);
}
