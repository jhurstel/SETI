import { Card, CardType, FreeActionType, SectorType, RevenueType, CardEffect, TechnologyCategory, LifeTraceType, CostType } from './types';
import { parseGlyphSymbol } from './glyphs';
import { parseAmoebaColor } from './amoeba';
import { trace } from './trace';
import { parseAgencies, parseQuickStarts } from './expansionData';
import { parseExplorationCards } from './arkhos';
import { parsePassiveEffects } from './passiveEffects';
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

      let cost: number;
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
        passiveEffects: parsePassiveEffects(contrainte.trim()),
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
