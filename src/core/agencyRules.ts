/**
 * Capacités passives des agences (extension) qui changent une règle simple : coût d'une action principale, limite de
 * sondes. Pur (lit seulement la partie) : utilisé par les systèmes, les robots et l'interface pour afficher les coûts.
 */
import { Agency, AgencyEffect, Bonus, Game, GAME_CONSTANTS, LifeTraceType, Player, RevenueType, SectorType, TechnologyCategory, XenolabTile } from './types';

/** Capacité passive `type` de l'agence du joueur (undefined sans agence ou sans cette capacité) */
export function agencyPassive(game: Game, player: Player, type: string): AgencyEffect | undefined {
  if (!player.agency) return undefined;
  return game.expansion?.agencies.find(a => a.id === player.agency!.id)?.passive.find(effect => effect.type === type);
}

/** Actions principales dont le coût dépend d'une agence */
export type CostedAction = 'launch' | 'scan' | 'analyze' | 'research';

/** Tuile Xenolab de chaque action, son coût réduit (face active) et la couleur de trace de vie qui la réactive */
export const XENOLAB_TILES: Record<XenolabTile, { action: CostedAction; cost: ActionCost; trace: LifeTraceType }> = {
  launch: { action: 'launch', cost: { credits: 1, energy: 0, media: 0 }, trace: LifeTraceType.BLUE },
  scan: { action: 'scan', cost: { credits: 0, energy: 2, media: 0 }, trace: LifeTraceType.YELLOW },
  research: { action: 'research', cost: { credits: 0, energy: 0, media: 4 }, trace: LifeTraceType.RED },
};

export interface ActionCost {
  credits: number;
  energy: number;
  media: number;
}

/** La tuile Xenolab de cette action est sur sa face active pour le joueur */
export function xenolabTileActive(player: Player, tile: XenolabTile): boolean {
  return player.agency?.xenolabActive?.includes(tile) ?? false;
}

/**
 * Coût d'une action principale pour le joueur : celui du jeu de base, modifié par la capacité de son agence
 * (Fenwick : recherche à 5 Médias ; Deep Sky Survey : analyse sans énergie), ou celui d'une tuile Xenolab si `xenolab`.
 */
export function actionCost(game: Game, player: Player, action: CostedAction, xenolab = false): ActionCost {
  if (xenolab) {
    const tile = (Object.keys(XENOLAB_TILES) as XenolabTile[]).find(t => XENOLAB_TILES[t].action === action)!;
    return XENOLAB_TILES[tile].cost;
  }
  switch (action) {
    case 'launch': return { credits: GAME_CONSTANTS.PROBE_LAUNCH_COST, energy: 0, media: 0 };
    case 'scan': return { credits: GAME_CONSTANTS.SCAN_COST_CREDITS, energy: GAME_CONSTANTS.SCAN_COST_ENERGY, media: 0 };
    case 'analyze': return { credits: 0, energy: agencyPassive(game, player, 'ANALYZE_NO_ENERGY') ? 0 : GAME_CONSTANTS.ANALYZE_COST_ENERGY, media: 0 };
    case 'research': {
      const fenwick = agencyPassive(game, player, 'RESEARCH_MEDIA_COST');
      return { credits: 0, energy: 0, media: fenwick ? Number(fenwick.params[0]) : GAME_CONSTANTS.TECH_RESEARCH_COST_MEDIA };
    }
  }
}

/** Sondes de plus permises dans le système solaire (Orbital Dynamics) */
export function probeLimitBonus(game: Game, player: Player): number {
  const effect = agencyPassive(game, player, 'PROBE_LIMIT');
  return effect ? Number(effect.params[0]) : 0;
}

/**
 * Le joueur peut utiliser la capacité d'une technologie (`prefix` : « exploration-2 », « observation-1 »…) : il l'a
 * acquise et ne l'a pas posée à côté de son plateau (Helion Assembly), ou il l'emprunte ce tour (Turing Systems).
 * Les technologies posées comptent toujours comme acquises pour le reste du jeu (décomptes, missions).
 */
export function hasTechAbility(player: Player, prefix: string): boolean {
  const parked = player.agency?.parkedTechIds ?? [];
  return player.technologies.some(t => t.id.startsWith(prefix) && !parked.includes(t.id))
    || (player.agency?.borrowedTechId?.startsWith(prefix) ?? false);
}

/** Capacité utilisée seulement parce que le joueur l'emprunte ce tour (Turing Systems), sans l'avoir acquise : temporaire */
/**
 * Marque d'une technologie du plateau joueur : empruntée ce tour (Turing Systems, sablier) ou convertie (Helion Assembly :
 * posée à côté du plateau pour une réservation, toujours acquise mais sans sa capacité)
 */
export function techMark(player: Player, prefix: string): 'borrowed' | 'converted' | undefined {
  if (isBorrowedTech(player, prefix)) return 'borrowed';
  return player.agency?.parkedTechIds?.some(id => id.startsWith(prefix)) ? 'converted' : undefined;
}

export function isBorrowedTech(player: Player, prefix: string): boolean {
  const parked = player.agency?.parkedTechIds ?? [];
  return (player.agency?.borrowedTechId?.startsWith(prefix) ?? false)
    && !player.technologies.some(t => t.id.startsWith(prefix) && !parked.includes(t.id));
}

/** Raison d'un coût que le joueur ne peut pas payer (crédits, puis énergie, puis Médias) ; undefined s'il peut payer */
export function missingCostReason(player: Player, cost: ActionCost): string | undefined {
  const plural = (n: number) => (n > 1 ? 's' : '');
  if (player.credits < cost.credits) return `Nécessite ${cost.credits} crédit${plural(cost.credits)}`;
  if (player.energy < cost.energy) return `Nécessite ${cost.energy} énergie${plural(cost.energy)}`;
  if (player.mediaCoverage < cost.media) return `Nécessite ${cost.media} média${plural(cost.media)}`;
  return undefined;
}

/** Tuile Xenolab d'une action principale */
export function xenolabTileOf(action: CostedAction): XenolabTile | undefined {
  return (Object.keys(XENOLAB_TILES) as XenolabTile[]).find(t => XENOLAB_TILES[t].action === action);
}

/** Refus d'une action payée avec une tuile Xenolab (pas Xenolab, ou tuile inactive) ; undefined si elle est permise */
export function xenolabRefusal(player: Player, action: CostedAction): string | undefined {
  const tile = xenolabTileOf(action);
  if (!tile || !player.agency?.xenolabActive) return "Vous n'avez pas de tuile Xenolab pour cette action";
  return xenolabTileActive(player, tile) ? undefined : 'Cette tuile Xenolab est sur sa face inactive';
}

/**
 * Emplacement Récompense d'une agence (Cosmos Strategy Group, Helion Assembly) : une mission déclenchable de l'agence.
 * Son déclencheur (carte jouée d'une couleur de signal, technologie d'une catégorie) le rend réalisable ; le joueur le
 * recouvre ensuite (action gratuite) pour gagner sa récompense, comme un cercle de mission d'une carte.
 */
export interface RewardSlot {
  key: string;
  /** Libellé du déclencheur (« jaune », « Exploration ») */
  label: string;
  reward: Bonus;
  /** Déclencheur : couleur de signal de la carte jouée (noir : toutes) ou catégorie de technologie recherchée */
  trigger: { kind: 'color'; color: SectorType } | { kind: 'tech'; category: TechnologyCategory };
}

/** Emplacements Récompense de chaque code passif, dans l'ordre de la face */
export const REWARD_SLOTS: Record<string, RewardSlot[]> = {
  REWARD_SLOTS_PLAY_COLOR: [
    { key: 'yellow', label: 'jaune', reward: { credits: 1 }, trigger: { kind: 'color', color: SectorType.YELLOW } },
    { key: 'red', label: 'rouge', reward: { media: 1 }, trigger: { kind: 'color', color: SectorType.RED } },
    { key: 'blue', label: 'bleu', reward: { data: 1 }, trigger: { kind: 'color', color: SectorType.BLUE } },
  ],
  REWARD_SLOTS_RESEARCH: [
    { key: 'exploration', label: 'Exploration', reward: { energy: 1 }, trigger: { kind: 'tech', category: TechnologyCategory.EXPLORATION } },
    { key: 'observation', label: 'Observation', reward: { signalToken: 1 }, trigger: { kind: 'tech', category: TechnologyCategory.OBSERVATION } },
    { key: 'computing', label: 'Informatique', reward: { data: 1 }, trigger: { kind: 'tech', category: TechnologyCategory.COMPUTING } },
  ],
};

/** Emplacements Récompense d'une agence (vide si elle n'en a pas) */
export function rewardSlotsOf(agency: Agency | undefined): RewardSlot[] {
  return agency?.passive.flatMap(effect => REWARD_SLOTS[effect.type] ?? []) ?? [];
}

/** Ressource du coin Revenus d'une carte (Mission Relay) */
export const REVENUE_GAINS: Partial<Record<RevenueType, Bonus>> = {
  [RevenueType.CREDIT]: { credits: 1 }, [RevenueType.ENERGY]: { energy: 1 }, [RevenueType.CARD]: { card: 1 },
  [RevenueType.DATA]: { data: 1 }, [RevenueType.MEDIA]: { media: 1 },
};
