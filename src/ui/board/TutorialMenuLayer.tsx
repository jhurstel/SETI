import React from 'react';
import { SpaceBackdrop } from '../components/SpaceBackdrop';
import { TutorialMenu } from '../components/TutorialMenu';
import type { TutorialGame } from './useTutorialGame';

/** Menu des chapitres (accueil, fin d'un chapitre), sur le fond de l'accueil même pendant une partie */
export const TutorialMenuLayer: React.FC<{ tutorialGame: TutorialGame; overGame?: boolean }> = ({ tutorialGame: { tutorial, menuVisible, startChapter, closeMenu }, overGame }) => {
  if (!menuVisible || !tutorial.chapters) return null;
  return (
    <>
      <SpaceBackdrop overGame={overGame} />
      <TutorialMenu chapters={tutorial.chapters} text={tutorial.text} done={tutorial.done} unlockedSpecies={tutorial.unlockedSpecies} onStart={startChapter} onClose={closeMenu} />
    </>
  );
};
