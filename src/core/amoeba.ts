/**
 * Amibe (extension) : géométrie du plateau des organites, mise en place et mutation. Pur (core) : utilisé par les systèmes,
 * les robots et l'interface.
 *
 * 9 emplacements : 0 à 5 sur le cercle extérieur, dans le sens horaire en partant du haut à gauche ; 6 à 8 sur le cercle
 * intérieur (6 en haut, 7 en bas à droite, 8 en bas à gauche). Sections : jaune en haut (0, 1, 6), bleue en bas à droite
 * (2, 3, 7), rouge en bas à gauche (4, 5, 8).
 */
import { AlienBoardType, AmoebaState, Bonus, Game, LifeTraceType, Organelle, Species } from './types';

/** Emplacements du cercle extérieur et du cercle intérieur */
export const AMOEBA_OUTER_SLOTS = [0, 1, 2, 3, 4, 5] as const;
export const AMOEBA_INNER_SLOTS = [6, 7, 8] as const;
export const AMOEBA_SLOT_COUNT = 9;

/** Couleur de section de chaque emplacement */
export const AMOEBA_SECTIONS: readonly LifeTraceType[] = [
  LifeTraceType.YELLOW, LifeTraceType.YELLOW, LifeTraceType.BLUE, LifeTraceType.BLUE, LifeTraceType.RED, LifeTraceType.RED,
  LifeTraceType.YELLOW, LifeTraceType.BLUE, LifeTraceType.RED,
];

/** Emplacement suivant dans le sens de mutation : horaire sur le cercle extérieur, antihoraire sur l'intérieur (6 → 8 → 7 → 6) */
export function nextAmoebaSlot(slot: number): number {
  if (slot < 6) return (slot + 1) % 6;
  return slot === 6 ? 8 : slot === 8 ? 7 : 6;
}

/** Emplacements de départ des organites : extérieurs rouges et jaunes, intérieur bleu */
export const AMOEBA_START_SLOTS: readonly number[] = [4, 5, 0, 1, 7];

/** Les 5 organites, avant mélange */
export const ORGANELLE_BONUSES: readonly Bonus[] = [{ pv: 2 }, { pv: 4 }, { media: 1 }, { data: 1 }, { card: 1 }];

/** Couleur d'un symbole Amibe écrit dans le CSV (« Amibe rouge », « amibe_jaune », « Amibes bleues ») */
export function parseAmoebaColor(text: string): LifeTraceType | undefined {
  const match = /^amibes?[\s_]+(rouge|jaune|bleu)/i.exec(text.trim());
  if (!match) return undefined;
  const color = match[1].toLowerCase();
  return color === 'rouge' ? LifeTraceType.RED : color === 'jaune' ? LifeTraceType.YELLOW : LifeTraceType.BLUE;
}

/** Nom d'une section, accordé (« rouge », « jaune », « bleue ») */
export const amoebaSectionName = (color: LifeTraceType): string => (color === LifeTraceType.BLUE ? 'bleue' : color.toLowerCase());

/** Espèce Amibe de la partie (découverte ou non) */
export function amoebaOf(game: Game): Species | undefined {
  return game.species.find(s => s.name === AlienBoardType.AMIBE);
}

/** Plateau des organites (après la découverte de l'Amibe) */
export function amoebaState(game: Game): AmoebaState | undefined {
  return amoebaOf(game)?.amoeba;
}

/** Organites d'une section, avec leur emplacement, dans l'ordre des emplacements */
export function sectionOrganelles(state: AmoebaState, color: LifeTraceType): { slot: number; organelle: Organelle }[] {
  return state.slots.flatMap((organelle, slot) => (organelle && AMOEBA_SECTIONS[slot] === color ? [{ slot, organelle }] : []));
}

/**
 * Mutation : les organites désignés avancent ensemble d'un emplacement dans le sens de leur cercle. Un organite saute les
 * emplacements occupés par un organite qui ne bouge pas ; ceux qui bougent libèrent d'abord leur place (déplacement
 * simultané), puis chacun prend, dans l'ordre de leurs emplacements d'origine, le premier emplacement libre après le sien.
 * Rend un nouveau tableau d'emplacements (celui reçu n'est pas modifié).
 */
export function mutateOrganelles(slots: readonly (Organelle | null)[], movingIds: readonly string[]): (Organelle | null)[] {
  const moving = new Set(movingIds);
  const result = slots.map(organelle => (organelle && moving.has(organelle.id) ? null : organelle));
  slots.forEach((organelle, origin) => {
    if (!organelle || !moving.has(organelle.id)) return;
    let target = nextAmoebaSlot(origin);
    while (result[target] && target !== origin) target = nextAmoebaSlot(target);
    result[target] = organelle;
  });
  return result;
}
