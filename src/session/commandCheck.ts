import { DISK_NAMES, GlyphSymbol, LifeTraceLocation, LifeTraceType } from '../core/types';
import type { ChoiceKind } from '../core/types';
import type { Command } from './commands';

/**
 * Forme des commandes reçues d'un client : chaque champ a le type attendu. Les règles (qui joue, ce qui est permis)
 * restent à GameSession.dispatch. Les tables sont indexées par type de commande et par genre de choix : le compilateur
 * signale un oubli.
 */
type Check = (value: unknown) => boolean;
type Fields = Record<string, Check>;

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const string: Check = value => typeof value === 'string' && value.length <= 200;
const integer: Check = value => Number.isInteger(value);
const boolean: Check = value => typeof value === 'boolean';
const strings: Check = value => Array.isArray(value) && value.length <= 200 && value.every(string);
const oneOf = (...values: unknown[]): Check => value => values.includes(value);
const optional = (check: Check): Check => value => value === undefined || check(value);
const matches = (value: Record<string, unknown>, fields: Fields) => Object.entries(fields).every(([name, check]) => check(value[name]));

/** Table sans prototype : `toString` et les autres propriétés héritées n'y sont pas des clés */
const table = <K extends string>(fields: Record<K, Fields>): Record<K, Fields> => Object.assign(Object.create(null), fields);

const CHOICE_FIELDS = table<ChoiceKind>({
  LIFE_TRACE: { boardIndex: integer, color: oneOf(...Object.values(LifeTraceType)), slotType: oneOf(...Object.values(LifeTraceLocation)), slotIndex: optional(integer) },
  ALIEN_CARD: { cardId: string },
  OBJECTIVE: { tileId: string },
  TECH: { techId: string },
  COMPUTER_COLUMN: { column: integer },
  PLANET: { planetId: string, slotIndex: optional(integer) },
  CENTAURIEN: { tokenIndex: integer },
  MENU: { index: integer },
  CARD: { cardId: optional(string) },
  CARDS: { cardIds: strings },
  MEDIA_OR_MOVE: { choice: oneOf('MEDIA', 'MOVE') },
  SPECIMEN: { planetId: string, tokenIndex: integer },
  EXERTIEN: { cardId: optional(string) },
  MISSION: { missionId: optional(string), requirementId: optional(string) },
  ACCEPT: { accepted: boolean },
  OBS4: { choice: oneOf('PROBE', 'MOVE') },
  SECTOR: { sectorId: string },
});

const isChoice: Check = value => isObject(value) && typeof value.kind === 'string' && value.kind in CHOICE_FIELDS
  && matches(value, CHOICE_FIELDS[value.kind as ChoiceKind]);
const isAgencyParams: Check = value => isObject(value) && matches(value, { handCardId: optional(string), rowCardId: optional(string), techId: optional(string) });

const COMMAND_FIELDS = table<Command['type']>({
  LAUNCH_PROBE: { xenolab: optional(boolean) },
  SCAN: { sectorId: optional(string), xenolab: optional(boolean) },
  ANALYZE: {},
  RESEARCH_TECH: { techId: optional(string), xenolab: optional(boolean) },
  PLAY_PREPARED_CARD: {},
  ORBIT: { planetId: string },
  LAND: { planetId: string, slotIndex: optional(integer) },
  PLAY_CARD: { cardId: string },
  PASS: { cardsToKeep: strings },
  MOVE_PROBE: { probeId: string, disk: oneOf(...Object.keys(DISK_NAMES)), sector: oneOf(1, 2, 3, 4, 5, 6, 7, 8) },
  TRADE: { spend: string, gain: string, cardIds: optional(strings) },
  BUY_CARD: {},
  DISCARD_FOR_FREE_ACTION: { cardId: string },
  TRANSFER_DATA: { slotId: string },
  CLAIM_MISSION: { missionId: string, requirementId: string },
  AGENCY_ACTION: { params: optional(isAgencyParams) },
  PREPARE_CARD: { cardId: string },
  CLAIM_AGENCY_SLOT: { slot: string },
  DECIPHER_GLYPH: { symbol: oneOf(...Object.values(GlyphSymbol)), slotIndex: integer },
  CHOOSE: { choice: isChoice },
  SKIP: {},
  END_TURN: {},
  SETUP_CHOICE: { agencyId: string, quickStartIds: strings },
});

/** La valeur reçue est-elle une commande bien formée ? */
export function isCommand(value: unknown): value is Command {
  return isObject(value) && typeof value.type === 'string' && value.type in COMMAND_FIELDS
    && matches(value, COMMAND_FIELDS[value.type as Command['type']]);
}
