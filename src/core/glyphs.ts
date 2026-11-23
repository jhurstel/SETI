/**
 * Glyphides (extension) : symboles des jetons Glyphe, noms des cartes en glyphes, séries du décompte, plateau
 * Traduction. Pur (core) : utilisé par les systèmes, les robots et l'interface.
 */
import { Bonus, Game, GlyphState, GlyphSymbol, Player, Species, AlienBoardType } from './types';

/** Les 7 symboles, dans l'ordre du livret */
export const GLYPH_SYMBOLS: readonly GlyphSymbol[] = [
  GlyphSymbol.LUNE, GlyphSymbol.AMPOULE, GlyphSymbol.TRIANGLE, GlyphSymbol.CARRE, GlyphSymbol.ROND, GlyphSymbol.ETOILE, GlyphSymbol.NUAGE,
];

/** Exemplaires de chaque symbole (35 jetons) */
export const GLYPH_COPIES = 5;

/** Lettre de chaque symbole dans le nom d'une carte Glyphides (« TRE LNCA ») */
export const GLYPH_LETTERS: Record<GlyphSymbol, string> = {
  [GlyphSymbol.LUNE]: 'L', [GlyphSymbol.AMPOULE]: 'A', [GlyphSymbol.TRIANGLE]: 'T', [GlyphSymbol.CARRE]: 'C',
  [GlyphSymbol.ROND]: 'R', [GlyphSymbol.ETOILE]: 'E', [GlyphSymbol.NUAGE]: 'N',
};

/** Nom d'une carte Glyphides : uniquement des lettres de symboles et des espaces */
export function isGlyphName(name: string): boolean {
  return /^[LATCREN]+( [LATCREN]+){0,2}$/.test(name);
}

/** Mots d'un nom en glyphes, chacun en symboles */
export function glyphWords(name: string): GlyphSymbol[][] {
  const bySymbol = Object.fromEntries(GLYPH_SYMBOLS.map(s => [GLYPH_LETTERS[s], s])) as Record<string, GlyphSymbol>;
  return name.split(' ').map(word => [...word].map(letter => bySymbol[letter]));
}

/** Symbole lu dans un texte du CSV (« Carré », « carre », « Étoiles ») */
export function parseGlyphSymbol(text: string): GlyphSymbol | undefined {
  const key = text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/s$/, '');
  return GLYPH_SYMBOLS.find(s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '') === key);
}

/** PV d'une série de 1 à 7 symboles différents (décompte final) */
export const GLYPH_SET_POINTS = [0, 1, 3, 5, 8, 11, 15, 20];

/** Séries de symboles différents, aussi grandes que possible (taille de chaque série) */
export function glyphSets(glyphs: GlyphSymbol[]): number[] {
  const counts = GLYPH_SYMBOLS.map(s => glyphs.filter(g => g === s).length);
  const sets: number[] = [];
  while (counts.some(c => c > 0)) {
    sets.push(counts.filter(c => c > 0).length);
    counts.forEach((c, i) => { if (c > 0) counts[i] = c - 1; });
  }
  return sets;
}

/** PV des jetons Glyphe non posés d'un joueur */
export function glyphSetPoints(glyphs: GlyphSymbol[]): number {
  return glyphSets(glyphs).reduce((sum, size) => sum + GLYPH_SET_POINTS[size], 0);
}

/** Nombre de jetons du symbole que le joueur possède le plus (carte de fin de partie) */
export function mostGlyphs(glyphs: GlyphSymbol[]): number {
  return Math.max(0, ...GLYPH_SYMBOLS.map(s => glyphs.filter(g => g === s).length));
}

/** Les deux dispositions de chaque rangée du plateau Traduction (bandeaux tirés au sort) */
export const TRANSLATION_BOTTOM: readonly Bonus[][] = [
  [{ card: 1 }, { media: 1 }, { data: 1 }, { pv: 3 }],
  [{ data: 1 }, { card: 1 }, { pv: 3 }, { media: 1 }],
];
export const TRANSLATION_TOP: readonly Bonus[][] = [
  [{ credits: 1 }, { energy: 1 }, { signalToken: 1 }],
  [{ energy: 1 }, { signalToken: 1 }, { credits: 1 }],
];

/** Emplacements du bas du plateau Traduction (les suivants sont en haut) */
export const TRANSLATION_BOTTOM_SLOTS = 4;

/** Espèce Glyphides de la partie (découverte ou non) */
export function glyphidesOf(game: Game): Species | undefined {
  return game.species.find(s => s.name === AlienBoardType.GLYPHIDES);
}

/** État des jetons Glyphe (après la découverte des Glyphides) */
export function glyphState(game: Game): GlyphState | undefined {
  return glyphidesOf(game)?.glyphs;
}

/** Un emplacement du haut s'ouvre quand les deux emplacements du bas sous lui sont occupés */
export function translationSlotOpen(state: GlyphState, index: number): boolean {
  if (index < TRANSLATION_BOTTOM_SLOTS) return true;
  const left = index - TRANSLATION_BOTTOM_SLOTS;
  return !!state.translation[left]?.glyph && !!state.translation[left + 1]?.glyph;
}

/** Emplacement où un symbole est déchiffré (undefined s'il ne l'est pas) */
export function decipheredSlot(game: Game, symbol: GlyphSymbol): { reward: Bonus; glyph?: GlyphSymbol } | undefined {
  return glyphState(game)?.translation.find(slot => slot.glyph === symbol);
}

/** Ressources rapportées par des symboles Glyphe d'une carte : celles des emplacements déchiffrés ; les autres ne rapportent rien */
export function glyphRewards(game: Game, glyphs: { symbol: GlyphSymbol; amount: number }[]): { rewards: Bonus[]; missing: GlyphSymbol[] } {
  const rewards: Bonus[] = [];
  const missing: GlyphSymbol[] = [];
  glyphs.forEach(({ symbol, amount }) => {
    const slot = decipheredSlot(game, symbol);
    for (let i = 0; i < amount; i++) {
      if (slot) rewards.push(slot.reward);
      else missing.push(symbol);
    }
  });
  return { rewards, missing };
}

/** Le joueur peut déchiffrer ce symbole sur cet emplacement : raison du refus, ou undefined */
export function decipherRefusal(game: Game, player: Player, symbol: GlyphSymbol, slotIndex: number): string | undefined {
  const state = glyphState(game);
  if (!state) return "Les Glyphides n'ont pas été découverts";
  if (!player.glyphs.includes(symbol)) return "Vous n'avez pas ce jeton Glyphe";
  const slot = state.translation[slotIndex];
  if (!slot) return 'Emplacement inconnu';
  if (slot.glyph) return 'Emplacement déjà occupé';
  if (!translationSlotOpen(state, slotIndex)) return 'Les deux emplacements du dessous doivent être occupés';
  if (state.translation.some(s => s.glyph === symbol)) return 'Ce symbole est déjà déchiffré';
  return undefined;
}

/** Groupes de symboles d'un choix « A OU B » (`carre*2,rond|etoile*2,nuage`) */
export function parseGlyphGroups(code: string): { symbol: GlyphSymbol; amount: number }[][] {
  return code.split('|').map(group => group.split(',').map(item => {
    const [name, times] = item.trim().split('*');
    return { symbol: parseGlyphSymbol(name)!, amount: Number(times ?? 1) };
  }));
}
