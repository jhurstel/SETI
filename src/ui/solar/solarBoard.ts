import React from 'react';
import { CelestialObject, Game, InteractionState, Player, Probe } from '../../core/types';
import type { ActiveTooltip } from '../hooks/useInteractiveTooltip';
import { piecesAt } from './cellPieces';
import type { HoverDelay } from './useHoverDelay';
import type { PlanetSlots } from './usePlanetSlots';

/** Ce que les pièces du plateau (planètes, comètes, sondes…) lisent de la partie et du plateau */
export interface SolarBoard {
  game: Game;
  interactionState: InteractionState;
  /**
   * Joueur qui regarde le plateau (le joueur humain ; en ligne, les autres humains apparaissent comme robots) : les
   * spécimens Mascamites, face cachée, ne lui sont montrés que s'il a le droit de les voir
   */
  viewerId?: string;
  selectedProbeId: string | null;
  setSelectedProbeId: (probeId: string | null) => void;
  /** Angle de rotation de chaque plateau, par niveau (0 : plateau fixe) */
  angles: number[];
  setActiveTooltip: (tooltip: ActiveTooltip | null) => void;
  hover: HoverDelay;
  slots: PlanetSlots;
  /** Éléments des planètes, pour placer leurs fenêtres */
  planetRefs: React.RefObject<Map<string, HTMLDivElement>>;
  onPlanetClick: (planetId: string) => void;
  onMascamiteClick: (planetId: string, tokenIndex: number) => void;
}

export const activePlayer = (game: Game): Player => game.players[game.currentPlayerIndex];

/** Sondes et capsules posées sur la case d'un objet */
export const piecesOnObject = (game: Game, obj: CelestialObject): Probe[] =>
  piecesAt(game.board.solarSystem.probes || [], obj.position.disk, obj.position.sector, obj.level || 0);

/** Sondes et capsules posées sur la même case qu'une sonde (elle comprise) */
export const piecesWith = (game: Game, { solarPosition }: Probe): Probe[] =>
  piecesAt(game.board.solarSystem.probes || [], solarPosition.disk, solarPosition.sector, solarPosition.level || 0);

/** Pièces du joueur en cours parmi celles d'une case ; aucune pendant le tour d'un robot */
export const ownPieces = (game: Game, pieces: Probe[]): Probe[] => {
  const player = activePlayer(game);
  return player.type === 'robot' ? [] : pieces.filter(p => p.ownerId === player.id);
};

/** Sélectionne une pièce du joueur en cours sur la case, la suivante à chaque clic ; faux s'il n'y en a pas */
export function selectOwnPiece({ game, selectedProbeId, setSelectedProbeId, setActiveTooltip }: SolarBoard, pieces: Probe[]): boolean {
  const mine = ownPieces(game, pieces);
  if (mine.length === 0) return false;
  setActiveTooltip(null);
  const current = mine.findIndex(p => p.id === selectedProbeId);
  setSelectedProbeId(mine[(current + 1) % mine.length].id);
  return true;
}
