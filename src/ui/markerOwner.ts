import { Game } from '../core/types';
import { NEUTRAL_ID } from '../core/expansion';

/** Couleur des marqueurs neutres (signaux, orbiteurs, traces) : gris clair, distinct des 4 couleurs des joueurs */
export const NEUTRAL_MARKER_COLOR = '#a8adb5';

/** Propriétaire d'un marqueur pour l'affichage : un joueur, ou le neutre (extension) ; null s'il n'y en a pas */
export function markerOwner(game: Game, ownerId: string | undefined): { name: string; color: string } | null {
  if (!ownerId) return null;
  if (ownerId === NEUTRAL_ID) return { name: 'Neutre', color: NEUTRAL_MARKER_COLOR };
  return game.players.find(p => p.id === ownerId) ?? null;
}
