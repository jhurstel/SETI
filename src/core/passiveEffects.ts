import { CardEffect, LifeTraceType } from './types';

/*
 * Effets passifs d'une carte (colonne Contrainte des CSV) : un code, suivi de ses paramètres séparés par « : »
 * (SCORE_PER_SECTOR:red:3). Une entrée par code dans PASSIVE_READERS ; un code inconnu, ou dont le nombre de paramètres
 * ne convient pas, est ignoré.
 */

/** Lit un effet découpé sur « : » (le code vient en premier) ; rien si le format ne convient pas */
type PassiveReader = (parts: string[]) => CardEffect | undefined;

const int = (text: string) => parseInt(text, 10);

/** CODE seul */
const flag = (value: true | 1): PassiveReader => ([type, ...rest]) => (rest.length === 0 ? { type, value } : undefined);
/** CODE:<nombre> */
const number: PassiveReader = ([type, n, ...rest]) => (n !== undefined && rest.length === 0 ? { type, value: int(n) } : undefined);
/** CODE:<nombre>, 1 si le nombre manque ou ne se lit pas */
const numberOrOne: PassiveReader = ([type, n]) => ({ type, value: int(n) || 1 });
/** CODE:<cible>:<nombre> */
const targetNumber: PassiveReader = ([type, target, n, ...rest]) => (n !== undefined && rest.length === 0 ? { type, target, value: int(n) } : undefined);
/** CODE:<cible>:<nombre>, 1 si le nombre manque ou ne se lit pas */
const targetNumberOrOne: PassiveReader = ([type, target, n]) => ({ type, target, value: int(n) || 1 });
/** CODE:<texte>, gardé tel quel (il peut contenir des « : ») */
const text: PassiveReader = ([type, ...rest]) => (rest.length > 0 ? { type, value: rest.join(':') } : undefined);

/** Les mêmes lecteurs, le type de l'effet étant différent du code */
const as = (type: string, reader: PassiveReader): PassiveReader => parts => {
  const effect = reader(parts);
  return effect && { ...effect, type };
};

/** Gain sur Oumuamua : CODE:oumuamua:<gain>:<valeur> */
const oumuamuaSignal = (target: 'each' | 'first'): PassiveReader => ([, planet, gain, value, ...rest]) => (
  planet === 'oumuamua' && value !== undefined && rest.length === 0 ? { type: 'OUMUAMUA_SIGNAL_BONUS', target, value: `${gain}:${value}` } : undefined);

/**
 * Cartes de l'extension : CODE → valeur `true` ; CODE:<nombre> → valeur ; CODE:<cible> → cible et valeur 1 ;
 * CODE:<cible>:<nombre> → cible et valeur (ex. SCORE_PER_RESERVE:data:3, SIGNAL_IN_SECTOR_WITH:3:2 : 2 signaux dans un
 * secteur où le joueur en a 3)
 */
const expansion: PassiveReader = ([type, first, second]) => {
  if (first === undefined) return { type, value: true };
  if (second !== undefined) return { type, target: first, value: int(second) };
  const n = int(first);
  return isNaN(n) ? { type, target: first, value: 1 } : { type, value: n };
};

const TRACE_COLORS: Record<string, LifeTraceType> = { red: LifeTraceType.RED, yellow: LifeTraceType.YELLOW, blue: LifeTraceType.BLUE };

/** Le même lecteur pour plusieurs codes */
const all = (reader: PassiveReader, codes: string[]): Record<string, PassiveReader> => Object.fromEntries(codes.map(code => [code, reader]));

const PASSIVE_READERS: Record<string, PassiveReader> = {
  // --- Jeu de base ---
  ...all(flag(1), [
    'REVEAL_AND_TRIGGER_FREE_ACTION', 'REVEAL_MOVEMENT_CARDS_FOR_BONUS', 'GAIN_ENERGY_PER_ENERGY_REVENUE',
    'GAIN_ENERGY_PER_REVENUE_ENERGY_AND_RESERVE', 'GAIN_MEDIA_PER_REVENUE_CARD_AND_RESERVE',
    'GAIN_PV_PER_REVENUE_CREDIT_AND_RESERVE', 'SHARED_TECH_ONLY_NO_BONUS', 'OPTIMAL_LAUNCH_WINDOW', 'OSIRIS_REX_BONUS',
    'DISCARD_ROW_FOR_FREE_ACTIONS', 'ATMOSPHERIC_ENTRY', 'SAMPLE_RETURN', 'SCORE_SOLVAY',
  ]),
  ...all(flag(true), [
    'IGNORE_PROBE_LIMIT', 'CHOICE_MEDIA_OR_MOVE', 'KEEP_CARD_IF_ONLY', 'NO_DATA', 'NO_MEDIA', 'ANY_PROBE',
    'GAIN_SIGNAL_ADJACENTS', 'IGNORE_SATELLITE_LIMIT',
  ]),
  // VISIT_UNIQUE:1 (1 PV), ASTEROID_EXIT_COST:1 (1 déplacement), SCORE_PER_MEDIA:1…
  ...all(number, [
    'VISIT_UNIQUE', 'ASTEROID_EXIT_COST', 'VISIT_ASTEROID', 'VISIT_COMET', 'SCORE_PER_MEDIA', 'SCORE_PER_TECH_TYPE',
    'MEDIA_IF_SHARED_TECH', 'GAIN_SIGNAL_FROM_HAND', 'SCORE_IF_UNIQUE', 'SCORE_IF_PROBE_ON_ASTEROID',
  ]),
  // SCORE_PER_SECTOR:<couleur>:<PV>, SCORE_PER_ORBITER_LANDER:<planète>:<PV>, SCORE_PER_SIGNAL:any:<PV>…
  ...all(targetNumber, [
    'GAIN_LIFETRACE_IF_ASTEROID', 'SCORE_PER_SECTOR', 'SCORE_PER_ORBITER_LANDER', 'SCORE_PER_COVERED_SECTOR',
    'SCORE_PER_LIFETRACE', 'SCORE_PER_SIGNAL', 'SCORE_PER_TECH_CATEGORY', 'SCORE_PER_TRACE',
  ]),
  // Trace de vie d'une couleur pour une espèce où le joueur en a déjà une (cartes 98 à 100)
  ...all(targetNumberOrOne, ['GAIN_LIFETRACE_IF_ALREADY', 'GAIN_LIFETRACE_IF_MEDIA']),
  // VISIT_PLANET:mars:4 (4 PV) ou VISIT_PLANET:oumuamua:token:1 (autre gain)
  VISIT_PLANET: parts => (parts.length === 4
    ? { type: 'VISIT_BONUS', target: parts[1], value: { [parts[2]]: int(parts[3]) } }
    : as('VISIT_BONUS', targetNumber)(parts)),
  // SAME_DISK_MOVE:3:1 (3 PV, 1 Média)
  SAME_DISK_MOVE: ([type, pv, media, ...rest]) => (media !== undefined && rest.length === 0 ? { type, value: { pv: int(pv), media: int(media) } } : undefined),
  BONUS_IF_COVERED: ([type, target]) => (target !== undefined ? { type, target, value: 1 } : undefined),

  // --- Espèces ---
  // Mascamites « … et prélevez un spécimen » (lune sans technologie, orbite ou atterrissage) et Étude de l'Écosystème
  ...all(flag(true), ['GAIN_SATELLITE_LANDING_AND_SPECIMEN', 'GAIN_ORBIT_OR_LAND_AND_SPECIMEN', 'GAIN_SPECIMEN_BONUS', 'GAIN_LANDING_AND_SPECIMEN']),
  // Anomalies ; ET.15 : parmi les cartes piochées, une défaussée pour son action gratuite, une autre pour son revenu ;
  // ET.16 : prendre en main les cartes de la rangée
  ...all(flag(true), ['GAIN_MOVE_IF_ANOMALY', 'GAIN_REWARD_NEXT_ANOMALY', 'DISCARD_DRAWN_FOR_ACTION_AND_REVENUE', 'TAKE_CARD_ROW']),
  SCORE_PER_ANOMALY: number,
  // Oumuamua. Défausser 1 Token pour un gain, pendant l'action de la carte : GAIN_ON_TOKEN:<gain>:<valeur> une fois
  // (ET.24, ET.28), GAIN_ON_TOKEN_AND_LAND:<gain>:<valeur> autant de fois que voulu, puis 1 Atterrissage (ET.25)
  GAIN_ON_TOKEN: as('DISCARD_TOKEN_FOR', targetNumber),
  GAIN_ON_TOKEN_AND_LAND: as('DISCARD_TOKENS_THEN_LAND', targetNumber),
  // Gain pour chaque signal marqué sur Oumuamua pendant l'action de la carte (ET.21), ou pour le premier (ET.22)
  GAIN_ON_SIGNAL: oumuamuaSignal('each'),
  GAIN_ON_FIRST_SIGNAL: oumuamuaSignal('first'),
  // Bonus d'un atterrissage gagné par la carte sur une planète précise : GAIN_ON_LAND:<planète>:<ressource>:<valeur> (ET.30)
  GAIN_ON_LAND: ([, target, gain, value, ...rest]) => (value !== undefined && rest.length === 0 ? { type: 'LAND_BONUS', target, value: `${gain}:${value}` } : undefined),
  // Centauriens, réception d'une carte (palier de message atteint) : revenus, ou récompense <ressource>:<valeur>...
  RECEPTION_REVENUE: flag(true),
  RECEPTION: text,
  // Exertiens, condition de fin de partie END_CONDITION:<type>:<paramètre>:<seuil>:<PV>
  // (target = type de condition, value = "paramètre:seuil:PV", évalué par ScoreManager)
  END_CONDITION: ([type, target, ...rest]) => (rest.length === 3 ? { type, target, value: rest.join(':') } : undefined),
  // Fin de partie : PV par trace de vie marquée pour une espèce (ET.5, ET.24) ; avec une couleur (ET.66 à ET.68), par
  // trace de cette couleur
  SCORE_PER_SPECIES_LIFETRACE: ([type, target, amount, color]) => (TRACE_COLORS[color]
    ? { type: 'SCORE_PER_SPECIES_COLOR_LIFETRACE', target, value: { amount: int(amount) || 1, scope: TRACE_COLORS[color] } }
    : { type, target, value: int(amount) || 1 }),

  // --- Extension Agences spatiales ---
  // Glyphides : choix entre deux groupes de symboles (GLYPH_CHOICE:carre*2,rond|etoile*2,nuage), fin de partie
  GLYPH_CHOICE: text,
  ...all(numberOrOne, ['GLYPH_MOST_SYMBOL', 'GLYPH_LARGEST_SET']),
  // Amibe (ET.74) : retirer un de ses marqueurs des pistes de l'Amibe pour les organites de la section de sa couleur
  REMOVE_AMOEBA_MARKER: flag(true),
  // Paquet principal (main_ext1.csv)
  ...all(expansion, [
    'KEEP_CARD_IF', 'REVEAL_SYMBOL_CARDS_FOR_BONUS', 'SIGNAL_IN_LANDED_SECTOR', 'SCORE_PER_RESERVE', 'VISIT_DISTINCT_PLANETS',
    'TECH_TILE_BONUS_TWICE', 'SPEND_CREDITS_FOR', 'SET_MEDIA_ZERO', 'SHARED_TECH_ONLY', 'ORBITER_TO_PROBE',
    'DISCARD_FOR_FREE_ACTION_X3', 'SIGNAL_IN_SECTOR_WITH', 'ENERGY_PER_PROBE_IF_NO_ENERGY', 'DISCARD_FOR_REVENUES',
    'TAKE_BACK_MISSION', 'DATA_PER_TECH', 'SCORE_PER_PLANET', 'DISCARD_HAND', 'CARD_PER_MAX_TECH_TYPE',
    'SIGNAL_IN_EACH_SIGNALED_SECTOR', 'PV_IF_SHARED_CELL',
  ]),
};

/** Effets passifs d'une carte, dans l'ordre de la colonne Contrainte (codes séparés par « + ») */
export function parsePassiveEffects(constraint: string): CardEffect[] {
  return constraint.split('+').flatMap(part => {
    const parts = part.trim().split(':');
    const effect = PASSIVE_READERS[parts[0]]?.(parts);
    return effect ? [effect] : [];
  });
}
