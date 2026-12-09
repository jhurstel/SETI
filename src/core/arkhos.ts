/**
 * Arkhos (extension) : niveaux de sécurité du vaisseau, cadenas, cartes Sécurité et cartes Exploration. Pur (core) :
 * utilisé par les systèmes, les robots et l'interface.
 *
 * Plateau du vaisseau : 3 colonnes (rouge, jaune, bleue) de 4 cases ; la case d'index N d'une colonne est au niveau de
 * sécurité N et demande N cadenas. Un cadenas = une carte Sécurité désactivée (de n'importe quelle couleur).
 */
import { AlienBoardType, ArkhosState, Bonus, Card, ExplorationCard, Game, LifeTraceType, Player, SectorType, Species, TechnologyCategory } from './types';

/** Nombre de cartes Sécurité distribuées à chaque joueur (une par couleur) */
export const SECURITY_CARD_COUNT = 3;

/** Cartes Exploration : paquet formé de 5 cartes, les autres mises de côté */
export const EXPLORATION_DECK_SIZE = 5;

/** Gains de chaque niveau de sécurité, les mêmes dans les trois colonnes (index = niveau = cadenas requis) */
export const ARKHOS_LEVEL_BONUSES: readonly Bonus[] = [
  { pv: 2, explorationMinor: 1 },
  { explorationMinor: 2 },
  { pv: 5, explorationMinor: 1 },
  { pv: 7, explorationMinor: 1 },
];

/** Couleur de trace de chaque carte Sécurité, d'après son nom (Scan Extérieur, Manœuvre de Proximité, Entrée en Force) */
export function securityCardColor(card: Card): LifeTraceType {
  const name = card.name.toLowerCase();
  if (name.includes('scan')) return LifeTraceType.RED;
  if (name.includes('manoeuvre') || name.includes('manœuvre')) return LifeTraceType.BLUE;
  return LifeTraceType.YELLOW;
}

/** Une carte est-elle une carte Sécurité d'Arkhos ? (ET.76 à ET.87) */
export function isSecurityCard(card: Card): boolean {
  const match = /^ET\.(\d+)$/.exec(card.id);
  return !!match && Number(match[1]) >= 76 && Number(match[1]) <= 87;
}

/** Cadenas d'un joueur : ses cartes Sécurité désactivées (0 avant la distribution) */
export function padlocksOf(player: Player): number {
  return player.arkhosSecurity ? SECURITY_CARD_COUNT - player.arkhosSecurity.length : 0;
}

/** Refus d'une case du vaisseau de ce niveau pour ce joueur (undefined : accessible) */
export function levelRefusal(player: Player, level: number): string | undefined {
  const padlocks = padlocksOf(player);
  if (level <= padlocks) return undefined;
  const missing = level - padlocks;
  return `${level} cadenas : désactivez encore ${missing} carte${missing > 1 ? 's' : ''} Sécurité`;
}

/** Carte Sécurité encore devant le joueur, de cette couleur */
export function securityCardOfColor(player: Player, color: LifeTraceType): Card | undefined {
  return player.arkhosSecurity?.find(card => securityCardColor(card) === color);
}

/** Espèce Arkhos de la partie (découverte ou non) */
export function arkhosOf(game: Game): Species | undefined {
  return game.species.find(s => s.name === AlienBoardType.ARKHOS);
}

/** Paquet Exploration (avant la découverte : les 9 cartes sont de côté) */
export function arkhosState(game: Game): ArkhosState | undefined {
  return arkhosOf(game)?.arkhos;
}

/** Nom affiché d'une carte Exploration (« Exploration 3 ») */
export const explorationName = (card: ExplorationCard): string => `Exploration ${card.id.replace(/^EXP\./, '')}`;

/**
 * Récompense écrite dans `arkhos_exploration.csv` (« 1 PV + 1 Pioche », « 1 Techno quelconque », « 1 Trace Bleu »,
 * « 1 Signal quelconque »…) ; `errors` : les parties non reconnues
 */
export function parseExplorationReward(text: string): { bonus: Bonus; errors: string[] } {
  const bonus: Bonus = {};
  const errors: string[] = [];
  const add = (key: 'pv' | 'card' | 'media' | 'data' | 'credits' | 'energy' | 'anycard' | 'rotation' | 'scan' | 'probe' | 'movements' | 'signalToken', amount: number) => {
    bonus[key] = (bonus[key] ?? 0) + amount;
  };
  const colorOf = (part: string): LifeTraceType | undefined =>
    part.includes('rouge') ? LifeTraceType.RED : part.includes('jaune') ? LifeTraceType.YELLOW : part.includes('bleu') ? LifeTraceType.BLUE : undefined;
  for (const raw of text.split('+').map(p => p.trim()).filter(Boolean)) {
    const match = /^(\d+)\s+(.+)$/.exec(raw);
    if (!match) { errors.push(raw); continue; }
    const amount = Number(match[1]);
    const part = match[2].toLowerCase();
    if (/^pvs?$/.test(part)) add('pv', amount);
    else if (part.startsWith('pioche')) add('card', amount);
    else if (part.startsWith('jeton') && part.includes('signal')) add('signalToken', amount);
    else if (part.startsWith('média') || part.startsWith('media')) add('media', amount);
    else if (part.startsWith('donnée') || part.startsWith('data')) add('data', amount);
    else if (part.startsWith('crédit') || part.startsWith('credit')) add('credits', amount);
    else if (part.startsWith('energie') || part.startsWith('énergie')) add('energy', amount);
    else if (part.startsWith('carte')) add('anycard', amount);
    else if (part.startsWith('rotation')) add('rotation', amount);
    else if (part.startsWith('scan')) add('scan', amount);
    else if (part.startsWith('sonde')) add('probe', amount);
    else if (part.startsWith('déplacement') || part.startsWith('deplacement')) add('movements', amount);
    else if (part.startsWith('techno')) (bonus.technologies ??= []).push({ amount, scope: TechnologyCategory.ANY });
    else if (part.startsWith('trace')) (bonus.lifetraces ??= []).push({ amount, scope: colorOf(part) ?? LifeTraceType.ANY });
    else if (part.startsWith('signal')) {
      const color = colorOf(part);
      const scope = color === LifeTraceType.RED ? SectorType.RED : color === LifeTraceType.YELLOW ? SectorType.YELLOW : color === LifeTraceType.BLUE ? SectorType.BLUE : SectorType.ANY;
      (bonus.signals ??= []).push({ amount, scope });
    } else errors.push(raw);
  }
  return { bonus, errors };
}

/** Cartes Exploration (`Type;Mineure;Majeure`), identifiants EXP.1 à EXP.n dans l'ordre du fichier */
export function parseExplorationCards(csv: string): { cards: ExplorationCard[]; errors: string[] } {
  const cards: ExplorationCard[] = [];
  const errors: string[] = [];
  const lines = csv.replace(/^\uFEFF/, '').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  lines.slice(1).forEach(line => {
    const [, minorText = '', majorText = ''] = line.split(';');
    const minor = parseExplorationReward(minorText);
    const major = parseExplorationReward(majorText);
    errors.push(...minor.errors, ...major.errors);
    cards.push({ id: `EXP.${cards.length + 1}`, minor: minor.bonus, major: major.bonus });
  });
  return { cards, errors };
}
