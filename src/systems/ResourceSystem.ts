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
    let updatedGame = currentGame;
    const newPendingInteractions: InteractionState[] = [];
    const logs: string[] = [];
    const historyEntries: HistoryEntry[] = [];
    const passiveGains: string[] = [];
    const launchedProbeIds: string[] = [];
    /** Signaux posés d'office (secteur imposé : Terre, planète, étoile, prochaine anomalie) */
    const autoSignals: { amount: number; scope: SectorType }[] = [];


    // Symboles Glyphe (Glyphides) : la ressource de leur emplacement déchiffré, rien pour un symbole non déchiffré
    const glyphNotes: string[] = [];
    if (bonuses.glyph) {
      const { rewards, missing } = glyphRewards(updatedGame, bonuses.glyph);
      const { glyph: _glyph, ...rest } = bonuses;
      bonuses = ResourceSystem.mergeBonuses(rest, ...rewards);
      missing.forEach(symbol => glyphNotes.push(`${symbol} non déchiffré : aucun gain`));
    }

    // Symboles Amibe d'une carte : le bonus d'un organite de la section de leur couleur, au choix s'il y en a plusieurs
    // (CHOOSING_ORGANELLE) ; l'organite gagné mute ensuite
    const amoebaNotes: string[] = [];
    if (bonuses.amoeba) {
      const { amoeba, ...rest } = bonuses;
      const gained: Bonus[] = [];
      amoeba.forEach(({ color, amount }) => {
        for (let i = 0; i < amount; i++) {
          const state = amoebaState(updatedGame);
          const present = state ? sectionOrganelles(state, color) : [];
          if (present.length === 0) {
            amoebaNotes.push(`aucun organite dans la section ${amoebaSectionName(color)} de l'Amibe : aucun gain`);
          } else if (present.length === 1) {
            const taken = SpeciesSystem.takeSectionOrganelles(updatedGame, color, [present[0].organelle.id]);
            gained.push(...taken.bonuses);
            amoebaNotes.push(taken.log);
          } else {
            newPendingInteractions.push({ type: 'CHOOSING_ORGANELLE', color, organelleIds: present.map(o => o.organelle.id), playerId, sequenceId });
          }
        }
      });
      bonuses = ResourceSystem.mergeBonuses(rest, ...gained);
    }

    // Arkhos : chaque exploration révèle la carte Exploration du dessus et ajoute sa récompense mineure ou majeure
    const explorationNotes: string[] = [];
    if (bonuses.explorationMinor || bonuses.explorationMajor) {
      const { explorationMinor = 0, explorationMajor = 0, ...rest } = bonuses;
      const gained: Bonus[] = [];
      for (const [kind, count] of [['minor', explorationMinor], ['major', explorationMajor]] as const) {
        for (let i = 0; i < count; i++) {
          const explored = SpeciesSystem.explore(updatedGame, kind);
          gained.push(explored.bonus);
          explorationNotes.push(explored.log);
        }
      }
      bonuses = ResourceSystem.mergeBonuses(rest, ...gained);
    }

    // Appliquer les ressources simples au joueur
    const player = updatedGame.players.find(p => p.id === playerId);
    if (player) {
      if (bonuses.pv) player.score += bonuses.pv;
      if (bonuses.credits) player.credits += bonuses.credits;
      if (bonuses.energy) player.energy += bonuses.energy;
      if (bonuses.media) player.mediaCoverage = Math.min(player.mediaCoverage + bonuses.media, GAME_CONSTANTS.MAX_MEDIA_COVERAGE);
      if (bonuses.data) player.data = Math.min(player.data + bonuses.data, GAME_CONSTANTS.MAX_DATA);
      if (bonuses.token && bonuses.token > 0) player.tokens = (player.tokens || 0) + bonuses.token;
      if (bonuses.signalToken) player.signalTokens += bonuses.signalToken;
    }

    // Gains passifs pour le résumé (déjà effectué dans CardSystem)
    passiveGains.push(...ResourceSystem.formatPassiveGains(bonuses));
    const gainsText = passiveGains.length > 0 ? `${passiveGains.join(', ')}` : '';
    if (gainsText) logs.push(`gagne ${gainsText}`);
    logs.unshift(...explorationNotes);
    logs.push(...glyphNotes, ...amoebaNotes);
    // Gains résolus ensuite (signal d'un secteur imposé, carte à choisir) : annoncés sur la ligne des gains,
    // avant les messages de leur résolution
    const laterGains: string[] = [];

    // Effets immédiats
    if (bonuses.rotation) {
      for (let i = 0; i < bonuses.rotation; i++) {
        const rotationResult = performRotation(updatedGame);
        updatedGame = rotationResult.updatedGame;
        logs.push(...rotationResult.logs);
        historyEntries.push(...rotationResult.pushes.map(push => ({ ...push, sequenceId })));
        newPendingInteractions.push(...rotationResult.interactions);
      }
    }
    if (bonuses.card) {
      const playerBefore = updatedGame.players.find(p => p.id === playerId);
      const countBefore = playerBefore ? playerBefore.cards.length : 0;

      updatedGame = CardSystem.drawCards(updatedGame, playerId, bonuses.card);

      const updatedPlayer = updatedGame.players.find(p => p.id === playerId);
      let cardDetails = "";
      if (updatedPlayer) {
        const actualDrawn = updatedPlayer.cards.length - countBefore;
        if (actualDrawn > 0) {
          const drawnCards = updatedPlayer.cards.slice(-actualDrawn);
          cardDetails = ` ${privateText(playerId, `"${drawnCards.map(c => c.name).join('", "')}"`, `${actualDrawn} carte${actualDrawn > 1 ? 's' : ''}`)}`;
        }
      }

      passiveGains.push(ResourceSystem.formatResource(bonuses.card, 'DRAW'));
      logs.push(`pioche${cardDetails || " aucune carte"}`);
    }
    if (bonuses.probe) {
      const ignoreLimit = bonuses.ignoreProbeLimit || false;
      for (let i = 0; i < bonuses.probe; i++) {
        const result = ProbeSystem.launchProbe(updatedGame, playerId, true, ignoreLimit); // free launch
        if (result.probeId) {
          updatedGame = result.updatedGame;
          launchedProbeIds.push(result.probeId);
          // Message du lancement (avec le signal de Sentinel Probe Network), puis ses autres conséquences (mission déclenchée)
          logs.push(result.historyEntries[0].message);
          historyEntries.push(...result.historyEntries.slice(1).map(entry => ({ ...entry, sequenceId })));
          newPendingInteractions.push(...result.newPendingInteractions);
        } else {
          logs.push(`ne peut pas lancer de sonde (limite atteinte)`);
        }
      }
    }
    if (bonuses.speciesCard) {
      if (speciesId) {
        // Pioche et rangée de l'espèce vides (Amibe sans cartes, pioche épuisée) : pas de carte à prendre
        const species = updatedGame.species.find(s => s.id === speciesId);
        if (species && species.cards.length === 0 && species.cardRow.length === 0) {
          logs.push(`ne prend pas de carte Alien (plus de carte ${species.name})`);
        } else {
          newPendingInteractions.push({ type: 'ACQUIRING_ALIEN_CARD', count: bonuses.speciesCard, speciesId, sequenceId });
          logs.push(`1 carte Alien`);
        }
      }
    }

    // Effets interactifs (File d'attente)
    // Aucune sonde (ni capsule) à déplacer : les déplacements gratuits sont perdus, sans choix à faire
    const mover = updatedGame.players.find(p => p.id === playerId);
    if (bonuses.movements && mover && !ProbeSystem.hasMovablePiece(mover)) {
      logs.push(`ne peut pas utiliser ${bonuses.movements > 1 ? `ses ${bonuses.movements} déplacements gratuits` : 'son déplacement gratuit'} (aucune sonde dans le système solaire)`);
    } else if (bonuses.movements) {
      let autoSelectProbeId: string | undefined;
      if (player) {
        const probesInSystem = player.probes.filter(p => p.state === ProbeState.IN_SOLAR_SYSTEM);
        if (probesInSystem.length === 1) {
          autoSelectProbeId = probesInSystem[0].id;
        }
      }
      // If a probe was just launched, it takes precedence for auto-selection
      if (launchedProbeIds.length > 0) {
        autoSelectProbeId = launchedProbeIds[launchedProbeIds.length - 1];
      }
      newPendingInteractions.push({ type: 'MOVING_PROBE', count: bonuses.movements, autoSelectProbeId, sequenceId });
      logs.push(`obtient ${bonuses.movements} déplacement${bonuses.movements > 1 ? 's' : ''} gratuit${bonuses.movements > 1 ? 's' : ''}`);
    }

    if (bonuses.signals) {
      for (const signalBonus of bonuses.signals) {
        for (let i = 0; i < signalBonus.amount; i++) {
          let targetSectorId: string | undefined;
          let objectId: string | undefined;

          switch (signalBonus.scope) {
            case SectorType.EARTH: objectId = 'earth'; break;
            case SectorType.MERCURY: objectId = 'mercury'; break;
            case SectorType.VENUS: objectId = 'venus'; break;
            case SectorType.MARS: objectId = 'mars'; break;
            case SectorType.JUPITER: objectId = 'jupiter'; break;
            case SectorType.SATURN: objectId = 'saturn'; break;
          }

          if (signalBonus.scope === SectorType.NEXT_ANOMALY) {
            // Secteur de la prochaine anomalie qui sera déclenchée : signal posé directement, sans choix
            const next = nextAnomaly(updatedGame);
            if (next) targetSectorId = updatedGame.board.sectors[anomalySector(updatedGame, next) - 1]?.id;
          } else if (objectId) {
            const solarSystem = updatedGame.board.solarSystem;
            const pos = getObjectPosition(objectId, solarSystem.rotationAngleLevel1, solarSystem.rotationAngleLevel2, solarSystem.rotationAngleLevel3, solarSystem.extraCelestialObjects);
            if (pos) {
              const sector = updatedGame.board.sectors[pos.absoluteSector - 1];
              if (sector) targetSectorId = sector.id;
            }
          } else {
            targetSectorId = ScanSystem.starSector(updatedGame, signalBonus.scope)?.id ?? targetSectorId;
          }

          if (targetSectorId) {
            autoSignals.push({ amount: 1, scope: signalBonus.scope });
            const sector = updatedGame.board.sectors.find(s => s.id === targetSectorId)!;
            laterGains.push(`1 Signal ${sector.color} (${signalBonus.scope})`);
            const result = ScanSystem.performSignalAndCover(updatedGame, playerId, targetSectorId, [], bonuses.noData, sequenceId);
            updatedGame = result.updatedGame;
            historyEntries.push(...result.historyEntries);
            newPendingInteractions.push(...result.newPendingInteractions);
            continue;
          }

          // Scans interactifs
          if (signalBonus.scope === SectorType.ROW) {
            newPendingInteractions.push({ type: 'SELECTING_SCAN_CARD', sequenceId });
          } else if (signalBonus.scope === SectorType.DECK) {
            newPendingInteractions.push({ type: 'DRAW_AND_SCAN', count: 1, sequenceId });
          } else if (signalBonus.scope === SectorType.PROBE && !ScanSystem.canPlaceProbeSignal(updatedGame, playerId, bonuses.anyProbe)) {
            // Aucune sonde ni capsule dans le système solaire : le signal est perdu
            logs.push('perd 1 signal (aucune sonde ni capsule dans le système solaire)');
          } else if (signalBonus.scope === SectorType.PROBE) {
            newPendingInteractions.push({ type: 'SELECTING_SCAN_SECTOR', color: SectorType.PROBE, noData: bonuses.noData, onlyProbes: true, keepCardIfOnly: bonuses.keepCardIfOnly, cardId: bonuses.keepCardIfOnly ? sourceId : undefined, sequenceId, markAdjacents: bonuses.gainSignalAdjacents, anyProbe: bonuses.anyProbe });
          } else if ([SectorType.RED, SectorType.BLUE, SectorType.YELLOW, SectorType.BLACK, SectorType.OUMUAMUA, SectorType.ANOMALY, SectorType.ANY].includes(signalBonus.scope)) {
            newPendingInteractions.push({ type: 'SELECTING_SCAN_SECTOR', color: signalBonus.scope, noData: bonuses.noData, sequenceId, markAdjacents: bonuses.gainSignalAdjacents });
          }
        }
      }
    }

    if (bonuses.scan) {
      for (let i = 0; i < bonuses.scan; i++) {
        const res = ScanSystem.performScanAction(updatedGame, true, sequenceId);
        updatedGame = res.updatedGame;
        historyEntries.push(...res.historyEntries);
        newPendingInteractions.push(...res.newPendingInteractions);
      }
    }

    if (bonuses.anycard) {
      newPendingInteractions.push({ type: 'ACQUIRING_CARD', count: bonuses.anycard, isFree: true, sequenceId });
      laterGains.push(ResourceSystem.formatResource(bonuses.anycard, 'CARD'));
    }

    if (bonuses.revenue) {
      const player = updatedGame.players.find(p => p.id === playerId);
      if (player) {
        const count = Math.min(bonuses.revenue, CardSystem.getHandCards(player).length);
        if (count > 0) newPendingInteractions.push({ type: 'RESERVING_CARD', count: count, selectedCards: [], sequenceId });
        else logs.push(`n'a ${NO_RESERVATION_NOTE}`);
      }
    }

    if (bonuses.technologies) {
      for (const techBonus of bonuses.technologies) {
        for (let i = 0; i < techBonus.amount; i++) {
          let categories: TechnologyCategory[];
          if (techBonus.scope === TechnologyCategory.ANY) {
            categories = [TechnologyCategory.EXPLORATION, TechnologyCategory.OBSERVATION, TechnologyCategory.COMPUTING];
          } else if (techBonus.scope === TechnologyCategory.EXPLORATION_OR_OBSERVATION) {
            categories = [TechnologyCategory.EXPLORATION, TechnologyCategory.OBSERVATION];
          } else {
            categories = [techBonus.scope];
          }
          newPendingInteractions.push({ type: 'ACQUIRING_TECH', isBonus: true, categories, sharedOnly: bonuses.sharedOnly, noTileBonus: bonuses.noTileBonus, sequenceId });
        }
      }
    }

    if (bonuses.orbit) {
      newPendingInteractions.push({ type: 'ORBITING_PROBE', count: bonuses.orbit, source: sourceId, sequenceId });
    }

    if (bonuses.landing) {
      newPendingInteractions.push({ type: 'LANDING_PROBE', count: bonuses.landing, source: sourceId, ignoreSatelliteLimit: bonuses.ignoreSatelliteLimit, sequenceId });
    }

    if (bonuses.orbitOrLandAndSpecimen) {
      newPendingInteractions.push({
        type: 'CHOOSING_BONUS_ACTION',
        bonusesSummary: "Choisissez entre une mise en orbite ou un atterrissage (avec prélèvement de spécimen)",
        choices: [
          {
            id: 'orbit',
            label: 'Mise en orbite',
            state: { type: 'ORBITING_PROBE', count: 1, source: sourceId, sequenceId },
            done: false
          },
          {
            id: 'land',
            label: 'Atterrissage',
            state: { type: 'LANDING_PROBE', count: 1, source: sourceId, sequenceId },
            done: false
          }
        ],
        sequenceId
      });
    }

    if (bonuses.consultSpecimen) {
      newPendingInteractions.push({ type: 'CONSULTING_SPECIMEN', sequenceId });
    }

    // Gains à choisir d'une exploration (Arkhos) : inconnus avant de révéler la carte, donc annoncés aussi dans le message
    // de la carte jouée (comme les traces de vie, ci-dessous)
    if (explorationNotes.length > 0) {
      if (bonuses.anycard) passiveGains.push(ResourceSystem.formatResource(bonuses.anycard, 'CARD'));
      bonuses.signals?.forEach(s => passiveGains.push(`${s.amount} Signal ${s.scope}`)); // « Signal Jaune » : dessiné par l'historique
      bonuses.technologies?.forEach(t => passiveGains.push(`${t.amount} Technologie${t.amount > 1 ? 's' : ''} ${t.scope}`));
    }

    if (bonuses.lifetraces) {
      const tracesText = [];
      for (const lifetraceBonus of bonuses.lifetraces) {
        for (let i = 0; i < lifetraceBonus.amount; i++) {
          newPendingInteractions.push({ type: 'PLACING_LIFE_TRACE', color: lifetraceBonus.scope, sequenceId });
        }
        const colorLabel = lifetraceBonus.scope && typeof lifetraceBonus.scope === 'string' ? ` (${lifetraceBonus.scope})` : '';
        tracesText.push(`${lifetraceBonus.amount} trace${lifetraceBonus.amount > 1 ? 's' : ''} de vie${colorLabel}`);
      }
      if (tracesText.length > 0) {
        // Sur la même ligne que les autres gains (« gagne 2 PV, 1 trace de vie »)
        const gainsIndex = gainsText ? logs.indexOf(`gagne ${gainsText}`) : -1;
        if (gainsIndex !== -1) logs[gainsIndex] += `, ${tracesText.join(', ')}`;
        else logs.push(`gagne ${tracesText.join(', ')}`);
        if (explorationNotes.length > 0) passiveGains.push(...tracesText);
      }
    }
    // Effets interactifs (File d'attente)
    if (bonuses.scorePerMedia) {
      newPendingInteractions.push({ type: 'TRIGGER_CARD_EFFECT', effectType: 'SCORE_PER_MEDIA', value: bonuses.scorePerMedia, sequenceId });
    }
    if (bonuses.revealAndTriggerFreeAction) {
      newPendingInteractions.push({ type: 'ACQUIRING_CARD', count: 1, isFree: true, triggerFreeAction: true, sequenceId });
    }
    if (bonuses.atmosphericEntry) {
      newPendingInteractions.push({ type: 'REMOVING_ORBITER', sequenceId });
    }
    if (bonuses.sampleReturn) {
      newPendingInteractions.push({ type: 'REMOVING_LANDER', sequenceId });
    }
    if (bonuses.gainSignalFromHand) {
      newPendingInteractions.push({ type: 'DISCARDING_FOR_SIGNAL', count: bonuses.gainSignalFromHand, selectedCards: [], sequenceId });
    }
    
    if (laterGains.length > 0) {
      const gainsIndex = logs.findIndex(log => log.startsWith('gagne '));
      if (gainsIndex !== -1) logs[gainsIndex] += `, ${laterGains.join(', ')}`;
      else logs.unshift(`gagne ${laterGains.join(', ')}`);
    }

    // Gains déjà appliqués : le menu des récompenses (plusieurs choix) les montre comme faits
    const autoGains = newPendingInteractions.length > 1 ? ResourceSystem.automaticGains(bonuses, autoSignals) : undefined;

    // Chaque interaction désigne le joueur qui reçoit le bonus : il peut ne pas être le joueur actif
    // (gagnant d'un secteur couvert par un autre joueur, trace de vie posée pendant le tour d'un robot)
    return { updatedGame, newPendingInteractions: newPendingInteractions.map(i => ({ ...i, playerId, ...(autoGains ? { autoGains } : {}) })), logs, passiveGains, historyEntries };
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