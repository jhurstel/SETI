import { getObjectPosition } from '../core/SolarSystemPosition';
import { glyphRewards } from '../core/glyphs';
import { amoebaSectionName, amoebaState, sectionOrganelles } from '../core/amoeba';
import { SpeciesSystem } from './SpeciesSystem';
import { performRotation } from './RotationSystem';
import { Game, GAME_CONSTANTS, Bonus, InteractionState, TechnologyCategory, SectorType, HistoryEntry, ProbeState, LifeTraceType } from '../core/types';
import { cloneGame } from '../core/cloneGame';
import { CardSystem } from './CardSystem';
import { ProbeSystem } from './ProbeSystem';
import { NO_RESERVATION_NOTE } from './ComputerSystem';
import { ScanSystem } from './ScanSystem';
import { TechnologySystem } from './TechnologySystem';
import { random } from '../core/random';
import { privateText } from '../core/historyText';
import { requirePlayer } from '../core/players';
import { anomalySector, nextAnomaly } from '../core/anomalies';

export class ResourceSystem {

  static RESOURCE_CONFIG: Record<string, { label: string, plural: string, color: string, regex: RegExp }> = {
    CREDIT: {
        label: 'Crédit', plural: 'Crédits', color: '#ffd700',
        regex: /Crédit(?:s?)|Credit(?:s?)|crédit(?:s?)|credit(?:s?)/
    },
    ENERGY: {
        label: 'Énergie', plural: 'Énergies', color: '#4caf50',
        regex: /Énergie(?:s?)|énergie(?:s?)|Energie(?:s?)|energie(?:s?)/
    },
    MEDIA: {
        label: 'Média', plural: 'Médias', color: '#ff6b6b',
        regex: /Média(?:s?)|Media(?:s?)|média(?:s?)|media(?:s?)/
    },
    DATA: {
        label: 'Donnée', plural: 'Données', color: '#03a9f4',
        regex: /Donnée(?:s?)|donnée(?:s?)|Data|data/
    },
    CARD: {
        label: 'Carte', plural: 'Cartes', color: '#aaffaa',
        regex: /Carte(?:s?)|carte(?:s?)/
    },
    // Carte piochée (« 1 Pioche », comme sur les cartes) ; « Carte » : prise dans la rangée ou piochée, au choix
    DRAW: {
        label: 'Pioche', plural: 'Pioches', color: '#aaffaa',
        regex: /Pioche(?:s?)/
    },
    PV: {
        label: 'PV', plural: 'PVs', color: '#fff',
        regex: /\bPV\b/
    },
    SONDE: {
        label: 'Sonde', plural: 'Sondes', color: '#fff',
        regex: /Sonde(?:s?)|sonde(?:s?)/
    },
    TECH: {
        label: 'Technologie', plural: 'Technologies', color: '#fff',
        regex: /Technologie(?:s?)|technologie(?:s?)/
    },
    SIGNAL_TOKEN: {
        label: 'Jeton Signal', plural: 'Jetons Signal', color: '#e0559b',
        regex: /Jetons? Signal/
    },
    RESERVATION: {
        label: 'Réservation', plural: 'Réservations', color: '#fff',
        regex: /Réservation(?:s?)|réservation(?:s?)|Reservation(?:s?)|reservation(?:s?)/
    }
  };

  static formatResource(amount: number, type: string): string {
    const absAmount = Math.abs(amount);
    const plural = absAmount > 1 ? 's' : '';
    let label = type;
    const key = type.toUpperCase();

    if (key === 'PV') label = 'PV';
    else if (key === 'MEDIA' || key === 'MEDIAS') label = `Média${plural}`;
    else if (key === 'DATA' || key === 'DATAS') label = `Donnée${plural}`;
    else if (key === 'CREDIT' || key === 'CREDITS') label = `Crédit${plural}`;
    else if (key === 'ENERGY' || key === 'ENERGIE') label = `Énergie${plural}`;
    else if (key === 'CARD' || key === 'CARDS' || key === 'CARTES') label = `Carte${plural}`;
    else if (key === 'DRAW') label = `Pioche${plural}`;
    else if (key === 'PROBE' || key === 'PROBES' || key === 'SONDE') label = `Sonde${plural}`;
    else if (key === 'LANDING' || key === 'LANDINGS') label = `Atterrissage${plural}`;
    else if (key === 'TOKEN' || key === 'TOKENS') label = `Token${plural}`;
    else if (key === 'SIGNAL_TOKEN') label = `Jeton${plural} Signal`;
    else if (key === 'REVENUE' || key === 'REVENUES') label = `Réservation${plural}`;

    return `${amount} ${label}`;
  }

  // Helper pour formater les bonus
  static formatBonus(bonus: Bonus): string[] {
    const items: string[] = [];
    if (bonus.pv) items.push(`${bonus.pv} PV`);
    if (bonus.media) items.push(`${bonus.media} Média`);
    if (bonus.credits) items.push(`${bonus.credits} Crédit`);
    if (bonus.energy) items.push(`${bonus.energy} Énergie`);
    if (bonus.card) items.push(`${bonus.card} Pioche`);
    if (bonus.speciesCard) items.push(`${bonus.speciesCard} Carte Alien`);
    if (bonus.data) items.push(`${bonus.data} Donnée`);

    if (bonus.signals) {
      bonus.signals.forEach(s => {
        items.push(`${s.amount} Signal (${s.scope})`);
      });
    }

    if (bonus.scan) items.push(`${bonus.scan} Scan`);

    if (bonus.revenue) items.push(`${bonus.revenue} Réservation`);
    if (bonus.anycard) items.push(`${bonus.anycard} Carte`);

    if (bonus.lifetraces) {
      bonus.lifetraces.forEach(l => {
        // Accord en genre et en nombre (« 1 Trace Bleue », « 2 Traces Jaunes ») ; la valeur de l'énumération reste celle du CSV
        const plural = l.amount > 1 ? 's' : '';
        const color = l.scope === LifeTraceType.BLUE ? 'Bleue' : l.scope;
        items.push(`${l.amount} Trace${plural} ${color}${plural}`);
      });
    }

    if (bonus.technologies) {
      bonus.technologies.forEach(t => {
        const scopeText = Array.isArray(t.scope) ? t.scope.join(' ou ') : t.scope;
        items.push(`${t.amount} Tech ${scopeText}`);
      });
    }

    if (bonus.probe) items.push(`${bonus.probe} Sonde`);
    if (bonus.landing) items.push(`${bonus.landing} Atterrisseur`);
    if (bonus.orbit) items.push(`${bonus.orbit} Orbiteur`);
    if (bonus.movements) items.push(`${bonus.movements} Déplacement`);
    if (bonus.token && bonus.token > 0) items.push(`${bonus.token} Token`);
    if (bonus.signalToken) items.push(`${bonus.signalToken} Jeton Signal`);
    // Amibe : symbole d'une case (organites de toute la section) ou d'une carte (un organite au choix)
    if (bonus.amoebaSection) items.push(`Organites de la section ${amoebaSectionName(bonus.amoebaSection)}`);
    bonus.amoeba?.forEach(a => items.push(`${a.amount} Amibe ${amoebaSectionName(a.color)}`));
    if (bonus.emptySlotPv) items.push(`${bonus.emptySlotPv} PV par case vide`);
    if (bonus.explorationMinor) items.push(`${bonus.explorationMinor} Exploration mineure`);
    if (bonus.explorationMajor) items.push(`${bonus.explorationMajor} Exploration majeure`);

    return items;
  };

  /**
   * Mélange un tableau de manière aléatoire (Fisher-Yates shuffle)
   */
  static shuffle<T>(array: T[]): T[] {
    const newArray = [...array];
    for (let i = newArray.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [newArray[i], newArray[j]] = [newArray[j], newArray[i]];
    }
    return newArray;
  }

  /**
   * Helper pour fusionner les bonus
   */
  /** Ressources gagnées directement (« 2 Médias », « 2 PV »…), dans l'ordre de la ligne « gagne … » de `processBonuses` */
  static formatPassiveGains(bonuses: Bonus): string[] {
    const gains: string[] = [];
    if (bonuses.media) gains.push(ResourceSystem.formatResource(bonuses.media, 'MEDIA'));
    if (bonuses.credits) gains.push(ResourceSystem.formatResource(bonuses.credits, 'CREDIT'));
    if (bonuses.energy) gains.push(ResourceSystem.formatResource(bonuses.energy, 'ENERGY'));
    if (bonuses.data) gains.push(ResourceSystem.formatResource(bonuses.data, 'DATA'));
    if (bonuses.pv) gains.push(ResourceSystem.formatResource(bonuses.pv, 'PV'));
    if (bonuses.probe) gains.push(ResourceSystem.formatResource(bonuses.probe, 'PROBE'));
    if (bonuses.landing) gains.push(ResourceSystem.formatResource(bonuses.landing, 'LANDING'));
    if (bonuses.token && bonuses.token > 0) gains.push(ResourceSystem.formatResource(bonuses.token, 'TOKEN'));
    if (bonuses.signalToken) gains.push(ResourceSystem.formatResource(bonuses.signalToken, 'SIGNAL_TOKEN'));
    if (bonuses.revenue) gains.push(ResourceSystem.formatResource(bonuses.revenue, 'REVENUE'));
    return gains;
  }

  /**
   * Messages de `processBonuses(bonuses)` sans la part `sourced` déjà annoncée avec sa carte (« gagne 2 PV (Bonus "…") ») :
   * la ligne « gagne … » ne garde que le reste des ressources (ou disparaît), pour ne pas compter deux fois le même gain.
   */
  static logsWithout(logs: string[], bonuses: Bonus, sourced: Bonus | undefined): string[] {
    const keys = ['media', 'credits', 'energy', 'data', 'pv', 'probe', 'landing', 'token', 'signalToken', 'revenue'] as const;
    if (!sourced || !keys.some(key => sourced[key])) return logs;
    const fullLine = `gagne ${ResourceSystem.formatPassiveGains(bonuses).join(', ')}`;
    const rest: Bonus = { ...bonuses };
    keys.forEach(key => { if (sourced[key]) rest[key] = (bonuses[key] || 0) - (sourced[key] || 0); });
    const restGains = ResourceSystem.formatPassiveGains(rest);
    return logs.flatMap(log => log !== fullLine ? [log] : restGains.length > 0 ? [`gagne ${restGains.join(', ')}`] : []);
  }

  static mergeBonuses(...bonuses: (Bonus | undefined)[]): Bonus {
    const result: Bonus = {};
    bonuses.forEach(b => {
      if (b) {
        ResourceSystem.accumulateBonus(b, result);
      }
    });
    return result;
  }

  static accumulateBonus(bonus: Bonus, accumulatedBonuses: Bonus) {
    // Vue indexée : les champs de Bonus sont hétérogènes (nombres, listes, booléens)
    const acc = accumulatedBonuses as Record<string, unknown>;
    for (const key in bonus) {
      const k = key as keyof Bonus;
      const val = bonus[k];

      if (val === undefined) continue;

      if (typeof val === 'number') {
        acc[k] = ((acc[k] as number | undefined) || 0) + val;
      } else if (Array.isArray(val)) {
        const existing = (acc[k] as unknown[] | undefined) || [];
        acc[k] = [...existing, ...val];
      } else {
        acc[k] = val;
      }
    }
  }

  /**
   * Échange : 2 crédits, 2 énergies ou 2 cartes de la main (défaussées) contre 1 crédit, 1 énergie ou 1 carte piochée.
   * Renvoie aussi le message d'historique.
   */
  static tradeResources(game: Game, playerId: string, spendType: string, gainType: string, cardIdsToSpend?: string[]): { updatedGame: Game, error?: string, historyEntries: HistoryEntry[] } {
    let updatedGame = cloneGame(game);
    const player = requirePlayer(updatedGame, playerId);
    let spentText = ResourceSystem.formatResource(2, spendType);

    const normalizedSpend = spendType.toLowerCase().trim().replace('é', 'e');
    const normalizedGain = gainType.toLowerCase().trim().replace('é', 'e');

    if (normalizedSpend === 'credit') {
      if (player.credits < 2) return { updatedGame: game, error: "Pas assez de crédits", historyEntries: [] };
      player.credits -= 2;
    } else if (normalizedSpend === 'energy') {
      if (player.energy < 2) return { updatedGame: game, error: "Pas assez d'énergie", historyEntries: [] };
      player.energy -= 2;
    } else if (normalizedSpend === 'card') {
      const spent = CardSystem.getHandCards(player).filter(c => cardIdsToSpend?.includes(c.id));
      if (!cardIdsToSpend || cardIdsToSpend.length !== 2 || spent.length !== 2) return { updatedGame: game, error: "2 cartes doivent être sélectionnées", historyEntries: [] };
      player.cards = player.cards.filter(c => !cardIdsToSpend.includes(c.id));
      updatedGame.decks.discardPile = [...updatedGame.decks.discardPile, ...spent];
      spentText = spent.map(c => `"${c.name}"`).join(' et ');
    } else {
      // Sans dépense reconnue, rien ne serait payé : refus (sinon gain gratuit, commande envoyée par un client en ligne)
      return { updatedGame: game, error: "Type de ressource à dépenser invalide", historyEntries: [] };
    }

    let gainedText = ResourceSystem.formatResource(1, gainType);
    if (normalizedGain === 'credit') {
      player.credits += 1;
    } else if (normalizedGain === 'energy') {
      player.energy += 1;
    } else if (normalizedGain === 'carte' || normalizedGain === 'card') {
      const handBefore = player.cards.map(c => c.id);
      updatedGame = CardSystem.drawCards(updatedGame, playerId, 1);
      const drawn = updatedGame.players.find(p => p.id === playerId)!.cards.find(c => !handBefore.includes(c.id));
      if (drawn) gainedText += ` ${privateText(playerId, `"${drawn.name}"`)}`;
    } else {
      return { updatedGame: game, error: "Type de ressource à recevoir invalide", historyEntries: [] };
    }

    return { updatedGame, historyEntries: [{ message: `échange ${spentText} contre ${gainedText}`, playerId }] };
  }

  /**
   * Échange de 2 crédits ou 2 énergies contre 1 carte, à prendre dans la rangée ou à piocher (règles, p. 19) :
   * paie le coût et renvoie le choix de la carte (ACQUIRING_CARD gratuit, comme l'achat avec 3 Médias).
   */
  static tradeForCard(game: Game, playerId: string, spendType: 'credit' | 'energy'): { updatedGame: Game, error?: string, historyEntries: HistoryEntry[], newPendingInteractions: InteractionState[] } {
    const updatedGame = cloneGame(game);
    const player = requirePlayer(updatedGame, playerId);
    if (spendType === 'credit') {
      if (player.credits < 2) return { updatedGame: game, error: "Pas assez de crédits", historyEntries: [], newPendingInteractions: [] };
      player.credits -= 2;
    } else {
      if (player.energy < 2) return { updatedGame: game, error: "Pas assez d'énergie", historyEntries: [], newPendingInteractions: [] };
      player.energy -= 2;
    }
    return {
      updatedGame,
      historyEntries: [{ message: `échange ${ResourceSystem.formatResource(2, spendType)} contre 1 carte`, playerId }],
      newPendingInteractions: [{ type: 'ACQUIRING_CARD', count: 1, isFree: true, playerId }],
    };
  }

  /**
   * Revenus de fin de manche en Médias ou en Données qui dépasseraient le maximum (ressource déjà au plafond ou presque) :
   * avertissement de la passe, ou null. Calculé sur la situation au moment de passer.
   */
  static lostRevenueWarning(game: Game, playerId: string): string | null {
    const player = requirePlayer(game, playerId);
    const lost = (revenue: number, current: number, max: number) => Math.max(0, Math.min(revenue, current + revenue - max));
    const parts = [
      { lost: lost(player.revenueMedia || 0, player.mediaCoverage, GAME_CONSTANTS.MAX_MEDIA_COVERAGE), key: 'MEDIA' },
      { lost: lost(player.revenueData || 0, player.data, GAME_CONSTANTS.MAX_DATA), key: 'DATA' },
    ].filter(p => p.lost > 0);
    if (parts.length === 0) return null;
    const what = parts.map(p => ResourceSystem.formatResource(p.lost, p.key)).join(' et ');
    return `Vos revenus de fin de manche dépassent le maximum : ${what} ${parts.length > 1 || parts[0].lost > 1 ? 'seront perdus' : 'sera perdu'}. Passer quand même ?`;
  }

  /**
   * Gain annoncé qui serait perdu (données ou médias au maximum, rien à réserver, aucune sonde à déplacer…) :
   * message d'avertissement à confirmer par le joueur, ou null si tout le gain est utilisable.
   */
  static lostBonusWarning(game: Game, playerId: string, bonus: Bonus): string | null {
    const player = requirePlayer(game, playerId);

    const missingGlyphs = bonus.glyph ? glyphRewards(game, bonus.glyph).missing : [];
    if (missingGlyphs.length > 0) {
      return `Le glyphe ${missingGlyphs.join(', ')} n'est pas encore déchiffré : il ne rapporte rien. Voulez-vous continuer ?`;
    }

    // Symbole Amibe d'une section sans organite : ne rapporte rien
    const emptySections = (bonus.amoeba ?? []).filter(({ color }) => {
      const state = amoebaState(game);
      return !state || sectionOrganelles(state, color).length === 0;
    });
    if (emptySections.length > 0) {
      return `La section ${emptySections.map(s => amoebaSectionName(s.color)).join(', ')} de l'Amibe n'a aucun organite : le symbole ne rapporte rien. Voulez-vous continuer ?`;
    }

    if (bonus.revenue && CardSystem.getHandCards(player).length === 0) {
      return "Vous n'avez aucune carte en main pour effectuer la réservation (bonus). Le bonus sera perdu. Voulez-vous continuer ?";
    }
    // Gain seulement : une donnée ou un média à payer (récompense négative) n'est pas un gain perdu. Perdu en partie
    // aussi : 3 Données avec 5 en réserve, la limite (6) n'en garde qu'une
    const lostData = Math.min(bonus.data ?? 0, player.data + (bonus.data ?? 0) - GAME_CONSTANTS.MAX_DATA);
    if ((bonus.data ?? 0) > 0 && lostData > 0) {
      return lostData === bonus.data
        ? "Vous avez atteint la limite de données. Le gain de données sera perdu. Voulez-vous continuer ?"
        : `Vous dépasseriez la limite de données (${GAME_CONSTANTS.MAX_DATA}) : ${lostData} donnée${lostData > 1 ? 's' : ''} sur ${bonus.data} ${lostData > 1 ? 'seront perdues' : 'sera perdue'}. Voulez-vous continuer ?`;
    }
    const lostMedia = Math.min(bonus.media ?? 0, player.mediaCoverage + (bonus.media ?? 0) - GAME_CONSTANTS.MAX_MEDIA_COVERAGE);
    if ((bonus.media ?? 0) > 0 && lostMedia > 0) {
      return lostMedia === bonus.media
        ? "Vous avez atteint la limite de couverture médiatique. Le gain de médias (bonus) sera perdu. Voulez-vous continuer ?"
        : `Vous dépasseriez la limite de couverture médiatique (${GAME_CONSTANTS.MAX_MEDIA_COVERAGE}) : ${lostMedia} média${lostMedia > 1 ? 's' : ''} sur ${bonus.media} ${lostMedia > 1 ? 'seront perdus' : 'sera perdu'}. Voulez-vous continuer ?`;
    }
    if (bonus.technologies?.some(t => {
      const categories = Array.isArray(t.scope) ? t.scope : (t.scope === TechnologyCategory.ANY ? undefined : [t.scope]);
      return !TechnologySystem.canAcquireTech(game, playerId, categories);
    })) {
      return "Vous avez déjà toutes les technologies disponibles. Le gain de technologie (bonus) sera perdu. Voulez-vous continuer ?";
    }
    if (bonus.probe) {
      const launch = ProbeSystem.canLaunchProbe(game, playerId, false, bonus.ignoreProbeLimit);
      if (!launch.canLaunch && launch.reason?.includes('Limite')) {
        return "Vous avez atteint la limite de sondes dans le système solaire. L'action de lancer une sonde sera perdue. Voulez-vous continuer ?";
      }
    }
    // Déplacement et signal « secteur d'une de vos sondes » : une capsule de spécimen compte comme une sonde
    const lostMove = !!bonus.movements && !bonus.probe && !ProbeSystem.hasMovablePiece(player);
    const lostSignal = !bonus.probe && !!bonus.signals?.some(s => s.scope === SectorType.PROBE) && !ScanSystem.canPlaceProbeSignal(game, playerId, bonus.anyProbe);
    if (lostMove || lostSignal) {
      const lost = lostMove && lostSignal ? 'le déplacement et le signal seront perdus' : lostMove ? 'le déplacement sera perdu' : 'le signal sera perdu';
      return `Vous n'avez aucune sonde ni capsule dans le système solaire : ${lost}. Voulez-vous continuer ?`;
    }
    if (bonus.orbit && !ProbeSystem.probeOnPlanetInfo(game, playerId).hasProbe) {
      return "Vous n'avez aucune sonde sur une planète pour la mise en orbite. L'action sera perdue. Voulez-vous continuer ?";
    }
    if (bonus.landing && !ProbeSystem.probeOnPlanetInfo(game, playerId).hasProbe) {
      return "Vous n'avez aucune sonde sur une planète pour effectuer l'atterrissage. L'action sera perdue. Voulez-vous continuer ?";
    }
    if (bonus.atmosphericEntry && !player.probes.some(p => p.state === ProbeState.IN_ORBIT)) {
      return "Vous n'avez aucun orbiteur à retirer. L'effet de la carte sera perdu. Voulez-vous continuer ?";
    }
    if (bonus.sampleReturn && !player.probes.some(p => p.state === ProbeState.LANDED)) {
      return "Vous n'avez aucun atterrisseur à retirer. L'effet de la carte sera perdu. Voulez-vous continuer ?";
    }
    return null;
  }


  /**
   * Applique un gain (carte, planète, secteur, technologie…) et rend la partie, les choix ouverts et les messages.
   * **Exception à la règle d'immutabilité** : `currentGame` est modifiée sur place (une copie par gain doublerait le
   * temps des robots). L'appelant passe donc une partie qui lui appartient (`cloneGame`, ou rendue par une opération qui
   * vient de la copier), jamais celle qu'il a reçue, et continue avec `updatedGame`.
   */
  static processBonuses(bonuses: Bonus, currentGame: Game, playerId: string, sourceId: string, sequenceId: string, speciesId?: string): { updatedGame: Game, newPendingInteractions: InteractionState[], passiveGains: string[], logs: string[], historyEntries: HistoryEntry[] } {
    const run: BonusRun = {
      game: currentGame, bonuses, playerId, sourceId, sequenceId, speciesId,
      interactions: [], logs: [], historyEntries: [], passiveGains: [], laterGains: [], autoSignals: [], launchedProbeIds: [], explorationNotes: [],
    };
    // L'ordre compte : symboles convertis en ressources, gains immédiats, puis choix à faire (dans l'ordre de leur file)
    BONUS_STEPS.forEach(step => step(run));

    // Gains déjà appliqués : le menu des récompenses (plusieurs choix) les montre comme faits
    const autoGains = run.interactions.length > 1 ? ResourceSystem.automaticGains(run.bonuses, run.autoSignals) : undefined;

    // Chaque interaction désigne le joueur qui reçoit le bonus : il peut ne pas être le joueur actif
    // (gagnant d'un secteur couvert par un autre joueur, trace de vie posée pendant le tour d'un robot)
    return {
      updatedGame: run.game,
      newPendingInteractions: run.interactions.map(i => ({ ...i, playerId, ...(autoGains ? { autoGains } : {}) })),
      logs: run.logs, passiveGains: run.passiveGains, historyEntries: run.historyEntries,
    };
  };

  /**
   * Part d'un bonus appliquée sans choix du joueur (PV, ressources, pioche, sonde lancée, rotation, signaux à secteur
   * imposé) ; undefined s'il n'y en a pas
   */
  static automaticGains(bonuses: Bonus, autoSignals: { amount: number; scope: SectorType }[]): Bonus | undefined {
    const gains: Bonus = {};
    for (const key of ['pv', 'credits', 'energy', 'media', 'data', 'token', 'signalToken', 'card', 'probe', 'rotation'] as const) {
      if (bonuses[key]) gains[key] = bonuses[key];
    }
    if (autoSignals.length > 0) gains.signals = autoSignals;
    return Object.keys(gains).length > 0 ? gains : undefined;
  };

}

/** Application d'un gain (ResourceSystem.processBonuses) : ce que ses étapes lisent et complètent, l'une après l'autre */
interface BonusRun {
  /** Partie, modifiée ou remplacée par les étapes */
  game: Game;
  /** Gain à appliquer : les étapes de conversion remplacent ses symboles par les ressources gagnées */
  bonuses: Bonus;
  playerId: string;
  sourceId: string;
  sequenceId: string;
  speciesId?: string;
  /** Choix ouverts, dans l'ordre de leur file */
  interactions: InteractionState[];
  logs: string[];
  historyEntries: HistoryEntry[];
  /** Gains pour le résumé de la carte jouée */
  passiveGains: string[];
  /** Gains résolus ensuite (signal d'un secteur imposé, carte à choisir), annoncés sur la ligne « gagne … » */
  laterGains: string[];
  /** Signaux posés d'office (secteur imposé : Terre, planète, étoile, prochaine anomalie) */
  autoSignals: { amount: number; scope: SectorType }[];
  launchedProbeIds: string[];
  /** Cartes Exploration révélées (Arkhos) */
  explorationNotes: string[];
  /** Ligne « gagne … » des ressources appliquées, à compléter par les traces de vie */
  gainsLine?: string;
}

const playerOf = (run: BonusRun) => run.game.players.find(p => p.id === run.playerId);
const plural = (n: number) => (n > 1 ? 's' : '');

/** Convertit les symboles du gain en ressources, applique les ressources simples et les annonce */
function applyResources(run: BonusRun): void {
  const glyphNotes = convertGlyphs(run);
  const amoebaNotes = convertAmoeba(run);
  convertExplorations(run);

  const { bonuses } = run;
  const player = playerOf(run);
  if (player) {
    if (bonuses.pv) player.score += bonuses.pv;
    if (bonuses.credits) player.credits += bonuses.credits;
    if (bonuses.energy) player.energy += bonuses.energy;
    if (bonuses.media) player.mediaCoverage = Math.min(player.mediaCoverage + bonuses.media, GAME_CONSTANTS.MAX_MEDIA_COVERAGE);
    if (bonuses.data) player.data = Math.min(player.data + bonuses.data, GAME_CONSTANTS.MAX_DATA);
    if (bonuses.token && bonuses.token > 0) player.tokens = (player.tokens || 0) + bonuses.token;
    if (bonuses.signalToken) player.signalTokens += bonuses.signalToken;
  }

  run.passiveGains.push(...ResourceSystem.formatPassiveGains(bonuses));
  run.logs.push(...run.explorationNotes);
  if (run.passiveGains.length > 0) {
    run.gainsLine = `gagne ${run.passiveGains.join(', ')}`;
    run.logs.push(run.gainsLine);
  }
  run.logs.push(...glyphNotes, ...amoebaNotes);
}

/** Symboles Glyphe (Glyphides) : la ressource de leur emplacement déchiffré, rien pour un symbole non déchiffré */
function convertGlyphs(run: BonusRun): string[] {
  const { glyph, ...rest } = run.bonuses;
  if (!glyph) return [];
  const { rewards, missing } = glyphRewards(run.game, glyph);
  run.bonuses = ResourceSystem.mergeBonuses(rest, ...rewards);
  return missing.map(symbol => `${symbol} non déchiffré : aucun gain`);
}

/**
 * Symboles Amibe d'une carte : le bonus d'un organite de la section de leur couleur, au choix s'il y en a plusieurs
 * (CHOOSING_ORGANELLE) ; l'organite gagné mute ensuite
 */
function convertAmoeba(run: BonusRun): string[] {
  const { amoeba, ...rest } = run.bonuses;
  if (!amoeba) return [];
  const notes: string[] = [];
  const gained: Bonus[] = [];
  amoeba.forEach(({ color, amount }) => {
    for (let i = 0; i < amount; i++) {
      const state = amoebaState(run.game);
      const present = state ? sectionOrganelles(state, color) : [];
      if (present.length === 0) {
        notes.push(`aucun organite dans la section ${amoebaSectionName(color)} de l'Amibe : aucun gain`);
      } else if (present.length === 1) {
        const taken = SpeciesSystem.takeSectionOrganelles(run.game, color, [present[0].organelle.id]);
        gained.push(...taken.bonuses);
        notes.push(taken.log);
      } else {
        run.interactions.push({ type: 'CHOOSING_ORGANELLE', color, organelleIds: present.map(o => o.organelle.id), playerId: run.playerId, sequenceId: run.sequenceId });
      }
    }
  });
  run.bonuses = ResourceSystem.mergeBonuses(rest, ...gained);
  return notes;
}

/** Arkhos : chaque exploration révèle la carte Exploration du dessus et ajoute sa récompense mineure ou majeure */
function convertExplorations(run: BonusRun): void {
  const { explorationMinor = 0, explorationMajor = 0, ...rest } = run.bonuses;
  if (!explorationMinor && !explorationMajor) return;
  const gained: Bonus[] = [];
  for (const [kind, count] of [['minor', explorationMinor], ['major', explorationMajor]] as const) {
    for (let i = 0; i < count; i++) {
      const explored = SpeciesSystem.explore(run.game, kind);
      gained.push(explored.bonus);
      run.explorationNotes.push(explored.log);
    }
  }
  run.bonuses = ResourceSystem.mergeBonuses(rest, ...gained);
}

function rotate(run: BonusRun): void {
  for (let i = 0; i < (run.bonuses.rotation ?? 0); i++) {
    const result = performRotation(run.game);
    run.game = result.updatedGame;
    run.logs.push(...result.logs);
    run.historyEntries.push(...result.pushes.map(push => ({ ...push, sequenceId: run.sequenceId })));
    run.interactions.push(...result.interactions);
  }
}

function draw(run: BonusRun): void {
  const { bonuses, playerId } = run;
  if (!bonuses.card) return;
  const countBefore = playerOf(run)?.cards.length ?? 0;
  run.game = CardSystem.drawCards(run.game, playerId, bonuses.card);
  const drawn = playerOf(run)?.cards.slice(countBefore) ?? [];
  run.passiveGains.push(ResourceSystem.formatResource(bonuses.card, 'DRAW'));
  run.logs.push(drawn.length > 0
    ? `pioche ${privateText(playerId, `"${drawn.map(c => c.name).join('", "')}"`, `${drawn.length} carte${plural(drawn.length)}`)}`
    : 'pioche aucune carte');
}

function launchProbes(run: BonusRun): void {
  for (let i = 0; i < (run.bonuses.probe ?? 0); i++) {
    const result = ProbeSystem.launchProbe(run.game, run.playerId, true, run.bonuses.ignoreProbeLimit || false);
    if (!result.probeId) {
      run.logs.push(`ne peut pas lancer de sonde (limite atteinte)`);
      continue;
    }
    run.game = result.updatedGame;
    run.launchedProbeIds.push(result.probeId);
    // Message du lancement (avec le signal de Sentinel Probe Network), puis ses autres conséquences (mission déclenchée)
    run.logs.push(result.historyEntries[0].message);
    run.historyEntries.push(...result.historyEntries.slice(1).map(entry => ({ ...entry, sequenceId: run.sequenceId })));
    run.interactions.push(...result.newPendingInteractions);
  }
}

function takeSpeciesCard(run: BonusRun): void {
  const { bonuses, speciesId, sequenceId } = run;
  if (!bonuses.speciesCard || !speciesId) return;
  // Pioche et rangée de l'espèce vides (Amibe sans cartes, pioche épuisée) : pas de carte à prendre
  const species = run.game.species.find(s => s.id === speciesId);
  if (species && species.cards.length === 0 && species.cardRow.length === 0) {
    run.logs.push(`ne prend pas de carte Alien (plus de carte ${species.name})`);
    return;
  }
  run.interactions.push({ type: 'ACQUIRING_ALIEN_CARD', count: bonuses.speciesCard, speciesId, sequenceId });
  run.logs.push(`1 carte Alien`);
}

function moveProbes(run: BonusRun): void {
  const { movements } = run.bonuses;
  const player = playerOf(run);
  if (!movements) return;
  // Aucune sonde (ni capsule) à déplacer : les déplacements gratuits sont perdus, sans choix à faire
  if (player && !ProbeSystem.hasMovablePiece(player)) {
    run.logs.push(`ne peut pas utiliser ${movements > 1 ? `ses ${movements} déplacements gratuits` : 'son déplacement gratuit'} (aucune sonde dans le système solaire)`);
    return;
  }
  // Sonde sélectionnée d'office : celle qui vient d'être lancée, sinon la seule du joueur
  const probes = player?.probes.filter(p => p.state === ProbeState.IN_SOLAR_SYSTEM) ?? [];
  const autoSelectProbeId = run.launchedProbeIds[run.launchedProbeIds.length - 1] ?? (probes.length === 1 ? probes[0].id : undefined);
  run.interactions.push({ type: 'MOVING_PROBE', count: movements, autoSelectProbeId, sequenceId: run.sequenceId });
  run.logs.push(`obtient ${movements} déplacement${plural(movements)} gratuit${plural(movements)}`);
}

/** Objets dont le secteur reçoit le signal sans choix */
const SIGNAL_OBJECTS: Partial<Record<SectorType, string>> = {
  [SectorType.EARTH]: 'earth', [SectorType.MERCURY]: 'mercury', [SectorType.VENUS]: 'venus',
  [SectorType.MARS]: 'mars', [SectorType.JUPITER]: 'jupiter', [SectorType.SATURN]: 'saturn',
};

/** Signaux dont le joueur choisit le secteur (couleur, Oumuamua, anomalie, n'importe lequel) */
const CHOSEN_SIGNALS = [SectorType.RED, SectorType.BLUE, SectorType.YELLOW, SectorType.BLACK, SectorType.OUMUAMUA, SectorType.ANOMALY, SectorType.ANY];

/** Secteur imposé par la portée du signal (planète, étoile, prochaine anomalie), s'il y en a un */
function imposedSectorId(game: Game, scope: SectorType): string | undefined {
  if (scope === SectorType.NEXT_ANOMALY) {
    const next = nextAnomaly(game);
    return next && game.board.sectors[anomalySector(game, next) - 1]?.id;
  }
  const objectId = SIGNAL_OBJECTS[scope];
  if (!objectId) return ScanSystem.starSector(game, scope)?.id;
  const solar = game.board.solarSystem;
  const pos = getObjectPosition(objectId, solar.rotationAngleLevel1, solar.rotationAngleLevel2, solar.rotationAngleLevel3, solar.extraCelestialObjects);
  return pos ? game.board.sectors[pos.absoluteSector - 1]?.id : undefined;
}

function markSignals(run: BonusRun): void {
  for (const { amount, scope } of run.bonuses.signals ?? []) {
    for (let i = 0; i < amount; i++) {
      const sectorId = imposedSectorId(run.game, scope);
      if (sectorId) markImposedSignal(run, scope, sectorId);
      else openSignalChoice(run, scope);
    }
  }
}

function markImposedSignal(run: BonusRun, scope: SectorType, sectorId: string): void {
  run.autoSignals.push({ amount: 1, scope });
  const sector = run.game.board.sectors.find(s => s.id === sectorId)!;
  run.laterGains.push(`1 Signal ${sector.color} (${scope})`);
  const result = ScanSystem.performSignalAndCover(run.game, run.playerId, sectorId, [], run.bonuses.noData, run.sequenceId);
  run.game = result.updatedGame;
  run.historyEntries.push(...result.historyEntries);
  run.interactions.push(...result.newPendingInteractions);
}

function openSignalChoice(run: BonusRun, scope: SectorType): void {
  const { bonuses, sequenceId } = run;
  if (scope === SectorType.ROW) {
    run.interactions.push({ type: 'SELECTING_SCAN_CARD', sequenceId });
  } else if (scope === SectorType.DECK) {
    run.interactions.push({ type: 'DRAW_AND_SCAN', count: 1, sequenceId });
  } else if (scope === SectorType.PROBE && !ScanSystem.canPlaceProbeSignal(run.game, run.playerId, bonuses.anyProbe)) {
    // Aucune sonde ni capsule dans le système solaire : le signal est perdu
    run.logs.push('perd 1 signal (aucune sonde ni capsule dans le système solaire)');
  } else if (scope === SectorType.PROBE) {
    run.interactions.push({ type: 'SELECTING_SCAN_SECTOR', color: SectorType.PROBE, noData: bonuses.noData, onlyProbes: true, keepCardIfOnly: bonuses.keepCardIfOnly, cardId: bonuses.keepCardIfOnly ? run.sourceId : undefined, sequenceId, markAdjacents: bonuses.gainSignalAdjacents, anyProbe: bonuses.anyProbe });
  } else if (CHOSEN_SIGNALS.includes(scope)) {
    run.interactions.push({ type: 'SELECTING_SCAN_SECTOR', color: scope, noData: bonuses.noData, sequenceId, markAdjacents: bonuses.gainSignalAdjacents });
  }
}

function scan(run: BonusRun): void {
  for (let i = 0; i < (run.bonuses.scan ?? 0); i++) {
    const result = ScanSystem.performScanAction(run.game, true, run.sequenceId);
    run.game = result.updatedGame;
    run.historyEntries.push(...result.historyEntries);
    run.interactions.push(...result.newPendingInteractions);
  }
}

/** Cartes à prendre dans la rangée ou la pioche, puis cartes de la main à réserver */
function chooseCards(run: BonusRun): void {
  const { bonuses, sequenceId } = run;
  if (bonuses.anycard) {
    run.interactions.push({ type: 'ACQUIRING_CARD', count: bonuses.anycard, isFree: true, sequenceId });
    run.laterGains.push(ResourceSystem.formatResource(bonuses.anycard, 'CARD'));
  }
  const player = playerOf(run);
  if (bonuses.revenue && player) {
    const count = Math.min(bonuses.revenue, CardSystem.getHandCards(player).length);
    if (count > 0) run.interactions.push({ type: 'RESERVING_CARD', count, selectedCards: [], sequenceId });
    else run.logs.push(`n'a ${NO_RESERVATION_NOTE}`);
  }
}

/** Catégories entre lesquelles choisir une technologie, selon la portée du bonus */
function technologyCategories(scope: TechnologyCategory): TechnologyCategory[] {
  if (scope === TechnologyCategory.ANY) return [TechnologyCategory.EXPLORATION, TechnologyCategory.OBSERVATION, TechnologyCategory.COMPUTING];
  if (scope === TechnologyCategory.EXPLORATION_OR_OBSERVATION) return [TechnologyCategory.EXPLORATION, TechnologyCategory.OBSERVATION];
  return [scope];
}

function chooseTechnologies(run: BonusRun): void {
  const { technologies, sharedOnly, noTileBonus } = run.bonuses;
  for (const { amount, scope } of technologies ?? []) {
    for (let i = 0; i < amount; i++) {
      run.interactions.push({ type: 'ACQUIRING_TECH', isBonus: true, categories: technologyCategories(scope), sharedOnly, noTileBonus, sequenceId: run.sequenceId });
    }
  }
}

/** Orbite, atterrissage, spécimen à étudier */
function placeProbes(run: BonusRun): void {
  const { bonuses, sourceId: source, sequenceId } = run;
  if (bonuses.orbit) run.interactions.push({ type: 'ORBITING_PROBE', count: bonuses.orbit, source, sequenceId });
  if (bonuses.landing) run.interactions.push({ type: 'LANDING_PROBE', count: bonuses.landing, source, ignoreSatelliteLimit: bonuses.ignoreSatelliteLimit, sequenceId });
  if (bonuses.orbitOrLandAndSpecimen) {
    run.interactions.push({
      type: 'CHOOSING_BONUS_ACTION',
      bonusesSummary: "Choisissez entre une mise en orbite ou un atterrissage (avec prélèvement de spécimen)",
      choices: [
        { id: 'orbit', label: 'Mise en orbite', state: { type: 'ORBITING_PROBE', count: 1, source, sequenceId }, done: false },
        { id: 'land', label: 'Atterrissage', state: { type: 'LANDING_PROBE', count: 1, source, sequenceId }, done: false },
      ],
      sequenceId,
    });
  }
  if (bonuses.consultSpecimen) run.interactions.push({ type: 'CONSULTING_SPECIMEN', sequenceId });
}

/**
 * Gains à choisir d'une exploration (Arkhos) : inconnus avant de révéler la carte, donc annoncés aussi dans le message
 * de la carte jouée (comme les traces de vie, voir chooseLifeTraces)
 */
function announceExplorationChoices({ bonuses, explorationNotes, passiveGains }: BonusRun): void {
  if (explorationNotes.length === 0) return;
  if (bonuses.anycard) passiveGains.push(ResourceSystem.formatResource(bonuses.anycard, 'CARD'));
  bonuses.signals?.forEach(s => passiveGains.push(`${s.amount} Signal ${s.scope}`)); // « Signal Jaune » : dessiné par l'historique
  bonuses.technologies?.forEach(t => passiveGains.push(`${t.amount} Technologie${plural(t.amount)} ${t.scope}`));
}

function chooseLifeTraces(run: BonusRun): void {
  const texts = (run.bonuses.lifetraces ?? []).map(({ amount, scope }) => {
    for (let i = 0; i < amount; i++) run.interactions.push({ type: 'PLACING_LIFE_TRACE', color: scope, sequenceId: run.sequenceId });
    return `${amount} trace${plural(amount)} de vie${scope ? ` (${scope})` : ''}`;
  });
  if (texts.length === 0) return;
  // Sur la même ligne que les autres gains (« gagne 2 PV, 1 trace de vie »)
  const index = run.gainsLine ? run.logs.indexOf(run.gainsLine) : -1;
  if (index !== -1) run.logs[index] += `, ${texts.join(', ')}`;
  else run.logs.push(`gagne ${texts.join(', ')}`);
  if (run.explorationNotes.length > 0) run.passiveGains.push(...texts);
}

/** Effets propres à une carte */
function openCardEffects(run: BonusRun): void {
  const { bonuses, sequenceId } = run;
  if (bonuses.scorePerMedia) run.interactions.push({ type: 'TRIGGER_CARD_EFFECT', effectType: 'SCORE_PER_MEDIA', value: bonuses.scorePerMedia, sequenceId });
  if (bonuses.revealAndTriggerFreeAction) run.interactions.push({ type: 'ACQUIRING_CARD', count: 1, isFree: true, triggerFreeAction: true, sequenceId });
  if (bonuses.atmosphericEntry) run.interactions.push({ type: 'REMOVING_ORBITER', sequenceId });
  if (bonuses.sampleReturn) run.interactions.push({ type: 'REMOVING_LANDER', sequenceId });
  if (bonuses.gainSignalFromHand) run.interactions.push({ type: 'DISCARDING_FOR_SIGNAL', count: bonuses.gainSignalFromHand, selectedCards: [], sequenceId });
}

/** Gains résolus ensuite : sur la ligne des gains, avant les messages de leur résolution */
function announceLaterGains({ logs, laterGains }: BonusRun): void {
  if (laterGains.length === 0) return;
  const index = logs.findIndex(log => log.startsWith('gagne '));
  if (index !== -1) logs[index] += `, ${laterGains.join(', ')}`;
  else logs.unshift(`gagne ${laterGains.join(', ')}`);
}

/** Étapes de processBonuses, dans l'ordre où elles s'appliquent */
const BONUS_STEPS: ((run: BonusRun) => void)[] = [
  applyResources, rotate, draw, launchProbes, takeSpeciesCard, moveProbes, markSignals, scan, chooseCards, chooseTechnologies,
  placeProbes, announceExplorationChoices, chooseLifeTraces, openCardEffects,
  announceLaterGains,
];
