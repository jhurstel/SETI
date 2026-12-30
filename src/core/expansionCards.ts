import { Bonus, Card, FreeActionType, Game, Mission, Player, ProbeState, RevenueType } from './types';
import { handCards } from './hand';

/*
 * Cartes du paquet principal de l'extension (main_ext1.csv) : options des cartes à choix, sans dépendance vers les
 * règles (lues par PlayCardEffects, InteractionChoices, les robots et l'interface).
 */

/** EXT.2 : symboles d'action gratuite proposés, dans l'ordre du choix (MENU) */
export const EXPANSION_FREE_ACTION_SYMBOLS = [FreeActionType.MEDIA, FreeActionType.DATA, FreeActionType.MOVEMENT] as const;

/** Gain d'un symbole d'action gratuite du jeu de base (actions gratuites de EXT.2 et EXT.20) */
const BASE_FREE_ACTIONS: Partial<Record<FreeActionType, Bonus>> = {
  [FreeActionType.MOVEMENT]: { movements: 1 },
  [FreeActionType.DATA]: { data: 1 },
  [FreeActionType.MEDIA]: { media: 1 },
  [FreeActionType.PV_MOVEMENT]: { pv: 1, movements: 1 },
  [FreeActionType.PV_DATA]: { pv: 1, data: 1 },
  [FreeActionType.TWO_MEDIA]: { media: 2 },
};

/** Gain d'une action gratuite multiplié (absent : pas une action gratuite du jeu de base) */
export function freeActionTimes(freeAction: FreeActionType, times: number): Bonus | undefined {
  const gain = BASE_FREE_ACTIONS[freeAction];
  if (!gain) return undefined;
  return Object.fromEntries(Object.entries(gain).map(([key, value]) => [key, (value as number) * times])) as Bonus;
}

/** EXT.2 : cartes de la main dont le coin Action gratuite porte ce symbole */
export function cardsWithSymbol(player: Player, symbol: FreeActionType): Card[] {
  return handCards(player).filter(card => card.freeAction === symbol);
}

/** EXT.20 : cartes non extraterrestres de la main, avec une action gratuite du jeu de base */
export function tripleActionCards(player: Player): Card[] {
  return handCards(player).filter(card => !card.id.startsWith('ET.') && BASE_FREE_ACTIONS[card.freeAction] !== undefined);
}

/** EXT.28 : ressource du revenu d'une carte, gagnée une fois (crédit, énergie, carte piochée…) */
export function revenueGain(card: Card): Bonus {
  switch (card.revenue) {
    case RevenueType.CREDIT: return { credits: 1 };
    case RevenueType.ENERGY: return { energy: 1 };
    case RevenueType.CARD: return { card: 1 };
    case RevenueType.DATA: return { data: 1 };
    case RevenueType.MEDIA: return { media: 1 };
    default: return {};
  }
}

/** EXT.29 : missions du joueur dont aucun cercle n'est recouvert */
export function unaccomplishedMissions(player: Player): Mission[] {
  return player.missions.filter(m => !m.completed && m.completedRequirementIds.length === 0 && !!m.originalCard);
}

/** EXT.19 : planètes où le joueur a un orbiteur */
export function ownOrbiterPlanets(game: Game, playerId: string): string[] {
  return game.board.planets.filter(p => p.orbiters.some(o => o.ownerId === playerId)).map(p => p.id);
}

/**
 * Carte de l'extension qui ne rapporterait rien si elle était jouée maintenant (EXT.19, 20, 27, 29) : message
 * d'avertissement à confirmer avant de la jouer, ou null. La carte jouée ne compte pas dans la main.
 */
export function playCardWarning(game: Game, player: Player, card: Card): string | null {
  const codes = new Set(card.passiveEffects.map(e => e.type));
  const nothing = 'la carte ne rapportera rien. Voulez-vous continuer ?';
  if (codes.has('ENERGY_PER_PROBE_IF_NO_ENERGY')) {
    if (player.energy > 0) return `Vous avez encore de l'énergie : ${nothing}`;
    if (!player.probes.some(p => p.state === ProbeState.IN_SOLAR_SYSTEM)) return `Vous n'avez aucune sonde dans l'espace : ${nothing}`;
  }
  if (codes.has('ORBITER_TO_PROBE') && ownOrbiterPlanets(game, player.id).length === 0) return `Vous n'avez aucun orbiteur : ${nothing}`;
  const others = { ...player, cards: player.cards.filter(c => c.id !== card.id) };
  if (codes.has('DISCARD_FOR_FREE_ACTION_X3') && tripleActionCards(others).length === 0) return `Vous n'avez aucune autre carte à défausser pour son action gratuite : ${nothing}`;
  if (codes.has('TAKE_BACK_MISSION') && unaccomplishedMissions(player).length === 0) return `Vous n'avez aucune mission non accomplie : ${nothing}`;
  return null;
}
