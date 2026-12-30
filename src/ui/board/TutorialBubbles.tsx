import React from 'react';
import { Game, GamePhase } from '../../core/types';
import { CONTEXT_HINTS_TEXT_ID } from '../../tutorial/contextHints';
import { TutorialOverlay } from '../components/TutorialOverlay';
import type { TutorialGame } from './useTutorialGame';

interface TutorialBubblesProps {
  game: Game;
  tutorialGame: TutorialGame;
  canUndo: boolean;
  onOpenDocumentation: (section?: string) => void;
}

/** Bulle de l'étape en cours d'un chapitre, ou conseil en partie */
export const TutorialBubbles: React.FC<TutorialBubblesProps> = ({ game, tutorialGame: { tutorial, hint, dismissHint, changeContextHelp, startChapter, leave }, canUndo, onOpenDocumentation }) => (
  <>
      {/* Tutoriel : bulle de l'étape en cours (sous les fenêtres de choix) */}
      {tutorial.active && !tutorial.choicePending && (
        <TutorialOverlay
          chapterTitle={tutorial.text?.[tutorial.active.chapter.id]?.title ?? ''}
          text={tutorial.step ? tutorial.text?.[tutorial.active.chapter.id]?.steps[tutorial.step.id] : undefined}
          stepNumber={tutorial.stepIndex + 1}
          stepCount={tutorial.active.chapter.steps.length}
          target={tutorial.step?.target}
          isExplanation={!tutorial.step?.done}
          finished={tutorial.finished}
          hasDocLink={!!tutorial.step?.docLink}
          nextChapterTitle={tutorial.nextChapter ? tutorial.text?.[tutorial.nextChapter.id]?.title ?? tutorial.nextChapter.id : undefined}
          aboveModals={game.phase === GamePhase.FINAL_SCORING || tutorial.duringChoice}
          deadEnd={!!tutorial.step?.deadEnd}
          canUndo={canUndo}
          onRestart={() => startChapter(tutorial.active!.chapter.id)}
          onNext={tutorial.next}
          onDocLink={() => onOpenDocumentation(tutorial.step?.docLink)}
          onQuit={() => leave(false)}
          onNextChapter={() => { if (tutorial.nextChapter) startChapter(tutorial.nextChapter.id); }}
          onMenu={() => leave(true)}
        />
      )}
      {/* Conseil en partie : situation clé rencontrée pour la première fois */}
      {hint && (
        <TutorialOverlay
          chapterTitle="Conseil"
          text={tutorial.text?.[CONTEXT_HINTS_TEXT_ID]?.steps[hint.id]}
          stepNumber={1}
          stepCount={1}
          hideCount
          isExplanation
          finished={false}
          hasDocLink={!!hint.docLink}
          nextLabel="Compris"
          quitLabel="Ne plus afficher les conseils"
          onNext={dismissHint}
          onDocLink={() => onOpenDocumentation(hint.docLink)}
          onQuit={() => changeContextHelp(false)}
          onNextChapter={() => {}}
          onMenu={() => {}}
        />
      )}
  </>
);
