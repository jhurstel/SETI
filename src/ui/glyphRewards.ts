/** Glyphides : ressources des symboles déchiffrés de la partie affichée, pour dessiner les symboles des cartes */
import { createContext, useContext } from 'react';
import { Bonus, Game, GlyphState, GlyphSymbol } from '../core/types';
import { glyphState } from '../core/glyphs';

/**
 * Ressource de chaque symbole déchiffré de la partie affichée (plateau Traduction) ; `null` hors partie (documentation) :
 * les symboles des cartes y sont dessinés seuls, sans ressource ni point d'interrogation.
 */
export type GlyphRewards = Partial<Record<GlyphSymbol, Bonus>>;
export const GlyphRewardsContext = createContext<GlyphRewards | null>(null);

/** Ressources des symboles déchiffrés, une fois par état du plateau Traduction (vide tant que les Glyphides sont inconnus) */
const cache = new WeakMap<GlyphState, GlyphRewards>();
const NONE: GlyphRewards = {};
export function glyphRewardsOf(game: Game): GlyphRewards {
  const state = glyphState(game);
  if (!state) return NONE;
  let rewards = cache.get(state);
  if (!rewards) {
    rewards = Object.fromEntries(state.translation.filter(slot => slot.glyph).map(slot => [slot.glyph!, slot.reward]));
    cache.set(state, rewards);
  }
  return rewards;
}

/** État d'un symbole de carte dans la partie affichée : sa ressource, non déchiffré, ou inconnu (hors partie) */
export function useGlyphReward(symbol: GlyphSymbol): { reward?: Bonus; deciphered?: boolean } {
  const rewards = useContext(GlyphRewardsContext);
  if (!rewards) return {};
  const reward = rewards[symbol];
  return { reward, deciphered: !!reward };
}

