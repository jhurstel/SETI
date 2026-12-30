import type { Game } from '../core/types';
import { getRandomState, withRandomState } from '../core/random';
import { trace } from '../core/trace';
import { TurnManager } from '../engine/TurnManager';
import { AITurn, AIStep } from './AITurn';
import type { AIEndTurn, AIWorkerRequest, AIWorkerResponse } from './aiWorkerProtocol';

/**
 * Calculs des robots avec le générateur de leur partie : chaque calcul repart de `game.rngState` et rend l'état
 * atteint, que l'application de l'étape (GameSession.applyRobotStep) reprend. Le calcul peut donc se faire ailleurs
 * (Web Worker du navigateur, worker_thread du serveur) ou plus tard, sans dépendre de ce qui a tiré entre-temps.
 */
export function computeStep(game: Game): { step: AIStep; rngState: number } {
  try {
    const { result, rngState } = withRandomState(game.rngState, () => AITurn.playStep(game));
    return { step: result, rngState };
  } catch (error) {
    reportFailure(game, error);
    // La session termine le tour du robot : une erreur de calcul ne bloque pas la partie
    return { step: { kind: 'FAILED' }, rngState: game.rngState ?? getRandomState() };
  }
}

export function computeEndTurn(game: Game): { end: AIEndTurn; rngState: number } {
  try {
    const { result, rngState } = withRandomState(game.rngState, () => AITurn.endTurn(game));
    return { end: result, rngState };
  } catch (error) {
    reportFailure(game, error);
    // Joueur suivant sans vérifier les paliers de score : ils le seront à la fin de son prochain tour
    const { result, rngState } = withRandomState(game.rngState, () => TurnManager.advance(game));
    return { end: result, rngState };
  }
}

/** Note l'échec d'un calcul de robot ; une partie sans joueur courant n'est pas jouable : l'erreur est relancée */
function reportFailure(game: Game, error: unknown): void {
  const player = game.players[game.currentPlayerIndex];
  if (!player) throw error;
  trace.error(`[AI] ${player.name} : calcul impossible, tour terminé de force :`, error);
}

/** Où se font les calculs des robots : sur place, ou dans un fil séparé (même résultat) */
export interface RobotComputer {
  playStep(game: Game): Promise<{ step: AIStep; rngState: number }>;
  endTurn(game: Game): Promise<{ end: AIEndTurn; rngState: number }>;
}

/** Calculs faits sur place (tests, repli si un fil séparé est indisponible) */
export const localRobotComputer: RobotComputer = {
  playStep: async game => computeStep(game),
  endTurn: async game => computeEndTurn(game),
};

/** Réponse d'un fil de calcul à une demande (Web Worker du navigateur, worker_thread du serveur) */
export function answerRobotRequest(request: AIWorkerRequest): AIWorkerResponse {
  const { id, kind, game } = request;
  // L'état envoyé avec la demande prime (partie d'une ancienne sauvegarde sans rngState)
  const withState = { ...game, rngState: request.rngState };
  try {
    if (kind === 'playStep') {
      const { step, rngState } = computeStep(withState);
      return { id, kind, step, rngState };
    }
    const { end, rngState } = computeEndTurn(withState);
    return { id, kind, end, rngState };
  } catch (error) {
    return { id, kind, error: error instanceof Error ? error.message : String(error), rngState: request.rngState };
  }
}
