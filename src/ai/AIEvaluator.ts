import { Game, Player, ProbeState, DiskName, SectorNumber, LifeTraceType, CardType } from '../core/types';
import { glyphState } from '../core/glyphs';
import { AgencySystem } from '../systems/AgencySystem';
import { ScoreManager } from '../engine/ScoreManager';
import { ScanSystem } from '../systems/ScanSystem';
import { CardSystem } from '../systems/CardSystem';
import { CardValue } from './CardValue';
import { effectString } from '../core/cardEffects';
import { createRotationState, getAbsoluteSectorForProbe, getAllCells, calculateReachableCells, RotationState } from '../core/SolarSystemPosition';

/** Nombre maximal de déplacements explorés pour estimer la distance d'une sonde à une planète */
const MAX_PROBE_DISTANCE = 8;
const DISTANCE_CACHE_SIZE = 2000;
const distanceCache = new Map<string, number>();

/**
 * Poids des éléments de l'extension « Agences spatiales » (jetons Signal, jetons Glyphe, action gratuite d'agence encore
 * disponible), communs à tous les nombres de joueurs : valeurs de départ, non réglées (sans effet sans l'extension).
 */
const EXPANSION_WEIGHTS = {
  // Jeton Signal : un signal de plus pendant un scan, un peu moins qu'un signal posé
  signalToken: 0.5,
  // Jeton Glyphe non posé : PV de sa série en fin de partie, plus la ressource qu'il peut rapporter en le déchiffrant
  glyphToken: 1,
  // Action gratuite d'agence encore disponible cette manche
  agencyAction: 1,
};

/**
 * Poids de la fonction d'évaluation (en équivalent points de victoire).
 * Les ressources et le potentiel perdent leur valeur à mesure que la partie avance.
 * Réglés ensemble par parties entre robots Experts (SPSA, 140 itérations de 48 parties à 2 et 3 joueurs,
 * moyenne des 70 dernières), après la correction de la recherche de technologie des robots : contre les poids
 * précédents, sur 404 parties de validation, 229 victoires contre 173 et +6,6 PV en moyenne (± 1,5)
 * (+9,0 à 2 joueurs, +4,3 à 3 joueurs). 60 itérations de plus n'ont rien apporté (−1,4 ± 1,5).
 */
export const DEFAULT_WEIGHTS = {
  ...EXPANSION_WEIGHTS,
  credit: 1.06,
  energy: 1.1,
  media: 0.66,
  data: 0.35,
  card: 0.66,
  // Part de la valeur propre d'une carte en main (CardValue : la jouer, ou la défausser pour son action gratuite)
  // ajoutée à card : 0, toutes les cartes se valent
  cardQuality: 0,
  maxUsefulCards: 10.16,
  computerSlot: 0.21,
  signal: 0.24,
  lifeTrace: 1.44,
  technology: 2.77,
  probeInSystem: 1.15,
  probeOnPlanet: 6.7,
  probeStep: 1.13,
  capsule: 2.06,
  capsuleAtDestination: 4.97,
  capsuleStep: 0.88,
  orbiter: 5.59,
  lander: 9.37,
  openMission: 1.23,
  // Chance de recouvrir un cercle de mission ouvert (non réalisable maintenant) d'ici la fin de la partie, appliquée
  // à sa récompense ; 0 : la récompense n'est pas comptée (seulement openMission)
  missionChance: 0,
  playedCard: 0.4,
  incomePerRound: 2.53,
  // 1re trace d'une couleur sur une espèce non découverte : carte Alien reçue à la découverte,
  // d'autant plus probable que les 3 couleurs sont déjà présentes
  discoveryClaim: 5.66,
  // Carte Alien en main : plus forte qu'une carte normale (en plus de la valeur d'une carte)
  alienCard: 1.39,
  // Secteur où le joueur a la majorité : part du bonus de couverture (PV, traces de vie) comptée,
  // multipliée par le remplissage du secteur (un secteur presque plein sera bientôt couvert)
  sectorLead: 1.27,
  // Valeur en PV d'une trace de vie gagnée en couvrant un secteur (pour estimer son bonus)
  sectorLifeTraceValue: 2.24,
  // Robot Expert : part des points du décompte final déjà acquis (tuiles objectif, cartes Fin de partie,
  // cartes Exertiens) pendant chacune des 4 premières manches (ce n'est qu'une projection), puis pendant la dernière.
  // Poids par manche réglés par SPSA à 2 joueurs (novembre 2026) : +4,4 ± 2,1 PV, 107 victoires contre 89
  // (200 parties à graines neuves) face aux mêmes poids sans distinction de manche
  endGameRound1: 0.1921,
  endGameRound2: 0.0857,
  endGameRound3: 0.2625,
  endGameRound4: 0.1137,
  endGameLastRound: 1,
  // Part de la valeur des ressources et du potentiel du plateau pendant chacune des 4 premières manches
  resourceRound1: 0.8461,
  resourceRound2: 1.3504,
  resourceRound3: 1.1738,
  resourceRound4: 1.2153,
  boardRound1: 0.7412,
  boardRound2: 0.6788,
  boardRound3: 0.7795,
  boardRound4: 0.6721,
  // Pendant la dernière manche, les ressources et le potentiel ne valent plus que cette part
  lastRoundFactor: 0.59,
  // Passer pendant la dernière manche termine la partie du joueur : ses ressources et son potentiel ne valent
  // plus que cette part (0 : plus rien ne rapporte). Chaque passe coûte aussi passCost (PV) : le robot ne passe
  // que si aucune action ne lui fait gagner plus que cela.
  lastRoundPassFactor: 0.0134,
  passCost: 0.0163,
  // Gain minimal (en PV) pour qu'un robot stratégique joue une action gratuite facultative
  freeActionMinGain: 0.22,
  // Danger Exertien : part de la pénalité attendue (10 % du score) comptée quand le joueur est le plus exposé,
  // et réduction de l'exposition par point de danger d'écart avec l'adversaire le plus exposé
  dangerPenalty: 2.65,
  dangerMarginDecay: 0.9,
  // Carte Exertien jouée : condition remplie, tous ses PV ; sinon, ses PV × cette chance par étape manquante
  // (pendant la dernière manche, la chance par étape est réduite par lastRoundFactor)
  exertienStepChance: 0.12,
  // Score final estimé pour la pénalité de danger : score actuel + manches restantes × gain moyen par manche,
  // ce gain étant au moins ce plancher (les premières manches rapportent peu)
  minPointsPerRound: 17.04,
};

export type EvaluatorWeights = typeof DEFAULT_WEIGHTS;

/**
 * Poids selon la manche, avant leur réglage : même part du décompte final pendant les 4 premières manches,
 * ressources et plateau pleins, ressources sans valeur après la passe de la dernière manche, passe sans coût
 */
function roundDefaults(endGame: number) {
  return {
    endGameRound1: endGame, endGameRound2: endGame, endGameRound3: endGame, endGameRound4: endGame,
    resourceRound1: 1, resourceRound2: 1, resourceRound3: 1, resourceRound4: 1,
    boardRound1: 1, boardRound2: 1, boardRound3: 1, boardRound4: 1,
    lastRoundPassFactor: 0, passCost: 0,
  };
}

/** Poids d'une des 4 premières manches (1 à 4) */
function roundWeights(w: EvaluatorWeights, round: number): { endGame: number; resource: number; board: number } {
  switch (round) {
    case 1: return { endGame: w.endGameRound1, resource: w.resourceRound1, board: w.boardRound1 };
    case 2: return { endGame: w.endGameRound2, resource: w.resourceRound2, board: w.boardRound2 };
    case 3: return { endGame: w.endGameRound3, resource: w.resourceRound3, board: w.boardRound3 };
    default: return { endGame: w.endGameRound4, resource: w.resourceRound4, board: w.boardRound4 };
  }
}

/**
 * Poids à 3 joueurs : réglage SPSA propre (140 itérations de 48 parties à 3 joueurs en miroir, partant de
 * DEFAULT_WEIGHTS, moyenne des 70 dernières). Validation sur 204 parties à graines neuves : +3,5 ± 1,8 PV,
 * 109 victoires contre 92 face à DEFAULT_WEIGHTS.
 */
export const WEIGHTS_3P: EvaluatorWeights = {
  ...EXPANSION_WEIGHTS,
  credit: 1.6336, energy: 1.4296, media: 0.8452, data: 0.4398, card: 1.2509, cardQuality: 0, maxUsefulCards: 6.9675,
  computerSlot: 0.0844, signal: 0.62, lifeTrace: 0.9422, technology: 2.4269,
  probeInSystem: 0.3193, probeOnPlanet: 6.4049, probeStep: 1.1644,
  capsule: 2.3142, capsuleAtDestination: 8.2885, capsuleStep: 0.4309,
  orbiter: 2.3024, lander: 21.776, openMission: 1.6113, missionChance: 0, playedCard: 0.4887, incomePerRound: 0.7459,
  discoveryClaim: 5.1005, alienCard: 2.0515, sectorLead: 1.9486, sectorLifeTraceValue: 1.6324,
  ...roundDefaults(0.2535), endGameLastRound: 1, lastRoundFactor: 0.6286, freeActionMinGain: 0.1879,
  dangerPenalty: 1.5833, dangerMarginDecay: 0.6325, exertienStepChance: 0.125, minPointsPerRound: 17.5955,
};

/**
 * Poids à 4 joueurs : réglage SPSA propre (140 itérations de 48 parties à 4 joueurs, 2 contre 2 en miroir, partant de
 * DEFAULT_WEIGHTS, moyenne des 70 dernières). Validation sur 204 parties à graines neuves : +14,9 ± 1,8 PV,
 * 141 victoires contre 59 face à DEFAULT_WEIGHTS. Poids par manche réglés ensuite (140 itérations) : +2,9 ± 1,7 PV,
 * 111 victoires contre 92 (204 parties). À 3 joueurs, ce second réglage n'a rien apporté (−1,2 ± 2,0 PV) : poids
 * sans distinction de manche. Valeur des cartes réglée enfin (card, cardQuality, maxUsefulCards, openMission ; 140 itérations) :
 * +3,2 ± 1,5 PV, 116 victoires contre 84 (204 parties). À 2 et 3 joueurs, aucun gain (−0,1 ± 2,1 et −0,7 ± 1,9 PV) :
 * cardQuality reste à 0 (toutes les cartes se valent).
 */
export const WEIGHTS_4P: EvaluatorWeights = {
  ...EXPANSION_WEIGHTS,
  credit: 1.4018, energy: 1.2387, media: 0.8408, data: 1.094, card: 0.7275, cardQuality: 0.241, maxUsefulCards: 5.9695,
  computerSlot: 0.3527, signal: 0.3851, lifeTrace: 1.1882, technology: 2.7967,
  probeInSystem: 1.872, probeOnPlanet: 7.3369, probeStep: 1.375,
  capsule: 1.1608, capsuleAtDestination: 4.2599, capsuleStep: 0.2632,
  orbiter: 3.257, lander: 4.0629, openMission: 0.6213, missionChance: 0, playedCard: 3.8651, incomePerRound: 2.2685,
  discoveryClaim: 7.2208, alienCard: 1.0142, sectorLead: 0.6689, sectorLifeTraceValue: 3.0314,
  endGameRound1: 0.4392, endGameRound2: 0.3651, endGameRound3: 0.3682, endGameRound4: 0.652, endGameLastRound: 1,
  resourceRound1: 1.4364, resourceRound2: 1.4979, resourceRound3: 1.2519, resourceRound4: 0.8833,
  boardRound1: 0.9014, boardRound2: 1.0854, boardRound3: 1.1086, boardRound4: 0.7382,
  lastRoundPassFactor: 0.0107, passCost: 0.0104, lastRoundFactor: 0.5783, freeActionMinGain: 0.4347,
  dangerPenalty: 4.5872, dangerMarginDecay: 0.3736, exertienStepChance: 0.7045, minPointsPerRound: 15.4556,
};

/**
 * Poids propres à chaque nombre de joueurs, réglés séparément par SPSA (tools/spsa) ; DEFAULT_WEIGHTS pour
 * un autre nombre de joueurs. À 2 joueurs, le réglage propre de tous les poids n'a rien apporté (−1,0 ± 2,1 PV sur
 * 200 parties) : DEFAULT_WEIGHTS reste en place, avec ses poids par manche réglés.
 */
export const WEIGHTS_BY_PLAYER_COUNT: Readonly<Record<number, EvaluatorWeights>> = {
  2: DEFAULT_WEIGHTS,
  3: WEIGHTS_3P,
  4: WEIGHTS_4P,
};

/**
 * Évaluation heuristique d'une position du point de vue d'un joueur.
 * Pure et sans effet de bord : sert à comparer les états obtenus en simulant chaque choix possible.
 */
export class AIEvaluator {
  /**
   * Poids propres à certains joueurs (par identifiant), à la place des poids par défaut.
   * Sert au réglage des poids par parties entre robots ; vide en jeu.
   */
  static weightOverrides = new Map<string, EvaluatorWeights>();

  /**
   * Poids utilisés pour un joueur : les siens s'il en a reçu (réglage),
   * sinon ceux du nombre de joueurs de la partie (WEIGHTS_BY_PLAYER_COUNT), sinon DEFAULT_WEIGHTS
   */
  static weightsFor(game: Game, playerId: string): EvaluatorWeights {
    return this.weightOverrides.get(playerId) ?? WEIGHTS_BY_PLAYER_COUNT[game.players.length] ?? DEFAULT_WEIGHTS;
  }

  /**
   * Valeur de la position si le joueur passe maintenant (seuil des actions principales des robots stratégiques) :
   * pendant la dernière manche, ses ressources et son potentiel ne valent plus que lastRoundPassFactor ;
   * toute passe coûte passCost.
   */
  static passValue(game: Game, playerId: string): number {
    const w = this.weightsFor(game, playerId);
    return this.evaluate(game, playerId, true) - w.passCost;
  }

  static evaluate(game: Game, playerId: string, passing = false): number {
    const player = game.players.find(p => p.id === playerId);
    if (!player) return 0;
    const w = this.weightsFor(game, playerId);

    // Valeur du potentiel : selon la manche jusqu'à l'avant-dernière, réduite pendant la dernière
    // (et presque nulle une fois la dernière manche passée)
    const remainingRounds = Math.max(0, game.maxRounds - game.currentRound);
    const round = remainingRounds >= 1 ? roundWeights(w, game.maxRounds - remainingRounds) : null;
    const lastFactor = passing ? w.lastRoundPassFactor : w.lastRoundFactor;

    let value = player.score;
    value += (round ? round.resource : lastFactor) * this.resourceValue(player, w);
    value += (round ? round.board : lastFactor) * this.boardValue(game, player, w);
    value += (round ? round.resource : lastFactor) * this.expansionValue(game, player, w);
    value += remainingRounds * w.incomePerRound * (player.revenueCredits * w.credit + player.revenueEnergy * w.energy + player.revenueCards * w.card);

    // Le décompte final se calcule une seule fois, en fin de partie : il est anticipé (même évaluation pour tous
    // les niveaux ; sans les cartes Exertiens, comptées ci-dessous)
    if (!game.finalScores) {
      const weight = round ? round.endGame : w.endGameLastRound;
      const endGame = ScoreManager.calculateFinalScore(game, playerId);
      value += weight * (endGame.total - endGame.exertienCards);
    }
    if (!game.finalScores) {
      value += this.exertienCardsValue(game, player, remainingRounds, w);
      value -= this.expectedDangerPenalty(game, player, w);
    }
    return value;
  }

  /** PV attendus des cartes Exertiens jouées : pleins si la condition est remplie, sinon selon les étapes manquantes */
  private static exertienCardsValue(game: Game, player: Player, remainingRounds: number, w: EvaluatorWeights): number {
    return player.playedCards
      .filter(card => card.type === CardType.EXERTIEN)
      .reduce((sum, card) => {
        const progress = ScoreManager.exertienCardProgress(game, player, card);
        if (!progress || progress.threshold <= 0) return sum;
        const missing = progress.threshold - progress.value;
        if (missing <= 0) return sum + progress.points;
        // Chaque étape manquante divise la chance de remplir la condition (bien plus pendant la dernière manche)
        const stepChance = remainingRounds >= 1 ? w.exertienStepChance : w.exertienStepChance * w.lastRoundFactor;
        return sum + stepChance ** missing * progress.points;
      }, 0);
  }

  /**
   * Pénalité de danger attendue : le joueur le plus exposé (ex aequo compris) perd 10 % de son total final,
   * estimé à partir du score actuel et des manches restantes.
   * Pleine si le joueur a le plus de danger, réduite à chaque point d'écart avec l'adversaire le plus exposé.
   */
  private static expectedDangerPenalty(game: Game, player: Player, w: EvaluatorWeights): number {
    const danger = ScoreManager.calculateExertienDanger(game, player);
    if (danger <= 0) return 0;
    const maxOpponent = Math.max(0, ...game.players.filter(p => p.id !== player.id).map(p => ScoreManager.calculateExertienDanger(game, p)));
    const exposure = danger >= maxOpponent ? 1 : w.dangerMarginDecay ** (maxOpponent - danger);
    const remainingRounds = Math.max(0, game.maxRounds - game.currentRound);
    const pointsPerRound = Math.max(w.minPointsPerRound, player.score / Math.max(1, game.currentRound));
    const projectedScore = Math.max(0, player.score) + remainingRounds * pointsPerRound;
    return w.dangerPenalty * exposure * 0.1 * projectedScore;
  }

  /**
   * Extension : jetons Glyphe dont le symbole peut encore être déchiffré (ressource à venir ; leurs séries sont déjà
   * dans le décompte final anticipé) et action gratuite d'agence encore disponible cette manche. Nul sans l'extension.
   */
  private static expansionValue(game: Game, player: Player, w: EvaluatorWeights): number {
    const deciphered = new Set(glyphState(game)?.translation.map(slot => slot.glyph).filter(Boolean));
    const decipherable = new Set(player.glyphs.filter(symbol => !deciphered.has(symbol))).size;
    const agencyAction = player.agency && !player.agency.actionUsed && AgencySystem.agencyOf(game, player)?.action ? 1 : 0;
    return decipherable * w.glyphToken + agencyAction * w.agencyAction;
  }

  private static resourceValue(player: Player, w: EvaluatorWeights): number {
    // Les cartes Exertiens ne sont pas en main (FAQ Q40) : elles ne valent rien tant qu'elles ne sont pas jouées
    const hand = player.cards.filter(c => c.type !== CardType.EXERTIEN);
    return player.credits * w.credit
      + player.energy * w.energy
      + player.mediaCoverage * w.media
      + player.data * w.data
      + player.signalTokens * w.signalToken
      + CardValue.handValue(hand, w);
  }

  /**
   * Récompenses des cercles de mission encore ouverts, chacune × la chance de la gagner : 1 si le cercle peut être
   * recouvert maintenant, sinon missionChance × la part des manches restantes (manche en cours comprise).
   * Nul avec missionChance = 0 (les missions ne valent alors que openMission).
   */
  private static missionProspects(game: Game, player: Player, w: EvaluatorWeights): number {
    if (w.missionChance <= 0) return 0;
    const roundsLeft = Math.max(0, game.maxRounds - game.currentRound + 1) / game.maxRounds;
    let value = 0;
    for (const mission of player.missions) {
      if (mission.completed) continue;
      for (const requirement of mission.requirements) {
        if (!requirement.id || mission.completedRequirementIds.includes(requirement.id)) continue;
        const reward = CardValue.missionRewardValue(effectString(requirement), w);
        if (reward <= 0) continue;
        const chance = CardSystem.isRequirementClaimable(game, player.id, mission, requirement.id) ? 1 : w.missionChance * roundsLeft;
        value += chance * reward;
      }
    }
    return value;
  }

  private static boardValue(game: Game, player: Player, w: EvaluatorWeights): number {
    let value = 0;

    const filledSlots = Object.values(player.dataComputer.slots).filter(s => s.filled).length;
    value += filledSlots * w.computerSlot;

    // Signaux posés (un secteur couvert se remplit à nouveau : ses signaux comptent aussi)
    const signals = game.board.sectors
      .reduce((count, s) => count + s.signals.filter(sig => sig.marked && sig.markedBy === player.id).length, 0);
    value += signals * w.signal;
    value += this.sectorProspects(game, player.id, w);

    value += player.lifeTraces.length * w.lifeTrace;
    value += this.discoveryClaims(game, player.id) * w.discoveryClaim;
    value += player.cards.filter(c => c.id.startsWith('ET.') && c.type !== CardType.EXERTIEN).length * w.alienCard;
    value += player.technologies.length * w.technology;
    value += player.missions.filter(m => !m.completed).length * w.openMission;
    value += this.missionProspects(game, player, w);
    value += player.playedCards.length * w.playedCard;

    value += player.probes.filter(p => p.state === ProbeState.IN_ORBIT).length * w.orbiter;
    value += player.probes.filter(p => p.state === ProbeState.LANDED).length * w.lander;

    const probesInSystem = player.probes.filter(p => p.state === ProbeState.IN_SOLAR_SYSTEM && p.solarPosition);
    if (probesInSystem.length > 0) {
      const solarSystem = game.board.solarSystem;
      const rotationState = createRotationState(solarSystem.rotationAngleLevel1, solarSystem.rotationAngleLevel2, solarSystem.rotationAngleLevel3);
      const extraObjects = solarSystem.extraCelestialObjects || [];
      for (const probe of probesInSystem) {
        const distance = this.distanceToPlanet(probe.solarPosition.disk, getAbsoluteSectorForProbe(probe.solarPosition, rotationState), rotationState, extraObjects);
        // Une sonde vaut davantage à mesure qu'elle s'approche d'une planète où se mettre en orbite ou atterrir
        value += w.probeInSystem + Math.max(0, (w.probeOnPlanet - w.probeInSystem) - distance * w.probeStep);
      }
    }

    // Capsules : un spécimen vaut d'autant plus qu'il approche de sa destination (Terre, ou Mars pour le Laboratoire Martien)
    const capsules = player.probes.filter(p => p.state === ProbeState.CAPSULE && p.solarPosition);
    if (capsules.length > 0) {
      const solarSystem = game.board.solarSystem;
      const rotationState = createRotationState(solarSystem.rotationAngleLevel1, solarSystem.rotationAngleLevel2, solarSystem.rotationAngleLevel3);
      const extraObjects = solarSystem.extraCelestialObjects || [];
      const destinations = player.missions.some(m => !m.completed && m.requirements.some(r => r.type === 'GAIN_IF_SPECIMEN' && r.target === 'mars')) ? ['earth', 'mars'] : ['earth'];
      for (const capsule of capsules) {
        const absSector = getAbsoluteSectorForProbe(capsule.solarPosition, rotationState);
        const distance = Math.min(...destinations.map(d => this.distanceToPlanet(capsule.solarPosition.disk, absSector, rotationState, extraObjects, d)));
        value += w.capsule + Math.max(0, (w.capsuleAtDestination - w.capsule) - distance * w.capsuleStep);
      }
    }

    return value;
  }

  /**
   * Secteurs en cours de remplissage : le joueur présent gagnera 1 Média à la couverture, et le joueur
   * majoritaire le bonus du secteur (PV, traces de vie). Valeur proportionnelle au remplissage du secteur.
   */
  private static sectorProspects(game: Game, playerId: string, w: EvaluatorWeights): number {
    let value = 0;
    for (const sector of game.board.sectors) {
      const marked = sector.signals.filter(s => s.marked).length;
      if (marked === 0 || !sector.signals.some(s => s.markedBy === playerId)) continue;
      const fill = marked / sector.signals.length;
      value += fill * w.media;
      if (ScanSystem.calculateMajorities(sector)[0]?.playerId === playerId) {
        const bonus = ScanSystem.nextCoverBonus(sector);
        const lifeTraces = (bonus.lifetraces || []).reduce((n, t) => n + t.amount, 0);
        value += fill * w.sectorLead * ((bonus.pv || 0) + lifeTraces * w.sectorLifeTraceValue);
      }
    }
    return value;
  }

  /**
   * Cartes Alien promises : chaque couleur dont le joueur a posé la 1re trace, pondérée par l'avancement de la
   * découverte (couleurs présentes / 3). Une espèce découverte compte pleinement : la découverte ne fait pas perdre
   * cette valeur (sinon le robot évite de compléter une découverte, même quand elle lui rapporte plus de PV).
   */
  private static discoveryClaims(game: Game, playerId: string): number {
    const colors = [LifeTraceType.RED, LifeTraceType.YELLOW, LifeTraceType.BLUE];
    return game.board.alienBoards.reduce((sum, board) => {
      const firsts = colors.map(c => board.lifeTraces.find(t => t.type === c));
      const progress = board.isDiscovered ? 1 : firsts.filter(Boolean).length / colors.length;
      return sum + firsts.filter(t => t?.playerId === playerId).length * progress;
    }, 0);
  }

  /**
   * Nombre de déplacements jusqu'à une planète : la plus proche hors Terre par défaut, ou une planète donnée
   * (mis en cache : ne dépend que du plateau)
   */
  static distanceToPlanet(disk: DiskName, absoluteSector: SectorNumber, rotationState: RotationState, extraObjects: Game['board']['solarSystem']['extraCelestialObjects'] = [], targetPlanetId?: string): number {
    const key = `${targetPlanetId ?? '*'}/${rotationState.level1Angle}/${rotationState.level2Angle}/${rotationState.level3Angle}/${extraObjects.map(o => `${o.id}:${o.position.disk}${o.position.sector}:${o.level ?? 0}`).join(',')}/${disk}${absoluteSector}`;
    const cached = distanceCache.get(key);
    if (cached !== undefined) return cached;
    if (distanceCache.size > DISTANCE_CACHE_SIZE) distanceCache.clear();

    const cells = getAllCells(rotationState, extraObjects);
    const reachable = calculateReachableCells(disk, absoluteSector, MAX_PROBE_DISTANCE, rotationState, false, undefined, extraObjects);
    let best = MAX_PROBE_DISTANCE + 1;
    reachable.forEach((info, key) => {
      const cell = cells.get(key);
      const isTarget = targetPlanetId ? cell?.planetId === targetPlanetId : cell?.hasPlanet && cell.planetId !== 'earth';
      if (isTarget && info.movements < best) best = info.movements;
    });
    distanceCache.set(key, best);
    return best;
  }
}
