import { Bonus, Game, InteractionState, Player } from '../../core/types';
import { Choice, Command } from '../../session/commands';
import { ResourceSystem } from '../../systems/ResourceSystem';

/** Modes propres à l'interface (sélection avant la commande, animation) : la partie n'en sait rien */
export type LocalMode = Extract<InteractionState, { type: 'DISCARDING_CARD' | 'TRADING_CARD' | 'ANALYZING' }>;

/** Action Orbite / Atterrissage / Jouer une carte choisie : planètes ou cartes jouables mises en avant */
export type ActionFocus = 'orbit' | 'land' | 'card';

/** Ce que les gestes du joueur lisent de l'écran, et par quoi ils agissent : une commande, un message, une confirmation */
export interface HandlerContext {
  game: Game | null;
  /** Dernière partie connue, à relire après une commande (asynchrone en ligne) */
  gameRef: { readonly current: Game | null };
  interactionState: InteractionState;
  localMode: LocalMode | null;
  setLocalMode: (mode: LocalMode | null) => void;
  /** Cartes sélectionnées pour l'interaction en cours (réservation, défausse pour signaux) */
  selection: string[];
  setSelection: (cardIds: string[]) => void;
  setActionFocus: (focus: ActionFocus | null) => void;
  closeMobileSheet: () => void;
  showMessage: (message: string) => void;
  confirm: (message: string, onConfirm: () => void) => void;
  run: (command: Command, playerId?: string) => Promise<boolean>;
  choose: (choice: Choice) => Promise<boolean>;
}

/**
 * Joueur qui résout l'interaction en cours : celui qu'elle désigne (gain reçu pendant le tour d'un autre joueur, ex.
 * secteur couvert par un robot), sinon le joueur actif
 */
export const actingPlayer = (game: Game, interactionState: InteractionState): Player =>
  game.players.find(p => p.id === interactionState.playerId) ?? game.players[game.currentPlayerIndex];

/** Demande confirmation si le gain serait perdu, même en partie, par le joueur qui le reçoit ; faux s'il n'y a rien à confirmer */
export function confirmLostBonus({ game, interactionState, confirm }: HandlerContext, bonus: Bonus, onConfirm: () => void): boolean {
  const warning = game && ResourceSystem.lostBonusWarning(game, actingPlayer(game, interactionState).id, bonus);
  if (!warning) return false;
  confirm(warning, onConfirm);
  return true;
}
