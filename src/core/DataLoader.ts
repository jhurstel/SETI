import { Card, CardType, FreeActionType, SectorType, RevenueType, CardEffect, TechnologyCategory, LifeTraceType, CostType } from './types';
import { parseGlyphSymbol } from './glyphs';
import { parseAmoebaColor } from './amoeba';
import { trace } from './trace';
import { parseAgencies, parseQuickStarts } from './expansionData';
import { parseExplorationCards } from './arkhos';
import type { Agency, ExplorationCard, QuickStartCard } from './types';

/** Lit un fichier de données (chemin relatif à public/, ex. « cards/main.csv ») */
export type TextReader = (path: string) => Promise<string>;

const fetchText: TextReader = async path => {
  const response = await fetch(path);
  if (!response.ok) {
    throw new Error(`Erreur lors du chargement de ${path}: ${response.statusText}`);
  }
  return response.text();
};

/** Matériel de l'extension lu par `loadExpansion` */
export interface LoadedExpansion {
  agencies: Agency[];
  quickStarts: QuickStartCard[];
  explorations: ExplorationCard[];
}

/** Codes de la colonne Contrainte des cartes de l'extension lus par `parseCodeWithTarget` */
const EXPANSION_PASSIVES = new Set([
  'KEEP_CARD_IF', 'REVEAL_SYMBOL_CARDS_FOR_BONUS', 'SIGNAL_IN_LANDED_SECTOR', 'SCORE_PER_RESERVE', 'VISIT_DISTINCT_PLANETS',
  'TECH_TILE_BONUS_TWICE', 'SPEND_CREDITS_FOR', 'SET_MEDIA_ZERO', 'SHARED_TECH_ONLY', 'ORBITER_TO_PROBE',
  'DISCARD_FOR_FREE_ACTION_X3', 'SIGNAL_IN_SECTOR_WITH', 'ENERGY_PER_PROBE_IF_NO_ENERGY', 'DISCARD_FOR_REVENUES',
  'TAKE_BACK_MISSION', 'DATA_PER_TECH', 'SCORE_PER_PLANET', 'DISCARD_HAND', 'CARD_PER_MAX_TECH_TYPE',
  'SIGNAL_IN_EACH_SIGNALED_SECTOR', 'PV_IF_SHARED_CELL',
]);

/**
 * CODE → valeur `true` ; CODE:<nombre> → valeur ; CODE:<cible> → cible et valeur 1 ; CODE:<cible>:<nombre> → cible et valeur
 * (ex. SCORE_PER_RESERVE:data:3, SIGNAL_IN_SECTOR_WITH:3:2 : 2 signaux dans un secteur où le joueur en a 3)
 */
function parseCodeWithTarget(code: string): CardEffect {
  const [type, first, second] = code.split(':');
  if (first === undefined) return { type, value: true };
  if (second !== undefined) return { type, target: first, value: parseInt(second, 10) };
  const n = parseInt(first, 10);
  return isNaN(n) ? { type, target: first, value: 1 } : { type, value: n };
}

export class DataLoader {
  /** Navigateur : fetch relatif à la page ; serveur Node : lecture sur disque (`setReader`) */
  private static readText: TextReader = fetchText;

  /** Remplace la lecture des fichiers de données (serveur Node : public/ sur disque) */
  static setReader(reader: TextReader): void {
    this.readText = reader;
  }

  /**
   * Charge et parse un fichier CSV de cartes depuis une URL/chemin
   */
  static async loadCards(path: string): Promise<Card[]> {
    try {
      const csvContent = await this.readText(path);
      return this.parseCSV(csvContent);
    } catch (error) {
      trace.error(`Impossible de charger les cartes depuis ${path}`, error);
      return [];
    }
  }

  /**
   * Matériel de l'extension « Agences spatiales » : agences, cartes Démarrage rapide et cartes Exploration d'Arkhos (vide
   * si un fichier manque)
   */
  static async loadExpansion(): Promise<LoadedExpansion> {
    try {
      const [agencyText, quickStartText, explorationText] = await Promise.all([
        this.readText('agencies/agencies_ext1.csv'), this.readText('cards/early_start_ext1.csv'), this.readText('cards/arkhos_exploration.csv'),
      ]);
      const agencies = parseAgencies(agencyText);
      const quickStarts = parseQuickStarts(quickStartText);
      const explorations = parseExplorationCards(explorationText);
      [...agencies.errors, ...quickStarts.errors, ...explorations.errors].forEach(error => trace.error(`Extension : élément non reconnu (${error})`));
      return { agencies: agencies.agencies, quickStarts: quickStarts.cards, explorations: explorations.cards };
    } catch (error) {
      trace.error("Impossible de charger le matériel de l'extension", error);
      return { agencies: [], quickStarts: [], explorations: [] };
    }
  }

  /**
   * Parse le contenu CSV pour créer des cartes
   */
  private static parseCSV(csvContent: string): Card[] {
    const cards: Card[] = [];
    // Les CSV commencent par un BOM UTF-8 : fetch().text() le retire, pas une lecture sur disque (serveur, outils) ;
    // gardé, il empêchait de reconnaître l'en-tête, lu alors comme une carte « Nom »
    const lines = csvContent.replace(/^\uFEFF/, '').split('\n');

    // Ignorer l'en-tête si présent
    const startIndex = lines.length > 0 && lines[0].toLowerCase().startsWith('id') ? 1 : 0;

    for (let i = startIndex; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      // Séparation par virgule (gestion simple)
      const columns = line.split(';');

      const [id, nom, type, texte, actionGratuite, couleurScan, revenue, cout, gain, contrainte] = columns;

      let cost = 0;
      let costType = CostType.CREDIT;
      const costStr = cout.trim().toLowerCase();
      if (costStr.includes('energie') || costStr.includes('energy')) {
        costType = CostType.ENERGY;
        cost = parseInt(costStr.replace(/[^0-9]/g, ''), 10) || 0;
      } else {
        cost = parseInt(costStr, 10) || 0;
      }

      cards.push({
        id: id.trim(),
        name: nom.trim(),
        description: texte.trim(),
        type: this.mapCardType(type.trim()),
        cost: cost,
        costType: costType,
        freeAction: this.mapFreeActionType(actionGratuite.trim()),
        scanSector: this.mapSectorType(couleurScan.trim()),
        revenue: this.mapRevenueType(revenue.trim()),
        ownerId: '',
        immediateEffects: this.parseImmediateEffects(gain.trim()),
        passiveEffects: this.parsePassiveEffects(contrainte.trim()),
        permanentEffects: this.parsePermanentEffects(contrainte.trim()),
        danger: this.parseDanger(contrainte.trim()),
        isRevealed: false,
      });
    }
    return cards;
  }

  private static mapCardType(value: string): CardType {
    const v = value.toLowerCase();
    if (v.includes('action')) return CardType.ACTION;
    if (v.includes('conditionnelle')) return CardType.CONDITIONAL_MISSION;
    if (v.includes('déclenchable')) return CardType.TRIGGERED_MISSION;
    if (v.includes('fin')) return CardType.END_GAME;
    if (v.includes('exertien')) return CardType.EXERTIEN;
    if (v.includes('centaurien')) return CardType.CENTAURIEN;
    // Arkhos : cartes Sécurité, jouées comme des cartes Action une fois en main
    if (v.includes('sécurité') || v.includes('securite')) return CardType.ACTION;
    return CardType.UNDEFINED; // Valeur par défaut
  }

  private static mapFreeActionType(value: string): FreeActionType {
    // Glyphides : « 1 Triangle » (ressource du symbole déchiffré)
    const glyph = /^1 (\S+)$/.exec(value.trim());
    const symbol = glyph ? parseGlyphSymbol(glyph[1]) : undefined;
    if (symbol) return Object.values(FreeActionType).find(v => v === `1 ${symbol}`)!;
    const v = value.toLowerCase();
    // Arkhos : « Mineure » (cartes Sécurité), une exploration mineure
    if (v === 'mineure') return FreeActionType.EXPLORATION_MINOR;
    if (v.includes('1 pv + 1 déplacement') || v.includes('1pv + 1 déplacement') || v.includes('1 pv + 1 deplacement')) return FreeActionType.PV_MOVEMENT;
    if (v.includes('1 pv + 1 donnée') || v.includes('1pv + 1 donnée') || v.includes('1 pv + 1 data')) return FreeActionType.PV_DATA;
    if (v.includes('2 médias') || v.includes('2 medias') || v.includes('2 média')) return FreeActionType.TWO_MEDIA;
    if (v.includes('déplacement') || v.includes('movement')) return FreeActionType.MOVEMENT;
    if (v.includes('donnée') || v.includes('data')) return FreeActionType.DATA;
    if (v.includes('média') || v.includes('media')) return FreeActionType.MEDIA;
    return FreeActionType.UNDEFINED; // Valeur par défaut
  }

  private static mapSectorType(value: string): SectorType {
    const v = value.toLowerCase();
    if (v.includes('bleu') || v.includes('blue')) return SectorType.BLUE;
    if (v.includes('rouge') || v.includes('red')) return SectorType.RED;
    if (v.includes('jaune') || v.includes('yellow')) return SectorType.YELLOW;
    if (v.includes('noir') || v.includes('black')) return SectorType.BLACK;
    return SectorType.UNDEFINED; // Valeur par défaut
  }

  private static mapRevenueType(value: string): RevenueType {
    const v = value.toLowerCase();
    if (v.includes('energie') || v.includes('energy')) return RevenueType.ENERGY;
    if (v.includes('pioche') || v.includes('card')) return RevenueType.CARD;
    if (v.includes('crédit') || v.includes('credit')) return RevenueType.CREDIT;
    if (v.includes('donnée') || v.includes('data')) return RevenueType.DATA;
    if (v.includes('média') || v.includes('media')) return RevenueType.MEDIA;
    return RevenueType.UNDEFINED; // Valeur par défaut
  }

  private static parseImmediateEffects(gain: string): CardEffect[] {
    if (!gain) return [];
    const effects: CardEffect[] = [];

    // Séparer les effets multiples (ex: "2 Sondes + 1 Média")
    const parts = gain.split('+').map(p => p.trim());

    for (const part of parts) {
      const lower = part.toLowerCase();

      // Regex simple pour extraire la quantité
      const match = lower.match(/^(\d+)\s+(.+)$/);
      const amount = match ? parseInt(match[1], 10) : 1;

      // Symbole Amibe (« 1 Amibe rouge ») : le bonus d'un organite de la section de cette couleur (Amibe)
      const amoebaColor = match ? parseAmoebaColor(match[2]) : undefined;
      if (amoebaColor) {
        effects.push({ type: 'GAIN', target: 'AMOEBA', value: { amount, scope: amoebaColor } });
        continue;
      }

      // Symbole Glyphe (« 1 Nuage ») : la ressource du symbole déchiffré (Glyphides)
      const glyph = match ? parseGlyphSymbol(match[2]) : undefined;
      if (glyph) {
        effects.push({ type: 'GAIN', target: 'GLYPH', value: { amount, scope: glyph } });
        continue;
      }

      // Arkhos : « 1 Exploration mineure / majeure » (récompense de la carte Exploration du dessus)
      if (lower.includes('exploration mineure')) {
        effects.push({ type: 'GAIN', target: 'EXPLORATION_MINOR', value: amount });
      } else if (lower.includes('exploration majeure')) {
        effects.push({ type: 'GAIN', target: 'EXPLORATION_MAJOR', value: amount });
      } else if (lower.includes('réservation') || lower.includes('reservation')) {
        // Glisser une carte de la main sous ses revenus
        effects.push({ type: 'GAIN', target: 'RESERVATION', value: amount });
      } else if (lower.includes('orbite')) {
        // « Mise en Orbite » : une sonde du joueur sur une planète se met en orbite, gratuitement
        effects.push({ type: 'ACTION', target: 'ORBIT', value: amount });
      } else if (lower.includes('média') || lower.includes('media')) {
        effects.push({ type: 'GAIN', target: 'MEDIA', value: amount });
      } else if (lower.includes('crédit') || lower.includes('credit')) {
        effects.push({ type: 'GAIN', target: 'CREDIT', value: amount });
      } else if (lower.includes('energie') || lower.includes('énergie')) {
        effects.push({ type: 'GAIN', target: 'ENERGY', value: amount });
      } else if (lower.includes('donnée') || lower.includes('data')) {
        effects.push({ type: 'GAIN', target: 'DATA', value: amount });
      } else if (lower.includes('token')) {
        effects.push({ type: 'GAIN', target: 'TOKEN', value: amount });
      } else if (lower.includes('jeton signal') || lower.includes('jetons signal')) {
        effects.push({ type: 'GAIN', target: 'SIGNAL_TOKEN', value: amount });
      } else if (lower.includes('signal') || lower.includes('signaux')) {
        let scope = SectorType.ANY;
        if (lower.includes('rangée') || lower.includes('rangee')) scope = SectorType.ROW;
        else if (lower.includes('terre')) scope = SectorType.EARTH;
        else if (lower.includes('mercure')) scope = SectorType.MERCURY;
        else if (lower.includes('vénus')) scope = SectorType.VENUS;
        else if (lower.includes('jupiter')) scope = SectorType.JUPITER;
        else if (lower.includes('saturne')) scope = SectorType.SATURN;
        else if (lower.includes('mars')) scope = SectorType.MARS;
        else if (lower.includes('sonde')) scope = SectorType.PROBE;
        else if (lower.includes('jaune')) scope = SectorType.YELLOW;
        else if (lower.includes('bleu')) scope = SectorType.BLUE;
        else if (lower.includes('rouge')) scope = SectorType.RED;
        else if (lower.includes('noir')) scope = SectorType.BLACK;
        else if (lower.includes('deck')) scope = SectorType.DECK;
        else if (lower.includes('kepler')) scope = SectorType.KEPLER;
        else if (lower.includes('virginis')) scope = SectorType.VIRGINIS;
        else if (lower.includes('barnard')) scope = SectorType.BARNARD;
        else if (lower.includes('proxima')) scope = SectorType.PROXIMA;
        else if (lower.includes('procyon')) scope = SectorType.PROCYON;
        else if (lower.includes('sirius')) scope = SectorType.SIRIUS;
        else if (lower.includes('véga')) scope = SectorType.VEGA;
        else if (lower.includes('pictoris')) scope = SectorType.PICTORIS;
        else if (lower.includes('oumuamua')) scope = SectorType.OUMUAMUA;
        else if (lower.includes('anomalie suivante') || lower.includes('prochaine anomalie')) scope = SectorType.NEXT_ANOMALY;
        else if (lower.includes('anomalie')) scope = SectorType.ANOMALY;
        effects.push({ type: 'ACTION', target: 'SIGNAL', value: { amount, scope } });
      } else if (lower.includes('sonde')) {
        effects.push({ type: 'GAIN', target: 'PROBE', value: amount });
      } else if (lower.includes('pioche')) {
        effects.push({ type: 'GAIN', target: 'CARD', value: amount });
      } else if (lower.includes('carte')) {
        effects.push({ type: 'ACTION', target: 'ANYCARD', value: amount });
      } else if (lower.includes('déplacement') || lower.includes('deplacement')) {
        effects.push({ type: 'ACTION', target: 'MOVEMENT', value: amount });
      } else if (lower.includes('rotation')) {
        effects.push({ type: 'ACTION', target: 'ROTATION', value: amount });
      } else if (lower.includes('atterrissage')) {
        effects.push({ type: 'ACTION', target: 'LAND', value: amount });
      } else if (lower.includes('scan')) {
        effects.push({ type: 'ACTION', target: 'SCAN', value: amount });
      } else if (lower.includes('tech')) {
        let scope = TechnologyCategory.ANY;
        if (lower.includes('informatique') || lower.includes('bleu')) scope = TechnologyCategory.COMPUTING;
        else if (lower.includes('exploration') || lower.includes('jaune')) scope = TechnologyCategory.EXPLORATION;
        else if (lower.includes('observation') || lower.includes('rouge')) scope = TechnologyCategory.OBSERVATION;
        else if (lower.includes('exploorobs')) scope = TechnologyCategory.EXPLORATION_OR_OBSERVATION;
        effects.push({ type: 'ACTION', target: 'TECH', value: { amount, scope } });
      } else if (lower.includes('trace')) {
        let scope: LifeTraceType = LifeTraceType.ANY;
        if (lower.includes('rouge') || lower.includes('red')) scope = LifeTraceType.RED;
        else if (lower.includes('bleu') || lower.includes('blue')) scope = LifeTraceType.BLUE;
        else if (lower.includes('jaune') || lower.includes('yellow')) scope = LifeTraceType.YELLOW;
        effects.push({ type: 'ACTION', target: 'LIFETRACE', value: { amount, scope } });
      }
    }
    return effects;
  }

  private static parsePassiveEffects(constraint: string): CardEffect[] {
    if (!constraint) return [];
    const effects: CardEffect[] = [];

    // Séparer les effets multiples (ex: "GAIN_ON_ORBIT:media:2 + GAIN_ON_LAND:media:2")
    const passives = constraint.split('+').map(p => p.trim());

    for (const passive of passives) {

      // Condition de fin de partie des cartes Exertiens : END_CONDITION:<type>:<paramètre>:<seuil>:<PV>
      // (target = type de condition, value = "paramètre:seuil:PV", évalué par ScoreManager)
      if (passive.startsWith('END_CONDITION:')) {
        const parts = passive.split(':');
        if (parts.length === 5) {
          effects.push({ type: 'END_CONDITION', target: parts[1], value: parts.slice(2).join(':') });
        }
      }

      // Gestion du format VISIT_PLANET:mars:4 (4 PV) ou VISIT_PLANET:oumuamua:token:1 (autre gain)
      else if (passive.startsWith('VISIT_PLANET:')) {
        const parts = passive.split(':');
        if (parts.length === 3) {
          effects.push({ type: 'VISIT_BONUS', target: parts[1], value: parseInt(parts[2], 10) });
        } else if (parts.length === 4) {
          effects.push({ type: 'VISIT_BONUS', target: parts[1], value: { [parts[2]]: parseInt(parts[3], 10) } });
        }
      }

      // Gestion du format VISIT_UNIQUE:1 (1 PV)
      else if (passive.startsWith('VISIT_UNIQUE:')) {
        const parts = passive.split(':');
        if (parts.length === 2) {
          effects.push({ type: 'VISIT_UNIQUE', value: parseInt(parts[1], 10) });
        }
      }

      // Gestion du format ASTEROID_EXIT_COST:1 (1 Déplacement)
      else if (passive.startsWith('ASTEROID_EXIT_COST:')) {
        const parts = passive.split(':');
        if (parts.length === 2) {
          effects.push({ type: 'ASTEROID_EXIT_COST', value: parseInt(parts[1], 10) });
        }
      }

      // Gestion du format VISIT_ASTEROID:1 (1 PV)
      else if (passive.startsWith('VISIT_ASTEROID:')) {
        const parts = passive.split(':');
        if (parts.length === 2) {
          effects.push({ type: 'VISIT_ASTEROID', value: parseInt(parts[1], 10) });
        }
      }

      // Gestion du format VISIT_COMET:4 (4 PV)
      else if (passive.startsWith('VISIT_COMET:')) {
        const parts = passive.split(':');
        if (parts.length === 2) {
          effects.push({ type: 'VISIT_COMET', value: parseInt(parts[1], 10) });
        }
      }

      // Gestion du format SAME_DISK_MOVE:3:1 (3 PV, 1 Media)
      else if (passive.startsWith('SAME_DISK_MOVE:')) {
        const parts = passive.split(':');
        if (parts.length === 3) {
          effects.push({ type: 'SAME_DISK_MOVE', value: { pv: parseInt(parts[1], 10), media: parseInt(parts[2], 10) } });
        }
      }

      // Gestion du format GAIN_LIFETRACE_IF_ASTEROID:color:value
      else if (passive.startsWith('GAIN_LIFETRACE_IF_ASTEROID:')) {
        const parts = passive.split(':');
        if (parts.length === 3) {
          effects.push({ type: 'GAIN_LIFETRACE_IF_ASTEROID', target: parts[1], value: parseInt(parts[2], 10) });
        }
      }

      // Gestion du format REVEAL_AND_TRIGGER_FREE_ACTION
      else if (passive === 'REVEAL_AND_TRIGGER_FREE_ACTION') {
        effects.push({ type: 'REVEAL_AND_TRIGGER_FREE_ACTION', value: 1 });
      }

      // Gestion du format SCORE_PER_MEDIA:1
      else if (passive.startsWith('SCORE_PER_MEDIA:')) {
        const parts = passive.split(':');
        if (parts.length === 2) {
          effects.push({ type: 'SCORE_PER_MEDIA', value: parseInt(parts[1], 10) });
        }
      }

      // Gestion du format SCORE_PER_TECH_TYPE:2
      else if (passive.startsWith('SCORE_PER_TECH_TYPE:')) {
        const parts = passive.split(':');
        if (parts.length === 2) {
          effects.push({ type: 'SCORE_PER_TECH_TYPE', value: parseInt(parts[1], 10) });
        }
      }

      // Gestion du format MEDIA_IF_SHARED_TECH:2
      else if (passive.startsWith('MEDIA_IF_SHARED_TECH:')) {
        const parts = passive.split(':');
        if (parts.length === 2) {
          effects.push({ type: 'MEDIA_IF_SHARED_TECH', value: parseInt(parts[1], 10) });
        }
      }

      // Gestion du format REVEAL_MOVEMENT_CARDS_FOR_BONUS
      else if (passive === 'REVEAL_MOVEMENT_CARDS_FOR_BONUS') {
        effects.push({ type: 'REVEAL_MOVEMENT_CARDS_FOR_BONUS', value: 1 });
      }

      // Gestion du format GAIN_ENERGY_PER_ENERGY_REVENUE
      else if (passive === 'GAIN_ENERGY_PER_ENERGY_REVENUE') {
        effects.push({ type: 'GAIN_ENERGY_PER_ENERGY_REVENUE', value: 1 });
      }

      // Gestion du format GAIN_ENERGY_PER_REVENUE_ENERGY_AND_RESERVE
      else if (passive === 'GAIN_ENERGY_PER_REVENUE_ENERGY_AND_RESERVE') {
        effects.push({ type: 'GAIN_ENERGY_PER_REVENUE_ENERGY_AND_RESERVE', value: 1 });
      }

      // Gestion du format GAIN_MEDIA_PER_REVENUE_CARD_AND_RESERVE
      else if (passive === 'GAIN_MEDIA_PER_REVENUE_CARD_AND_RESERVE') {
        effects.push({ type: 'GAIN_MEDIA_PER_REVENUE_CARD_AND_RESERVE', value: 1 });
      }

      // Gestion du format GAIN_PV_PER_REVENUE_CREDIT_AND_RESERVE
      else if (passive === 'GAIN_PV_PER_REVENUE_CREDIT_AND_RESERVE') {
        effects.push({ type: 'GAIN_PV_PER_REVENUE_CREDIT_AND_RESERVE', value: 1 });
      }

      // Gestion du format SHARED_TECH_ONLY_NO_BONUS
      else if (passive === 'SHARED_TECH_ONLY_NO_BONUS') {
        effects.push({ type: 'SHARED_TECH_ONLY_NO_BONUS', value: 1 });
      }

      // Gestion du format OPTIMAL_LAUNCH_WINDOW
      else if (passive === 'OPTIMAL_LAUNCH_WINDOW') {
        effects.push({ type: 'OPTIMAL_LAUNCH_WINDOW', value: 1 });
      }

      // Gestion du format OSIRIS_REX_BONUS
      else if (passive === 'OSIRIS_REX_BONUS') {
        effects.push({ type: 'OSIRIS_REX_BONUS', value: 1 });
      }

      // Gestion du format DISCARD_ROW_FOR_FREE_ACTIONS
      else if (passive === 'DISCARD_ROW_FOR_FREE_ACTIONS') {
        effects.push({ type: 'DISCARD_ROW_FOR_FREE_ACTIONS', value: 1 });
      }

      // Gestion du format ATMOSPHERIC_ENTRY
      else if (passive === 'ATMOSPHERIC_ENTRY') {
        effects.push({ type: 'ATMOSPHERIC_ENTRY', value: 1 });
      }

      // Gestion du format SAMPLE_RETURN
      else if (passive === 'SAMPLE_RETURN') {
        effects.push({ type: 'SAMPLE_RETURN', value: 1 });
      }
      
      // Gestion du format IGNORE_PROBE_LIMIT
      else if (passive === 'IGNORE_PROBE_LIMIT') {
        effects.push({ type: 'IGNORE_PROBE_LIMIT', value: true });
      }

      // Gestion du format CHOICE_MEDIA_OR_MOVE
      else if (passive === 'CHOICE_MEDIA_OR_MOVE') {
        effects.push({ type: 'CHOICE_MEDIA_OR_MOVE', value: true });
      }

      // Gestion du format GAIN_SIGNAL_FROM_HAND:x
      else if (passive.startsWith('GAIN_SIGNAL_FROM_HAND:')) {
        const parts = passive.split(':');
        effects.push({ type: 'GAIN_SIGNAL_FROM_HAND', value: parseInt(parts[1], 10) });
      }

      // Gestion du format BONUS_IF_COVERED:type
      else if (passive.startsWith('BONUS_IF_COVERED:')) {
        const parts = passive.split(':');
        effects.push({ type: 'BONUS_IF_COVERED', target: parts[1], value: 1 });
      }

      // Gestion du format SCORE_IF_UNIQUE:x
      else if (passive.startsWith('SCORE_IF_UNIQUE:')) {
        const parts = passive.split(':');
        effects.push({ type: 'SCORE_IF_UNIQUE', value: parseInt(parts[1], 10) });
      }

      // Gestion du format KEEP_CARD_IF_ONLY
      else if (passive === 'KEEP_CARD_IF_ONLY') {
        effects.push({ type: 'KEEP_CARD_IF_ONLY', value: true });
      }

      // Gestion du format NO_DATA
      else if (passive === 'NO_DATA') {
        effects.push({ type: 'NO_DATA', value: true });
      }

      // Gestion du format ANY_PROBE
      else if (passive === 'ANY_PROBE') {
        effects.push({ type: 'ANY_PROBE', value: true });
      }

      // Gestion du format GAIN_SIGNAL_ADJACENTS
      else if (passive === 'GAIN_SIGNAL_ADJACENTS') {
        effects.push({ type: 'GAIN_SIGNAL_ADJACENTS', value: true });
      }

      // Gestion du format SCORE_PER_SECTOR:color:value
      else if (passive.startsWith('SCORE_PER_SECTOR:')) {
        const parts = passive.split(':');
        if (parts.length === 3) {
          effects.push({ type: 'SCORE_PER_SECTOR', target: parts[1], value: parseInt(parts[2], 10) });
        }
      }

      // Gestion du format IGNORE_SATELLITE_LIMIT
      else if (passive === 'IGNORE_SATELLITE_LIMIT') {
        effects.push({ type: 'IGNORE_SATELLITE_LIMIT', value: true });
      }

      // Gestion du format GAIN_LANDING_AND_SPECIMEN
      // Cartes Mascamites « … et prélevez un spécimen » (lune sans technologie, orbite ou atterrissage) et Étude de l'Écosystème
      else if (passive === 'GAIN_SATELLITE_LANDING_AND_SPECIMEN' || passive === 'GAIN_ORBIT_OR_LAND_AND_SPECIMEN' || passive === 'GAIN_SPECIMEN_BONUS') {
        effects.push({ type: passive, value: true });
      }
      // Trace de vie d'une couleur pour une espèce où le joueur en a déjà une (cartes 98 à 100)
      else if (passive.startsWith('GAIN_LIFETRACE_IF_ALREADY:') || passive.startsWith('GAIN_LIFETRACE_IF_MEDIA:')) {
        const parts = passive.split(':');
        effects.push({ type: parts[0], target: parts[1], value: parseInt(parts[2], 10) || 1 });
      }
      // Réception d'une carte Centaurien (palier de message atteint) : revenus, ou récompense <ressource>:<valeur>...
      else if (passive === 'RECEPTION_REVENUE') {
        effects.push({ type: 'RECEPTION_REVENUE', value: true });
      }
      else if (passive.startsWith('RECEPTION:')) {
        effects.push({ type: 'RECEPTION', value: passive.slice('RECEPTION:'.length) });
      }
      // Prendre en main les cartes de la rangée (ET.16)
      else if (passive === 'TAKE_CARD_ROW') {
        effects.push({ type: 'TAKE_CARD_ROW', value: true });
      }
      // Glyphides : choix entre deux groupes de symboles (GLYPH_CHOICE:carre*2,rond|etoile*2,nuage), fin de partie
      else if (passive.startsWith('GLYPH_CHOICE:')) {
        effects.push({ type: 'GLYPH_CHOICE', value: passive.slice('GLYPH_CHOICE:'.length) });
      }
      else if (passive.startsWith('GLYPH_MOST_SYMBOL:') || passive.startsWith('GLYPH_LARGEST_SET:')) {
        const [type, value] = passive.split(':');
        effects.push({ type, value: parseInt(value, 10) || 1 });
      }
      // Fin de partie : PV par trace de vie marquée pour une espèce (ET.5, ET.24)
      else if (passive.startsWith('SCORE_PER_SPECIES_LIFETRACE:')) {
        const parts = passive.split(':');
        // Avec une couleur (ET.66 à ET.68) : PV par trace de cette couleur marquée pour l'espèce
        const color = parts[3] ? ({ red: LifeTraceType.RED, yellow: LifeTraceType.YELLOW, blue: LifeTraceType.BLUE } as Record<string, LifeTraceType>)[parts[3]] : undefined;
        if (color) effects.push({ type: 'SCORE_PER_SPECIES_COLOR_LIFETRACE', target: parts[1], value: { amount: parseInt(parts[2], 10) || 1, scope: color } });
        else effects.push({ type: 'SCORE_PER_SPECIES_LIFETRACE', target: parts[1], value: parseInt(parts[2], 10) || 1 });
      }
      // Amibe (ET.74) : retirer un de ses marqueurs des pistes de l'Amibe pour les organites de la section de sa couleur
      else if (passive === 'REMOVE_AMOEBA_MARKER') {
        effects.push({ type: 'REMOVE_AMOEBA_MARKER', value: true });
      }
      // Bonus d'un atterrissage gagné par la carte sur une planète précise : GAIN_ON_LAND:<planète>:<ressource>:<valeur> (ET.30)
      else if (passive.startsWith('GAIN_ON_LAND:') && passive.split(':').length === 4) {
        const parts = passive.split(':');
        effects.push({ type: 'LAND_BONUS', target: parts[1], value: `${parts[2]}:${parts[3]}` });
      }
      // Défausser 1 Token pour un gain, pendant l'action de la carte : GAIN_ON_TOKEN:<gain>:<valeur> une fois (ET.24, ET.28),
      // GAIN_ON_TOKEN_AND_LAND:<gain>:<valeur> autant de fois que voulu, puis 1 Atterrissage (ET.25)
      else if (passive.startsWith('GAIN_ON_TOKEN:') || passive.startsWith('GAIN_ON_TOKEN_AND_LAND:')) {
        const parts = passive.split(':');
        if (parts.length === 3) {
          effects.push({ type: parts[0] === 'GAIN_ON_TOKEN' ? 'DISCARD_TOKEN_FOR' : 'DISCARD_TOKENS_THEN_LAND', target: parts[1], value: parseInt(parts[2], 10) });
        }
      }
      // Gain pour chaque signal marqué sur Oumuamua pendant l'action de la carte (ET.21), ou pour le premier (GAIN_ON_FIRST_SIGNAL, ET.22)
      else if (passive.startsWith('GAIN_ON_SIGNAL:oumuamua:') || passive.startsWith('GAIN_ON_FIRST_SIGNAL:oumuamua:')) {
        const parts = passive.split(':');
        if (parts.length === 4) {
          effects.push({ type: 'OUMUAMUA_SIGNAL_BONUS', target: parts[0] === 'GAIN_ON_SIGNAL' ? 'each' : 'first', value: `${parts[2]}:${parts[3]}` });
        }
      }
      else if (passive === 'GAIN_LANDING_AND_SPECIMEN') {
        effects.push({ type: 'GAIN_LANDING_AND_SPECIMEN', value: true });
      }

      // Gestion du format SCORE_PER_ORBITER_LANDER:planet:value
      else if (passive.startsWith('SCORE_PER_ORBITER_LANDER:')) {
        const parts = passive.split(':');
        if (parts.length === 3) {
          effects.push({ type: 'SCORE_PER_ORBITER_LANDER', target: parts[1], value: parseInt(parts[2], 10) });
        }
      }

      // Gestion du format SCORE_PER_COVERED_SECTOR:color:value
      else if (passive.startsWith('SCORE_PER_COVERED_SECTOR:')) {
        const parts = passive.split(':');
        if (parts.length === 3) {
          effects.push({ type: 'SCORE_PER_COVERED_SECTOR', target: parts[1], value: parseInt(parts[2], 10) });
        }
      }

      // Gestion du format SCORE_PER_LIFETRACE:color:value
      else if (passive.startsWith('SCORE_PER_LIFETRACE:')) {
        const parts = passive.split(':');
        if (parts.length === 3) {
          effects.push({ type: 'SCORE_PER_LIFETRACE', target: parts[1], value: parseInt(parts[2], 10) });
        }
      }

      // Gestion du format SCORE_PER_SIGNAL:any:value
      else if (passive.startsWith('SCORE_PER_SIGNAL:')) {
        const parts = passive.split(':');
        if (parts.length === 3) {
          effects.push({ type: 'SCORE_PER_SIGNAL', target: parts[1], value: parseInt(parts[2], 10) });
        }
      }

      // Gestion du format SCORE_SOLVAY
      else if (passive === 'SCORE_SOLVAY') {
        effects.push({ type: 'SCORE_SOLVAY', value: 1 });
      }

      // Gestion du format SCORE_PER_TECH_CATEGORY:category:value
      else if (passive.startsWith('SCORE_PER_TECH_CATEGORY:')) {
        const parts = passive.split(':');
        if (parts.length === 3) {
          effects.push({ type: 'SCORE_PER_TECH_CATEGORY', target: parts[1], value: parseInt(parts[2], 10) });
        }
      }

      // Gestion du format SCORE_IF_PROBE_ON_ASTEROID:value
      else if (passive.startsWith('SCORE_IF_PROBE_ON_ASTEROID:')) {
        const parts = passive.split(':');
        effects.push({ type: 'SCORE_IF_PROBE_ON_ASTEROID', value: parseInt(parts[1], 10) });
      }

      // Gestion du format SCORE_PER_TRACE:any:value (pour carte 75)
      else if (passive.startsWith('SCORE_PER_TRACE:')) {
        const parts = passive.split(':');
        effects.push({ type: 'SCORE_PER_TRACE', target: parts[1], value: parseInt(parts[2], 10) });
      }

      // Gestion du format NO_MEDIA
      else if (passive === 'NO_MEDIA') {
        effects.push({ type: 'NO_MEDIA', value: true });
      }

      // ET.15 : parmi les cartes piochées, une défaussée pour son action gratuite, une autre pour son revenu
      else if (passive === 'DISCARD_DRAWN_FOR_ACTION_AND_REVENUE') {
        effects.push({ type: 'DISCARD_DRAWN_FOR_ACTION_AND_REVENUE', value: true });
      }
      // Gestion du format GAIN_MOVE_IF_ANOMALY
      else if (passive === 'GAIN_MOVE_IF_ANOMALY') {
        effects.push({ type: 'GAIN_MOVE_IF_ANOMALY', value: true });
      }

      // Gestion du format GAIN_REWARD_NEXT_ANOMALY
      else if (passive === 'GAIN_REWARD_NEXT_ANOMALY') {
        effects.push({ type: 'GAIN_REWARD_NEXT_ANOMALY', value: true });
      }

      // Cartes du paquet principal de l'extension (main_ext1.csv) : CODE, CODE:<nombre>, CODE:<cible> ou CODE:<cible>:<nombre>
      else if (EXPANSION_PASSIVES.has(passive.split(':')[0])) {
        effects.push(parseCodeWithTarget(passive));
      }

      // Gestion du format SCORE_PER_ANOMALY:value
      else if (passive.startsWith('SCORE_PER_ANOMALY')) {
        const parts = passive.split(':');
        effects.push({ type: 'SCORE_PER_ANOMALY', value: parseInt(parts[1], 10) });
      }
    }
    return effects;
  }

  private static parsePermanentEffects(constraint: string): CardEffect[] {
    if (!constraint) return [];
    const effects: CardEffect[] = [];

    // Séparer les effets multiples (ex: "GAIN_ON_ORBIT:media:2 + GAIN_ON_LAND:media:2")
    const permanents = constraint.split('+').map(p => p.trim());

    for (const permanent of permanents) {
      // Gestion du format GAIN_ON_ORBIT:target:value
      if (permanent.startsWith('GAIN_ON_ORBIT:')) {
        const parts = permanent.split(':');
        if (parts.length === 3) {
          effects.push({ type: 'GAIN_ON_ORBIT', target: parts[1], value: permanent });
        }
      }

      // Gestion du format GAIN_ON_LAND:target:value
      // (le format à 4 éléments est un bonus d'atterrissage de la carte : LAND_BONUS, voir parsePassiveEffects)
      else if (permanent.startsWith('GAIN_ON_LAND:')) {
        const parts = permanent.split(':');
        if (parts.length === 3) {
          effects.push({ type: 'GAIN_ON_LAND', target: parts[1], value: permanent });
        }
      }

      // Gestion du format GAIN_ON_ORBIT_OR_LAND:target:value
      else if (permanent.startsWith('GAIN_ON_ORBIT_OR_LAND:')) {
        const parts = permanent.split(':');
        if (parts.length === 3) {
          effects.push({ type: 'GAIN_ON_ORBIT_OR_LAND', target: parts[1], value: permanent });
        }
      }

      // Gestion du format GAIN_ON_LAUNCH:target:value
      else if (permanent.startsWith('GAIN_ON_LAUNCH:')) {
        const parts = permanent.split(':');
        if (parts.length === 3) {
          effects.push({ type: 'GAIN_ON_LAUNCH', target: parts[1], value: permanent });
        }
      }

      // Gestion du format GAIN_ON_SCAN:target:value
      else if (permanent.startsWith('GAIN_ON_SCAN:')) {
        const parts = permanent.split(':');
        if (parts.length === 3) {
          effects.push({ type: 'GAIN_ON_SCAN', target: parts[1], value: permanent });
        }
      }

      // Gestion du format GAIN_ON_SIGNAL:color:target:value
      else if (permanent.startsWith('GAIN_ON_SIGNAL:')) {
        const parts = permanent.split(':');
        if (parts.length === 4) {
          if (parts[1] === 'yellow') effects.push({ type: 'GAIN_ON_YELLOW_SIGNAL', target: parts[2], value: permanent });
          else if (parts[1] === 'red') effects.push({ type: 'GAIN_ON_RED_SIGNAL', target: parts[2], value: permanent });
          else if (parts[1] === 'blue') effects.push({ type: 'GAIN_ON_BLUE_SIGNAL', target: parts[2], value: permanent });
          // oumuamua : gain de la carte pendant son action (OUMUAMUA_SIGNAL_BONUS, voir parsePassiveEffects)
        }
      }

      // Gestion du format GAIN_ON_TECH:color:target:value
      else if (permanent.startsWith('GAIN_ON_TECH:')) {
        const parts = permanent.split(':');
        if (parts.length === 4) {
          if (parts[1] === 'yellow') effects.push({ type: 'GAIN_ON_YELLOW_TECH', target: parts[2], value: permanent });
          else if (parts[1] === 'red') effects.push({ type: 'GAIN_ON_RED_TECH', target: parts[2], value: permanent });
          else if (parts[1] === 'blue') effects.push({ type: 'GAIN_ON_BLUE_TECH', target: parts[2], value: permanent });
          else if (parts[1] === 'any') effects.push({ type: 'GAIN_ON_ANY_TECH', target: parts[2], value: permanent });
        }
      }

      // Trace de vie marquée pour une espèce donnée (ET.73) : GAIN_ON_SPECIES_LIFETRACE:<espèce>:<ressource>:<valeur>
      else if (permanent.startsWith('GAIN_ON_SPECIES_LIFETRACE:') && permanent.split(':').length === 4) {
        effects.push({ type: 'GAIN_ON_SPECIES_LIFETRACE', target: permanent.split(':')[1], value: permanent });
      }

      // Gestion du format GAIN_ON_LIFETRACE:color:target:value
      else if (permanent.startsWith('GAIN_ON_LIFETRACE:')) {
        const parts = permanent.split(':');
        if (parts.length === 4) {
          if (parts[1] === 'yellow') effects.push({ type: 'GAIN_ON_YELLOW_LIFETRACE', target: parts[2], value: permanent });
          else if (parts[1] === 'red') effects.push({ type: 'GAIN_ON_RED_LIFETRACE', target: parts[2], value: permanent });
          else if (parts[1] === 'blue') effects.push({ type: 'GAIN_ON_BLUE_LIFETRACE', target: parts[2], value: permanent });
          else if (parts[1] === 'any') effects.push({ type: 'GAIN_ON_ANY_LIFETRACE', target: parts[2], value: permanent });
        }
      }

      // Gestion du format GAIN_ON_VISIT:object:target:value
      else if (permanent.startsWith('GAIN_ON_VISIT:')) {
        const parts = permanent.split(':');
        if (parts.length === 4) {
          if (parts[1] === 'jupiter') effects.push({ type: 'GAIN_ON_VISIT_JUPITER', target: parts[2], value: permanent });
          else if (parts[1] === 'saturn') effects.push({ type: 'GAIN_ON_VISIT_SATURN', target: parts[2], value: permanent });
          else if (parts[1] === 'mercury') effects.push({ type: 'GAIN_ON_VISIT_MERCURY', target: parts[2], value: permanent });
          else if (parts[1] === 'venus') effects.push({ type: 'GAIN_ON_VISIT_VENUS', target: parts[2], value: permanent });
          else if (parts[1] === 'uranus') effects.push({ type: 'GAIN_ON_VISIT_URANUS', target: parts[2], value: permanent });
          else if (parts[1] === 'neptune') effects.push({ type: 'GAIN_ON_VISIT_NEPTUNE', target: parts[2], value: permanent });
          else if (parts[1] === 'planet') effects.push({ type: 'GAIN_ON_VISIT_PLANET', target: parts[2], value: permanent }); // excluding earth
          else if (parts[1] === 'asteroid') effects.push({ type: 'GAIN_ON_VISIT_ASTEROID', target: parts[2], value: permanent });
        }
      }

      // Extension : visite d'une planète où le joueur a un orbiteur (EXT.21), passe (EXT.33) : <code>:<ressource>:<valeur>
      else if ((permanent.startsWith('GAIN_ON_VISIT_ORBITED:') || permanent.startsWith('GAIN_ON_PASS:')) && permanent.split(':').length === 3) {
        const parts = permanent.split(':');
        effects.push({ type: parts[0], target: parts[1], value: permanent });
      }

      // Gestion du format GAIN_ON_PLAY:cost:target:value
      else if (permanent.startsWith('GAIN_ON_PLAY:')) {
        const parts = permanent.split(':');
        if (parts.length === 4) {
          if (parts[1] === '1') effects.push({ type: 'GAIN_ON_PLAY_1_CREDIT', target: parts[2], value: permanent });
          else if (parts[1] === '2') effects.push({ type: 'GAIN_ON_PLAY_2_CREDITS', target: parts[2], value: permanent });
          else if (parts[1] === '3') effects.push({ type: 'GAIN_ON_PLAY_3_CREDITS', target: parts[2], value: permanent });
        }
      }

      // Gestion du format GAIN_ON_DISCARD:resource:target:value
      else if (permanent.startsWith('GAIN_ON_DISCARD:')) {
        const parts = permanent.split(':');
        if (parts.length === 4) {
          if (parts[1] === 'media') effects.push({ type: 'GAIN_ON_DISCARD_MEDIA', target: parts[2], value: permanent });
          else if (parts[1] === 'data') effects.push({ type: 'GAIN_ON_DISCARD_DATA', target: parts[2], value: permanent });
          else if (parts[1] === 'move') effects.push({ type: 'GAIN_ON_DISCARD_MOVE', target: parts[2], value: permanent });
        }
      }

      // Gestion du format GAIN_IF_... (Missions conditionnelles)
      else if (permanent.startsWith('GAIN_IF_')) {
        const parts = permanent.split(':').map(p => p.trim());
        // On stocke la contrainte brute comme effet pour qu'elle apparaisse dans les requirements
        effects.push({ type: parts[0], target: parts[1], value: permanent });
      }
    }
    return effects;
  }


  private static parseDanger(constraint: string): number | undefined {
    if (!constraint) return undefined;
    const dangerMatch = constraint.match(/DANGER:(\d+)/);
    if (dangerMatch) {
        return parseInt(dangerMatch[1], 10);
    }
    return undefined;
  }
}
