import { effectNumber } from '../core/cardEffects';
import { SpeciesSystem } from './SpeciesSystem';
import { AgencySystem } from './AgencySystem';
import { ResourceSystem } from './ResourceSystem';
import { actionCost, missingCostReason, xenolabRefusal } from '../core/agencyRules';
import { cloneGame } from '../core/cloneGame';
import { Game, Technology, GAME_CONSTANTS, TechnologyCategory, HistoryEntry, RuleCheck, InteractionState } from '../core/types';
import { ComputerSystem } from './ComputerSystem';
import { ProbeSystem } from './ProbeSystem';
import { CardSystem } from './CardSystem';
import { requirePlayer } from '../core/players';

/** Missions déclenchées par une technologie, selon sa catégorie (couleur) */
const TECH_TRIGGERS: Partial<Record<TechnologyCategory, string>> = {
  [TechnologyCategory.EXPLORATION]: 'GAIN_ON_YELLOW_TECH',
  [TechnologyCategory.OBSERVATION]: 'GAIN_ON_RED_TECH',
  [TechnologyCategory.COMPUTING]: 'GAIN_ON_BLUE_TECH',
};

export class TechnologySystem {

  /** Pile d'une technologie : son identifiant sans le numéro d'exemplaire (« exploration-2-3 » → « exploration-2 ») */
  static stackId(tech: Technology): string {
    return tech.id.substring(0, tech.id.lastIndexOf('-'));
  }

  /**
   * Technologies que le joueur peut prendre : le dessus de chaque pile non vide, dans les catégories
   * autorisées, dont il n'a pas déjà un exemplaire, et (sharedOnly) qu'un adversaire possède déjà.
   * Même liste pour le joueur humain (plateau des technologies) et pour les robots.
   */
  static acquirableTechs(game: Game, playerId: string, options: { categories?: TechnologyCategory[]; sharedOnly?: boolean } = {}): Technology[] {
    const player = requirePlayer(game, playerId);
    const owned = new Set(player.technologies.map(t => this.stackId(t)));
    const shared = new Set(game.players.filter(p => p.id !== playerId).flatMap(p => p.technologies.map(t => this.stackId(t))));
    const result: Technology[] = [];
    (game.board.technologyBoard?.categorySlots || []).forEach(slot => {
      if (options.categories && !options.categories.includes(slot.category)) return;
      const seen = new Set<string>();
      slot.technologies.forEach(tech => {
        const stack = this.stackId(tech);
        if (seen.has(stack)) return;
        seen.add(stack);
        if (owned.has(stack) || (options.sharedOnly && !shared.has(stack))) return;
        result.push(tech);
      });
    });
    return result;
  }

  static canResearchTech(game: Game, playerId: string, xenolab: boolean = false): RuleCheck<'canResearch'> {
    const player = requirePlayer(game, playerId);

    // Tuile Xenolab (extension) : coût réduit, si elle est active ; Fenwick : 5 Médias
    const xenolabReason = xenolab ? xenolabRefusal(player, 'research') : undefined;
    if (xenolabReason) return { canResearch: false, reason: xenolabReason };
    const costReason = missingCostReason(player, actionCost(game, player, 'research', xenolab));
    if (costReason) return { canResearch: false, reason: costReason };

    return { canResearch: true };
  }

  /** Au moins une technologie disponible pour ce gain (sinon le gain est perdu) */
  public static canAcquireTech(game: Game, playerId: string, categories?: TechnologyCategory[]): boolean {
    return this.acquirableTechs(game, playerId, { categories }).length > 0;
  }

  static acquireTechnology(game: Game, playerId: string, tech: Technology, targetComputerCol?: number, noTileBonus: boolean = false): { updatedGame: Game, gains: string[], historyEntries: HistoryEntry[], newPendingInteractions: InteractionState[] } {
    let updatedGame = cloneGame(game);
    let player = requirePlayer(updatedGame, playerId);
    const historyEntries: HistoryEntry[] = [];
    // Conséquences écrites sous le message de la technologie (sonde lancée)
    const subEntries: HistoryEntry[] = [];
    const newPendingInteractions: InteractionState[] = [];
    const updatedTechBoard = updatedGame.board.technologyBoard;

    // Remove tech from board
    if (updatedTechBoard.categorySlots) {
      for (const slot of updatedTechBoard.categorySlots) {
        const index = slot.technologies.findIndex(t => t.id === tech.id);
        if (index !== -1) {
          slot.technologies.splice(index, 1);
          break;
        }
      }
      updatedTechBoard.available = updatedTechBoard.categorySlots.flatMap(s => s.technologies);
    }

    // Add to player
    player.technologies.push(tech);

    // Assign to computer slot (if needed)
    if (targetComputerCol !== undefined) {
      ComputerSystem.assignTechnology(player, tech, targetComputerCol);
    }

    // Apply bonuses
    const gains: string[] = [];
    if (!noTileBonus) {
      //const { updatedGame: gameAfterBonus, newPendingInteractions, passiveGains, logs, historyEntries } = ResourceSystem.processBonuses(tech.bonus, updatedGame, currentPlayer.id);
      if (tech.bonus.pv) {
        player.score += tech.bonus.pv;
        gains.push(`${tech.bonus.pv} PV`);
      }
      if (tech.bonus.media) {
        player.mediaCoverage = Math.min(player.mediaCoverage + tech.bonus.media, GAME_CONSTANTS.MAX_MEDIA_COVERAGE);
        gains.push(`${tech.bonus.media} Média`);
      }
      if (tech.bonus.credits) {
        player.credits += tech.bonus.credits;
        gains.push(`${tech.bonus.credits} Crédit`);
      }
      if (tech.bonus.energy) {
        player.energy += tech.bonus.energy;
        gains.push(`${tech.bonus.energy} Énergie`);
      }
      if (tech.bonus.data) {
        player.data = Math.min((player.data || 0) + tech.bonus.data, GAME_CONSTANTS.MAX_DATA);
        gains.push(`${tech.bonus.data} Data`);
      }
      if (tech.bonus.anycard) {
        // Carte au choix (rangée ou pioche) : le choix écrit d'où elle vient, en sous-action (InteractionChoices.acquireCard)
        newPendingInteractions.push({ type: 'ACQUIRING_CARD', count: tech.bonus.anycard, isFree: true });
        gains.push(`${tech.bonus.anycard} Carte`);
      }
      if (tech.bonus.probe) {
        const result = ProbeSystem.launchProbe(updatedGame, player.id, true, false);
        if (result.probeId) {
          updatedGame = result.updatedGame;
          player = updatedGame.players.find(p => p.id === playerId)!;
          // Le lancement suit le message de la technologie (il en est une conséquence)
          subEntries.push(...result.historyEntries.map(e => ({ ...e, sequenceId: '' })));
          newPendingInteractions.push(...result.newPendingInteractions);
          gains.push(`1 Sonde`);
        } else {
          gains.push(`1 Sonde (Perdue: Limite atteinte)`);
        }
      }
    }
    // Glyphides (extension) : jeton Glyphe de la pile (posé tant qu'elle avait sa tuile 2 PV)
    const glyph = SpeciesSystem.takeGlyph(updatedGame, playerId, 'onTechStacks', tech.id.substring(0, tech.id.lastIndexOf('-')));
    if (glyph) gains.push(glyph.replace('gagne ', ''));

    // Traitement des buffs actifs (ex: Recherche Ciblée, Coopération Scientifique), avant le message : leurs gains y sont écrits
    const buffsToRemove: number[] = [];
    player.activeBuffs.forEach((buff, index) => {
      if (buff.type === 'SCORE_PER_TECH_TYPE') {
        // Identifier la catégorie de la tech acquise
        const categoryPrefix = ['exploration', 'observation', 'computing'].find(prefix => tech.id.startsWith(prefix));
        if (categoryPrefix) {
          // Compter les technologies de ce type possédées par le joueur (incluant la nouvelle)
          const count = player.technologies.filter(t => t.id.startsWith(categoryPrefix)).length;
          const points = count * effectNumber(buff);
          if (points > 0) {
            player.score += Number(points);
            gains.push(`${points} PV (${buff.source})`);
          }
          buffsToRemove.push(index);
        }
      } else if (buff.type === 'MEDIA_IF_SHARED_TECH') {
        // Vérifier si un autre joueur possède une technologie de la même famille (même ID de base)
        // Les IDs sont du format 'category-X-Y', on veut 'category-X'
        const baseId = tech.id.substring(0, tech.id.lastIndexOf('-'));

        let isShared = false;
        for (const otherPlayer of game.players) {
          if (otherPlayer.id === playerId) continue;

          const hasSameTech = otherPlayer.technologies.some(t => t.id.startsWith(baseId));
          if (hasSameTech) {
            isShared = true;
            break;
          }
        }

        if (isShared) {
          player.mediaCoverage = Math.min(player.mediaCoverage + (effectNumber(buff) || 0), GAME_CONSTANTS.MAX_MEDIA_COVERAGE);
          gains.push(`${buff.value} Média (${buff.source})`);
          buffsToRemove.push(index);
        }
      }
    });

    // Nettoyer les buffs consommés
    if (buffsToRemove.length > 0) {
      player.activeBuffs = player.activeBuffs.filter((_, index) => !buffsToRemove.includes(index));
    }

    historyEntries.push({ message: `acquiert technologie "${tech.type} ${tech.name}"${gains.length > 0 ? ` et gagne ${gains.join(', ')}` : ''}`, playerId, sequenceId: '' });
    historyEntries.push(...subEntries);

    // Agence (extension) : Turing (Média pour une technologie Informatique), Helion (emplacement Récompense)
    const agencyGain = AgencySystem.onResearch(updatedGame, player, tech.type);
    if (agencyGain.texts.length > 0) {
      const res = ResourceSystem.processBonuses(agencyGain.bonus, updatedGame, playerId, 'agency', '');
      updatedGame = res.updatedGame;
      player = requirePlayer(updatedGame, playerId);
      historyEntries.push({ message: `${res.logs.join(', ')} ${agencyGain.texts.join(', ')}`, playerId, sequenceId: '' });
      newPendingInteractions.push(...res.newPendingInteractions);
    }
    if (agencyGain.triggered) historyEntries.push({ message: 'déclenche une mission à recouvrir', playerId, sequenceId: '' });

    // Traitement des missions conditionnelles (GAIN_ON_TECH)
    const hasFulfillable = CardSystem.processMissionBuffs(player, buff => buff.type === 'GAIN_ON_ANY_TECH' || buff.type === TECH_TRIGGERS[tech.type]);
    if (hasFulfillable) {
      historyEntries.push({ message: 'déclenche une mission à recouvrir', playerId, sequenceId: ''});
    }

    return { updatedGame, gains, historyEntries, newPendingInteractions };
  }
}