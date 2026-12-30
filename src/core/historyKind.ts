import type { HistoryEntry, HistoryKind } from './types';

/**
 * Nature d'une ligne d'historique. L'annulation, le découpage en tours et les annonces lisent `kind`, jamais le texte
 * du message : une phrase peut être reformulée sans rien casser. Les lignes d'avant l'ajout de `kind` (anciennes
 * sauvegardes, salles en cours) n'ont que leur texte, figé : c'est le seul endroit où il est encore lu.
 */
export function historyKind(entry: Pick<HistoryEntry, 'kind' | 'message'>): HistoryKind | undefined {
  if (entry.kind || !entry.message.startsWith('---')) return entry.kind;
  if (entry.message.startsWith('--- Tour de')) return 'turn';
  if (entry.message.startsWith('--- Manche ')) return 'round';
  if (entry.message.startsWith('--- FIN DE LA MANCHE')) return 'roundEnd';
  if (entry.message.startsWith('--- DÉCOMPTE FINAL')) return 'finalScoring';
  return 'note';
}

/** Séparateur (début de tour, de manche…) : ni une action, ni une de ses conséquences */
export function isSeparator(entry: Pick<HistoryEntry, 'kind' | 'message'>): boolean {
  const kind = historyKind(entry);
  return kind !== undefined && kind !== 'discovery';
}

/** Numéro de la manche ouverte par un séparateur `round` */
export function roundNumber(entry: Pick<HistoryEntry, 'round' | 'message'>): number {
  return entry.round ?? Number(entry.message.match(/^--- Manche (\d+)/)?.[1]);
}
