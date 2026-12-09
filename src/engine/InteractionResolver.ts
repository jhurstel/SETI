import { effectString } from '../core/cardEffects';
import { AutomaticInteraction, Bonus, Game, HistoryEntry, InteractionState } from '../core/types';
import { cloneGame } from '../core/cloneGame';
import { ScanSystem } from '../systems/ScanSystem';
import { ResourceSystem } from '../systems/ResourceSystem';
import { CardSystem } from '../systems/CardSystem';
import { SpeciesSystem } from '../systems/SpeciesSystem';
import { ProbeSystem } from '../systems/ProbeSystem';
import { uniqueId } from '../core/ids';
import { requirePlayer } from '../core/players';
import { plainNames } from '../core/historyText';
import { resolveAfterGains } from '../systems/ExpansionCardEffects';

export interface AutomaticResolution {
  updatedGame: Game;
  historyEntries: HistoryEntry[];
  /**
   * Interactions déclenchées, dans l'ordre. Celles destinées à un autre joueur humain
   * (ex: gagnant de la majorité d'un secteur) portent son `playerId`.
   */
  newInteractions: InteractionState[];
  /** Résumé proposé si plusieurs interactions doivent être ordonnées par le joueur. */
  summary?: string;
  /** Les nouvelles interactions s'enchaînent sans menu de choix d'ordre. */
  forceStacking?: boolean;
  /** Résolution refusée (ex: conditions de mission non remplies) : l'état est inchangé. */
  error?: string;
}

/**
 * Résout une interaction automatique pour un joueur.
 * Utilisé par l'interface (joueur humain) et par l'IA (AIController) : une seule implémentation des règles.
 */
export class InteractionResolver {
  static resolve(game: Game, playerId: string, interaction: AutomaticInteraction): AutomaticResolution {
    switch (interaction.type) {
      case 'TRIGGER_CARD_EFFECT': return this.triggerCardEffect(game, playerId, interaction);
      case 'RESOLVING_SECTOR': return this.resolveSector(game, playerId, interaction);
      case 'DRAW_AND_SCAN': return this.drawAndScan(game, playerId, interaction);
      case 'CLAIMING_MISSION_REQUIREMENT': return this.claimMissionRequirement(game, playerId, interaction);
    }
  }

  /** Carte 119 (PIXL) : PV par média. */
  private static triggerCardEffect(game: Game, playerId: string, interaction: Extract<AutomaticInteraction, { type: 'TRIGGER_CARD_EFFECT' }>): AutomaticResolution {
    if (interaction.afterGains) {
      // Cartes de l'extension : effet lu une fois les autres choix de la carte faits
      const res = resolveAfterGains(game, playerId, interaction);
      return { updatedGame: res.updatedGame, historyEntries: res.historyEntries, newInteractions: res.newPendingInteractions };
    }
    const updatedGame = cloneGame(game);
    const player = updatedGame.players.find(p => p.id === playerId)!;
    const historyEntries: HistoryEntry[] = [];

    if (interaction.effectType === 'SCORE_PER_MEDIA') {
      const pointsGained = player.mediaCoverage * interaction.value;
      if (pointsGained > 0) {
        player.score += pointsGained;
        historyEntries.push({ message: `gagne ${pointsGained} PV (Bonus PIXL)`, playerId, sequenceId: interaction.sequenceId });
      }
    }
    return { updatedGame, historyEntries, newInteractions: [] };
  }

  /** Couverture d'un secteur rempli : bonus du gagnant, médias, interactions des autres joueurs. */
  private static resolveSector(game: Game, playerId: string, interaction: Extract<AutomaticInteraction, { type: 'RESOLVING_SECTOR' }>): AutomaticResolution {
    const { sectorId, sequenceId } = interaction;
    const coverage = ScanSystem.coverSector(game, playerId, sectorId);
    let updatedGame = coverage.updatedGame;
    const historyEntries: HistoryEntry[] = [];
    const newInteractions: InteractionState[] = [];
    const coverageLogs = [...coverage.logs];

    if (coverage.bonuses) {
      const bonusRes = ResourceSystem.processBonuses(coverage.bonuses, updatedGame, playerId, 'scan', sequenceId || '');
      updatedGame = bonusRes.updatedGame;
      // Gains des cartes (45, 46, 47) déjà annoncés avec leur nom : pas répétés dans les gains du secteur
      coverageLogs.push(...ResourceSystem.logsWithout(bonusRes.logs, coverage.bonuses, coverage.sourcedBonuses));
      historyEntries.push(...bonusRes.historyEntries);
      newInteractions.push(...bonusRes.newPendingInteractions.map(i => ({ ...i, sequenceId })));
    }

    // « couvre le secteur X et gagne …, les joueurs présents (A et B) gagnent chacun 1 Média »
    const [coverLog, ...winnerGains] = coverageLogs;
    const coverageMessage = coverLog
      ? [coverLog + (winnerGains.length > 0 ? ` et ${winnerGains.join(', ')}` : ''), ...(coverage.sharedLogs || [])].join(', ')
      : '';
    if (coverageMessage) {
      historyEntries.push({ message: coverageMessage, playerId: coverage.winnerId || playerId, sequenceId });
    }

    // Interactions des autres joueurs (ex: le gagnant de la majorité place une trace de vie)
    for (const { interaction: other, playerId: otherId } of coverage.newPendingInteractions || []) {
      const owner = requirePlayer(updatedGame, otherId);

      if (owner.type === 'human') {
        newInteractions.push({ ...other, playerId: otherId, sequenceId } as InteractionState);
      } else if (other.type === 'PLACING_LIFE_TRACE') {
        // Robot : placement automatique pour ne pas bloquer la partie
        const trace = SpeciesSystem.placeLifeTraceAuto(updatedGame, other.color, otherId, sequenceId);
        updatedGame = trace.updatedGame;
        historyEntries.push(...trace.historyEntries.map(e => ({ ...e, sequenceId })));
        // (une découverte est déjà écrite par la trace de vie, à sa place)
        updatedGame.isSpeciesDiscovered = false;
        newInteractions.push(...trace.newPendingInteractions);
      }
    }

    const summary = coverageMessage ? `Secteur résolu. ${plainNames(coverageMessage)}` : 'Secteur résolu.';
    return { updatedGame, historyEntries, newInteractions, summary };
  }

  /** Astronomes Amateurs : révèle la carte du dessus de la pioche et marque un signal de sa couleur. */
  private static drawAndScan(game: Game, playerId: string, interaction: Extract<AutomaticInteraction, { type: 'DRAW_AND_SCAN' }>): AutomaticResolution {
    if (game.decks.cards.length === 0) return { updatedGame: game, historyEntries: [], newInteractions: [] };

    const updatedGame = cloneGame(game);
    const { sequenceId } = interaction;
    const drawnCard = updatedGame.decks.cards.shift()!;
    updatedGame.decks.discardPile.push(drawnCard);

    return {
      updatedGame,
      historyEntries: [{ message: `révèle "${drawnCard.name}" de la pioche`, playerId, sequenceId }],
      newInteractions: [{
        type: 'SELECTING_SCAN_SECTOR',
        color: drawnCard.scanSector,
        cardId: drawnCard.id,
        message: `Marquez un signal dans un secteur ${drawnCard.scanSector} (Carte "${drawnCard.name}")`,
        sequenceId,
      }],
      forceStacking: true,
    };
  }

  /** Validation d'un objectif de mission (et de la mission si c'était le dernier). */
  private static claimMissionRequirement(game: Game, playerId: string, interaction: Extract<AutomaticInteraction, { type: 'CLAIMING_MISSION_REQUIREMENT' }>): AutomaticResolution {
    const updatedGame = cloneGame(game);
    const player = updatedGame.players.find(p => p.id === playerId)!;
    const mission = player.missions.find(m => m.id === interaction.missionId);
    if (!mission || mission.completedRequirementIds.includes(interaction.requirementId)) {
      return { updatedGame: game, historyEntries: [], newInteractions: [] };
    }

    const requirement = mission.requirements.find(r => r.id === interaction.requirementId);
    const bonuses: Bonus = {};
    // Prérequis déjà signalé comme réalisable par le moteur (GAIN_ON_…) : pas de nouvelle vérification
    const skipCheck = mission.fulfillableRequirementIds.includes(interaction.requirementId);

    if (requirement && (requirement.type.startsWith('GAIN_IF_') || requirement.type.startsWith('GAIN_ON_'))) {
      const bonus = CardSystem.evaluateMission(updatedGame, playerId, effectString(requirement), skipCheck);
      if (!bonus) return { updatedGame: game, historyEntries: [], newInteractions: [], error: 'Conditions non remplies.' };
      ResourceSystem.accumulateBonus(bonus, bonuses);
    }

    // Récompense négative en Tokens (ET.23 : défaussez 2 Tokens) : payée ici, processBonuses ne gère que les gains
    let specimenLog = '';
    if ((bonuses.token ?? 0) < 0) {
      const cost = Math.abs(bonuses.token!);
      if ((player.tokens || 0) < cost) return { updatedGame: game, historyEntries: [], newInteractions: [], error: 'Pas assez de Tokens.' };
      player.tokens = (player.tokens || 0) - cost;
      specimenLog += ` en défaussant ${cost} Token${cost > 1 ? 's' : ''}`;
      delete bonuses.token;
    }

    // Spécimen ramené à destination : la capsule quitte le plateau
    if (requirement?.type === 'GAIN_IF_SPECIMEN' && requirement.target) {
      const capsule = ProbeSystem.findCapsuleOnPlanet(updatedGame, playerId, requirement.target);
      if (capsule) {
        ProbeSystem.removeCapsule(updatedGame, playerId, capsule.id);
        specimenLog += requirement.target === 'mars' ? ' en ramenant un spécimen sur Mars' : ' en ramenant un spécimen sur Terre';
        // Le jeton du spécimen devient le bonus d'une case libre de la piste bleue des Mascamites
        if (capsule.specimen && SpeciesSystem.placeSpecimenOnTrack(updatedGame, capsule.specimen) !== -1) {
          specimenLog += ' (le spécimen rejoint la piste bleue des Mascamites)';
        }
      }
    }

    mission.completedRequirementIds.push(interaction.requirementId);
    // Un déclencheur ne recouvre qu'un cercle, toutes cartes confondues : les autres cercles du même déclencheur
    // ne sont plus réalisables ; ceux d'un autre déclencheur (2e technologie…) le restent. Une mission conditionnelle
    // (GAIN_IF_…, sans déclencheur) n'efface aucun cercle déclenché, et reste réalisable tant que sa condition est remplie.
    const trigger = mission.fulfillableTriggers?.[interaction.requirementId];
    player.missions.forEach(m => {
      m.fulfillableRequirementIds = m.fulfillableRequirementIds.filter(id =>
        !(m === mission && id === interaction.requirementId) && (trigger === undefined || m.fulfillableTriggers?.[id] !== trigger));
      if (m.fulfillableTriggers) {
        m.fulfillableTriggers = Object.fromEntries(Object.entries(m.fulfillableTriggers).filter(([id]) => m.fulfillableRequirementIds.includes(id)));
      }
    });
    const isCompleted = mission.completedRequirementIds.length >= mission.requirements.length;
    if (isCompleted) mission.completed = true;

    const sequenceId = interaction.sequenceId || `mission-claim-${uniqueId()}`;
    const res = ResourceSystem.processBonuses(bonuses, updatedGame, playerId, 'mission-claim', sequenceId);
    const actionText = isCompleted ? 'accomplit' : 'valide un objectif de';
    return {
      updatedGame: res.updatedGame,
      historyEntries: [
        { message: `${actionText} la mission "${mission.name}"${specimenLog}${res.logs.length > 0 ? ' et ' + res.logs.join(', ') : ''}`, playerId, sequenceId },
        ...res.historyEntries,
      ],
      newInteractions: (requirement ? CardSystem.missionRewardInteractions(res.updatedGame, playerId, effectString(requirement), res.newPendingInteractions, sequenceId) : res.newPendingInteractions)
        .map(i => ({ ...i, sequenceId })),
    };
  }
}
