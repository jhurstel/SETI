/**
 * Données de l'extension « Agences spatiales » : lecture des CSV des cartes Démarrage rapide
 * (public/cards/early_start_ext1.csv) et des agences (public/agencies/agencies_ext1.csv). Pur, sans dépendance vers les règles.
 */
import { Agency, AgencyEffect, Bonus, LifeTraceType, QuickStartCard, QuickStartTop, RevenueType, SectorType } from './types';

/** Lignes utiles d'un CSV `;` (BOM et en-tête retirés) */
function csvRows(content: string): string[][] {
  const lines = content.replace(/^\uFEFF/, '').split('\n').map(line => line.trim()).filter(Boolean);
  const start = lines.length > 0 && lines[0].toLowerCase().startsWith('id') ? 1 : 0;
  return lines.slice(start).map(line => line.split(';').map(cell => cell.trim()));
}

/** Étoile citée par une carte Démarrage rapide → portée de signal du secteur de cette étoile */
const STARS: [RegExp, SectorType][] = [
  [/kepler/i, SectorType.KEPLER],
  [/virginis/i, SectorType.VIRGINIS],
  [/proxima/i, SectorType.PROXIMA],
  [/barnard/i, SectorType.BARNARD],
  [/procyon/i, SectorType.PROCYON],
  [/sirius/i, SectorType.SIRIUS],
  [/pictoris/i, SectorType.PICTORIS],
  [/v[eé]ga/i, SectorType.VEGA],
];

/** Planètes citées par les orbiteurs de départ */
const PLANETS: [RegExp, string][] = [
  [/mercure/i, 'mercury'], [/v[ée]nus/i, 'venus'], [/mars/i, 'mars'], [/jupiter/i, 'jupiter'],
  [/saturne/i, 'saturn'], [/uranus/i, 'uranus'], [/neptune/i, 'neptune'],
];

/** Une ressource d'une liste « 3 Médias + 2 Crédits » ; false si le texte n'en est pas une */
function addResource(bonus: Bonus, part: string): boolean {
  const match = part.match(/^(\d+)\s+(.+)$/);
  if (!match) return false;
  const amount = Number(match[1]);
  const what = match[2].toLowerCase();
  const add = (key: 'pv' | 'media' | 'credits' | 'energy' | 'data' | 'card' | 'probe' | 'signalToken') => {
    bonus[key] = (bonus[key] ?? 0) + amount;
    return true;
  };
  if (/^pvs?$/.test(what)) return add('pv');
  if (what.startsWith('jeton') && what.includes('signal')) return add('signalToken');
  if (what.startsWith('média') || what.startsWith('media')) return add('media');
  if (what.startsWith('crédit') || what.startsWith('credit')) return add('credits');
  if (what.startsWith('énergie') || what.startsWith('energie')) return add('energy');
  if (what.startsWith('donnée')) return add('data');
  if (what.startsWith('pioche')) return add('card');
  if (what.startsWith('sonde')) return add('probe');
  return false;
}

/**
 * Liste de ressources (« 2 Sonde + 3 Médias + 2 Réservations ») : bonus, réservations, jeton Futurespan, et ce qui n'a pas
 * été reconnu (le test des données l'exige vide)
 */
export function parseResources(text: string): { bonus: Bonus; reservations: number; futurespan: boolean; unknown: string[] } {
  const bonus: Bonus = {};
  let reservations = 0;
  let futurespan = false;
  const unknown: string[] = [];
  for (const part of text.split('+').map(p => p.trim()).filter(Boolean)) {
    const reservation = part.match(/^(\d+)\s+réservations?$/i);
    if (reservation) reservations += Number(reservation[1]);
    else if (/jeton futurespan/i.test(part)) futurespan = true;
    else if (!addResource(bonus, part)) unknown.push(part);
  }
  return { bonus, reservations, futurespan, unknown };
}

/** Moitié haute d'une carte Démarrage rapide (« 2 Signaux Procyon », « 1 Orbiteur Vénus (…) », « 1 Trace Rouge ») */
function parseTop(part: string, top: QuickStartTop): boolean {
  const signals = part.match(/^(\d+)\s+signa(?:l|ux)\s+(.+)$/i);
  if (signals) {
    const star = STARS.find(([pattern]) => pattern.test(signals[2]));
    if (!star) return false;
    top.signals = { sector: star[1], amount: Number(signals[1]) };
    return true;
  }
  if (/orbiteur/i.test(part)) {
    const planet = PLANETS.find(([pattern]) => pattern.test(part));
    if (!planet) return false;
    top.orbiter = planet[1];
    return true;
  }
  if (/trace/i.test(part)) {
    top.lifeTrace = /rouge/i.test(part) ? LifeTraceType.RED : /jaune/i.test(part) ? LifeTraceType.YELLOW : LifeTraceType.BLUE;
    return true;
  }
  return false;
}

/** Revenu glissé sous les revenus (« Augmentez vos revenus de 1 Donnée grâce à cette carte ») */
function parseRevenueTuck(part: string): RevenueType | undefined {
  if (!/augmentez vos revenus/i.test(part)) return undefined;
  if (/donnée/i.test(part)) return RevenueType.DATA;
  if (/pioche|carte/i.test(part)) return RevenueType.CARD;
  if (/média/i.test(part)) return RevenueType.MEDIA;
  if (/énergie|energie/i.test(part)) return RevenueType.ENERGY;
  return RevenueType.CREDIT;
}

/** Cartes Démarrage rapide (colonnes `Id;Nom`, le nom décrit la carte) ; `errors` : parties non reconnues */
export function parseQuickStarts(content: string): { cards: QuickStartCard[]; errors: string[] } {
  const errors: string[] = [];
  const cards = csvRows(content).map(([id, name]): QuickStartCard => {
    const top: QuickStartTop = {};
    const bottom: Bonus = {};
    let revenueTuck: RevenueType | undefined;
    for (const part of name.split('+').map(p => p.trim()).filter(Boolean)) {
      const tuck = parseRevenueTuck(part);
      if (tuck) revenueTuck = tuck;
      else if (!addResource(bottom, part) && !parseTop(part, top)) errors.push(`${id} : ${part}`);
    }
    return { id, name, top, bottom, ...(revenueTuck ? { revenueTuck } : {}) };
  });
  return { cards, errors };
}

/** Effets codés (`TYPE:param:param + TYPE`) */
function parseEffects(code: string): AgencyEffect[] {
  return code.split('+').map(p => p.trim()).filter(Boolean).map(part => {
    const [type, ...params] = part.split(':');
    return { type, params };
  });
}

/** Agences (colonnes `Id;Nom;Texte;Départ;Revenus;Passif;Action gratuite;Code passif;Code action`) */
export function parseAgencies(content: string): { agencies: Agency[]; errors: string[] } {
  const errors: string[] = [];
  const agencies = csvRows(content).map(([id, name, flavor, start, revenue, passiveText, actionText, passiveCode = '', actionCode = '']): Agency => {
    const startRes = parseResources(start);
    const revenueRes = parseResources(revenue);
    [...startRes.unknown, ...revenueRes.unknown].forEach(part => errors.push(`${name} : ${part}`));
    const action = parseEffects(actionCode)[0];
    return {
      id: `agency-${id}`,
      number: Number(id),
      name,
      flavor,
      start: startRes.bonus,
      reservations: startRes.reservations,
      revenue: revenueRes.bonus,
      passiveText,
      actionText,
      passive: parseEffects(passiveCode),
      ...(action ? { action } : {}),
    };
  });
  return { agencies, errors };
}
