import React from 'react';
import { GamePhase } from '../../core/types';
import { GlyphRewardsContext, glyphRewardsOf } from '../glyphRewards';
import { EndGameModal } from '../modals/GameModals';
import { setActiveTooltip } from '../tooltipStore';
import { TooltipLayer } from '../TooltipLayer';
import type { HandlerContext } from './handlerContext';
import { BoardHandlers, GameBoards, GameBoardsProps } from './GameBoards';
import { InteractionModals } from './InteractionModals';
import { TutorialBubbles } from './TutorialBubbles';
import type { TutorialGame } from './useTutorialGame';

interface GameScreenProps extends Omit<GameBoardsProps, 'h' | 'tutorialBlock'> {
  h: BoardHandlers & Pick<HandlerContext, 'run' | 'choose'>;
  tutorialGame: TutorialGame;
  /** Bulles du tutoriel et conseils cachés (fenêtre ouverte par-dessus, tirage du premier joueur) */
  hideBubbles: boolean;
  onCancelTrade: () => void;
}

/**
 * Tout ce qui ne s'affiche que pendant une partie : plateaux, fenêtres de choix, infobulles, bulles du tutoriel, écran de
 * fin. Morceau séparé du bundle : l'accueil s'affiche sans lui (BoardUI le charge aussitôt en arrière-plan)
 */
export const GameScreen: React.FC<GameScreenProps> = ({ tutorialGame, hideBubbles, onCancelTrade, ...boards }) => {
  const { game, realGame, historyLog, interactionState, h } = boards;
  return (
    <GlyphRewardsContext.Provider value={glyphRewardsOf(game)}>
      <TooltipLayer />
      <InteractionModals game={game} interactionState={interactionState} handlers={h} onCancelTrade={onCancelTrade} />
      {!hideBubbles && <TutorialBubbles game={game} tutorialGame={tutorialGame} canUndo={!!h.onUndo || !!h.onUndoTurn} onOpenDocumentation={h.openDocumentationAt} />}
      {game.phase === GamePhase.FINAL_SCORING && <EndGameModal game={realGame} historyLog={historyLog} setActiveTooltip={setActiveTooltip} />}
      <GameBoards {...boards} tutorialBlock={tutorialGame.tutorial.block} />
    </GlyphRewardsContext.Provider>
  );
};
