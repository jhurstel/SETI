import { LifeTraceLocation, LifeTraceType, Technology } from '../../core/types';
import { CardSystem } from '../../systems/CardSystem';
import { ComputerSystem } from '../../systems/ComputerSystem';
import { SpeciesSystem } from '../../systems/SpeciesSystem';
import { actingPlayer, confirmLostBonus, HandlerContext } from './handlerContext';

/** Réponses à une interaction par un clic sur un plateau ou dans une fenêtre : cartes, technologies, traces, missions */
export function choiceHandlers(ctx: HandlerContext) {
  const { game, gameRef, interactionState, closeMobileSheet, run, choose } = ctx;

  const handleCardRowClick = (cardId?: string) => { // cardId absent : la pioche
    if (interactionState.type === 'SELECTING_SCAN_CARD') {
      if (cardId) choose({ kind: 'CARD', cardId });
    } else if (interactionState.type === 'ACQUIRING_CARD') {
      const pick = () => { choose({ kind: 'CARD', cardId }); };
      // Carte révélée dont on gagne l'action gratuite (donnée, média…) : avertissement si le gain serait perdu
      const card = interactionState.triggerFreeAction && cardId ? game?.decks.cardRow.find(c => c.id === cardId) : undefined;
      const gain = card ? CardSystem.freeActionGain(card.freeAction) : undefined;
      if (gain && confirmLostBonus(ctx, gain, pick)) return;
      pick();
    }
  };

  const handleTechClick = (tech: Technology) => {
    if (interactionState.type === 'ACQUIRING_TECH') choose({ kind: 'TECH', techId: tech.id });
    else if (interactionState.type === 'IDLE') run({ type: 'RESEARCH_TECH', techId: tech.id });
  };

  const handleComputerColumnSelect = (column: number) => {
    if (interactionState.type !== 'SELECTING_COMPUTER_SLOT' || !ComputerSystem.TECH_COLUMNS.includes(column)) return;
    choose({ kind: 'COMPUTER_COLUMN', column });
  };

  const handleObjectiveClick = (tileId: string) => {
    if (interactionState.type === 'PLACING_OBJECTIVE_MARKER') choose({ kind: 'OBJECTIVE', tileId });
  };

  const handlePlaceLifeTrace = (boardIndex: number, color: LifeTraceType, slotType: LifeTraceLocation, slotIndex?: number) => {
    if (interactionState.type !== 'PLACING_LIFE_TRACE' || !game) return;
    const place = () => { choose({ kind: 'LIFE_TRACE', boardIndex, color, slotType, slotIndex }); };
    // Emplacement dont le bonus serait perdu en partie (donnée de la piste bleue des Exertiens au maximum…)
    const bonus = SpeciesSystem.lifeTraceSlotBonus(game, boardIndex, color, slotType, slotIndex);
    if (bonus && confirmLostBonus(ctx, bonus, place)) return;
    place();
  };

  const handleSpeciesCardClick = (speciesId: string, cardId: string) => {
    if (interactionState.type === 'ACQUIRING_ALIEN_CARD' && interactionState.speciesId === speciesId) choose({ kind: 'ALIEN_CARD', cardId });
  };

  const handleCentaurienRewardClick = (tokenIndex: number) => {
    if (interactionState.type !== 'CHOOSING_CENTAURIEN_REWARD' || !game) return;
    const claim = () => { choose({ kind: 'CENTAURIEN', tokenIndex }); };
    const bonus = SpeciesSystem.centaurienRewardBonus(game, tokenIndex);
    if (bonus && confirmLostBonus(ctx, bonus, claim)) return;
    claim();
  };

  /** Cartes Exertiens jouées (une par marqueur de découverte) : un choix par carte, aucune pour renoncer */
  const handleExertienCardChoice = async (cardIds: string[]) => {
    if (interactionState.type !== 'CHOOSING_EXERTIEN_CARD') return;
    if (cardIds.length === 0) {
      await choose({ kind: 'EXERTIEN', cardId: undefined });
      return;
    }
    for (const cardId of cardIds) {
      if (!(await choose({ kind: 'EXERTIEN', cardId }))) return;
    }
    // Moins de cartes choisies que de cartes jouables : le joueur renonce aux autres
    if (cardIds.length < (interactionState.count ?? 1) && gameRef.current?.interaction?.type === 'CHOOSING_EXERTIEN_CARD') {
      await choose({ kind: 'EXERTIEN', cardId: undefined });
    }
  };

  /**
   * Validation d'un objectif de mission (clic sur le cercle, fenêtre d'une mission déclenchée, menu des actions bonus) :
   * avertissement si sa récompense serait perdue en partie (données ou médias au maximum…)
   */
  const confirmMissionReward = (missionId: string, requirementId: string, onConfirm: () => void) => {
    if (!game) return;
    const bonus = CardSystem.missionRequirementBonus(game, actingPlayer(game, interactionState).id, missionId, requirementId);
    if (bonus && confirmLostBonus(ctx, bonus, onConfirm)) return;
    onConfirm();
  };

  const handleMissionRequirementChoice = (missionId?: string, requirementId?: string) => {
    if (interactionState.type !== 'CHOOSING_MISSION_REQUIREMENT') return;
    const pick = () => { choose({ kind: 'MISSION', missionId, requirementId }); };
    // Sans mission choisie : le joueur renonce, rien à perdre
    if (missionId && requirementId) confirmMissionReward(missionId, requirementId, pick);
    else pick();
  };

  const handleMenuChoice = (index: number) => {
    if (interactionState.type !== 'CHOOSING_BONUS_ACTION') return;
    const pick = () => { choose({ kind: 'MENU', index }); };
    const state = interactionState.choices[index]?.state;
    if (state?.type === 'CLAIMING_MISSION_REQUIREMENT') confirmMissionReward(state.missionId, state.requirementId, pick);
    else pick();
  };

  const handleMissionClick = (missionId: string, requirementId: string) => {
    confirmMissionReward(missionId, requirementId, () => {
      // Mobile : le plateau Missions se referme pour laisser la place au choix qui suit la récompense (déplacement, carte…)
      closeMobileSheet();
      run({ type: 'CLAIM_MISSION', missionId, requirementId });
    });
  };

  return {
    handleCardRowClick,
    handleTechClick,
    handleComputerColumnSelect,
    handleObjectiveClick,
    handlePlaceLifeTrace,
    handleSpeciesCardClick,
    handleCentaurienRewardClick,
    handleExertienCardChoice,
    handleMissionRequirementChoice,
    handleMenuChoice,
    handleMissionClick,
  };
}
