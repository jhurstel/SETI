import { ActionValidator } from '../../engine/ActionValidator';
import { AnalyzeDataAction } from '../../actions/AnalyzeDataAction';
import { ActionType, GAME_CONSTANTS, GlyphSymbol, SignalType } from '../../core/types';
import { playCardWarning } from '../../core/expansionCards';
import { GameSession } from '../../session/GameSession';
import { Command } from '../../session/commands';
import { AgencySystem } from '../../systems/AgencySystem';
import { CardSystem } from '../../systems/CardSystem';
import { ResourceSystem } from '../../systems/ResourceSystem';
import { ScanSystem } from '../../systems/ScanSystem';
import { SpeciesSystem } from '../../systems/SpeciesSystem';
import { actingPlayer, confirmLostBonus, HandlerContext } from './handlerContext';

/** Durée de l'animation de l'analyse des données, avant la commande */
const ANALYSIS_MS = 1500;

/** Tour du joueur : actions principales, agence, déchiffrement, passe et fin du tour */
export function turnHandlers(ctx: HandlerContext) {
  const { game, gameRef, interactionState, setLocalMode, setActionFocus, showMessage, confirm, run, choose } = ctx;

  /** Glyphides : déchiffrer un jeton sur le plateau Traduction (action gratuite) */
  const handleDecipher = (symbol: GlyphSymbol, slotIndex: number) => { run({ type: 'DECIPHER_GLYPH', symbol, slotIndex }); };

  /**
   * Commandes de l'agence du joueur (extension) : la session applique la règle. Action gratuite : avertissement si un
   * gain connu d'avance serait perdu (déplacement sans sonde…), comme pour une carte
   */
  const handleAgencyCommand = (command: Command) => {
    const execute = () => { run(command); };
    const bonus = command.type === 'AGENCY_ACTION' && game ? AgencySystem.actionPreviewBonus(game, actingPlayer(game, interactionState)) : undefined;
    if (bonus && confirmLostBonus(ctx, bonus, execute)) return;
    execute();
  };

  const handleNextPlayer = async () => {
    if (!game || !GameSession.canEndTurn(game)) {
      showMessage("Terminez d'abord l'action en cours.");
      return;
    }
    const before = game.currentPlayerIndex;
    const endTurn = async () => {
      if (await run({ type: 'END_TURN' }) && gameRef.current?.currentPlayerIndex !== before) {
        showMessage('Au tour du joueur suivant…');
      }
    };
    // Objectifs de mission à valider, 2e palier Exertien atteint sans crédit pour y jouer sa carte : confirmation
    const playerId = game.players[before].id;
    const warning = [CardSystem.unclaimedMissionWarning(game, playerId, 'END_TURN'), SpeciesSystem.exertienMilestoneWarning(game, playerId)]
      .filter(Boolean).join('\n\n');
    if (warning) {
      confirm(warning, () => { endTurn(); });
      return;
    }
    await endTurn();
  };

  /** Passer : la main est ramenée à 4 cartes ; la carte de fin de manche se choisit ensuite (pile cachée jusque-là) */
  const startPass = (cardsToKeep: string[]) => {
    run({ type: 'PASS', cardsToKeep });
  };

  /** Signal qui rapporte une donnée : avertissement si elle serait perdue */
  const sendWithDataWarning = (data: number, send: () => void) => {
    if (!confirmLostBonus(ctx, { data }, send)) send();
  };

  const handleSectorClick = (sectorId: string) => {
    if (!game) return;
    const sector = ScanSystem.getSectorById(game, sectorId);
    if (!sector) return;
    const nextSignal = sector.signals.find(s => !s.marked);

    if (interactionState.type === 'SELECTING_SCAN_SECTOR') {
      const dataGain = nextSignal && nextSignal.type !== SignalType.OTHER && !interactionState.noData ? 1 : 0;
      sendWithDataWarning(dataGain, () => choose({ kind: 'SECTOR', sectorId }));
    } else if (interactionState.type === 'IDLE' && !game.players[game.currentPlayerIndex].hasPerformedMainAction) {
      // Clic direct sur un secteur : raccourci de l'action Scanner
      const dataGain = nextSignal && nextSignal.type !== SignalType.OTHER ? 1 : 0;
      sendWithDataWarning(dataGain, () => run({ type: 'SCAN', sectorId }));
    }
  };

  const handleAction = (actionType: ActionType) => {
    if (!game || interactionState.type !== 'IDLE') return;
    const currentPlayer = game.players[game.currentPlayerIndex];

    switch (actionType) {
      case ActionType.LAUNCH_PROBE:
        run({ type: 'LAUNCH_PROBE' });
        break;
      case ActionType.SCAN_SECTOR:
        run({ type: 'SCAN' });
        break;
      case ActionType.ORBIT:
        setActionFocus('orbit');
        showMessage("Choisissez un emplacement d'orbite.");
        break;
      case ActionType.LAND:
        setActionFocus('land');
        showMessage("Choisissez un emplacement d'atterrissage.");
        break;
      case ActionType.PLAY_CARD:
        setActionFocus('card');
        showMessage('Choisissez une carte.');
        break;
      case ActionType.RESEARCH_TECH:
        run({ type: 'RESEARCH_TECH' });
        break;
      case ActionType.ANALYZE_DATA: {
        const validation = ActionValidator.validateAction(game, new AnalyzeDataAction(currentPlayer.id));
        if (!validation.valid) {
          showMessage(validation.errors[0]?.message || "Analyse impossible");
          return;
        }
        // Animation de l'analyse, puis la commande
        setLocalMode({ type: 'ANALYZING' });
        setTimeout(() => {
          setLocalMode(null);
          run({ type: 'ANALYZE' });
        }, ANALYSIS_MS);
        break;
      }
      case ActionType.PASS: {
        const handSize = CardSystem.getHandCards(currentPlayer).length;
        const toDiscard = CardSystem.cardsToDiscardAtPass(currentPlayer);
        // Objectifs de mission encore à valider : rappelés en tête de la confirmation
        // Revenus en Médias ou en Données qui seraient perdus (ressource au maximum) : un paragraphe par avertissement
        const warnings = [CardSystem.unclaimedMissionWarning(game, currentPlayer.id, 'PASS'), ResourceSystem.lostRevenueWarning(game, currentPlayer.id)].filter(Boolean);
        const reminder = warnings.map(w => `${w}\n\n`).join('');
        if (toDiscard > 0) {
          // Avertir avant de passer : le joueur ne jouera plus de la manche et perdra des cartes
          confirm(`${reminder}Passer définitivement ? Vous ne pourrez plus agir avant la prochaine manche. Vous avez ${handSize} cartes en main : vous devrez en défausser ${toDiscard} pour n'en garder que ${GAME_CONSTANTS.HAND_SIZE_AFTER_PASS}.`, () => {
            setLocalMode({ type: 'DISCARDING_CARD', count: toDiscard, selectedCards: [] });
            showMessage(`Défaussez jusqu'à ${GAME_CONSTANTS.HAND_SIZE_AFTER_PASS} cartes en main.`);
          });
          return;
        }
        confirm(`${reminder}Passer définitivement ? Vous ne pourrez plus agir avant la prochaine manche.`, () => startPass(CardSystem.getHandCards(currentPlayer).map(c => c.id)));
        break;
      }
    }
  };

  const handlePlayCardRequest = (cardId: string, force: boolean = false) => {
    if (!game) return;
    const card = game.players[game.currentPlayerIndex].cards.find(c => c.id === cardId);
    if (!card) return;
    // Carte de l'extension qui ne rapporterait rien maintenant (EXT.19, 20, 27, 29)
    const useless = !force && playCardWarning(game, game.players[game.currentPlayerIndex], card);
    if (useless) {
      confirm(useless, () => handlePlayCardRequest(cardId, true));
      return;
    }
    if (!force && confirmLostBonus(ctx, CardSystem.previewImmediateBonuses(card), () => handlePlayCardRequest(cardId, true))) return;
    run({ type: 'PLAY_CARD', cardId });
  };

  return {
    handleDecipher,
    handleAgencyCommand,
    handleNextPlayer,
    handleSectorClick,
    handleAction,
    handlePlayCardRequest,
  };
}
