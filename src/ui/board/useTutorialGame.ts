import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Game, HistoryEntry } from '../../core/types';
import { uniqueId } from '../../core/ids';
import { GameSetup } from '../../session/GameSetup';
import { nextContextHint } from '../../tutorial/contextHints';
import type { TutorialChapter } from '../../tutorial/types';
import { isChapterUnlocked, NO_SPECIES_MASK, speciesMask } from '../../tutorial/unlock';
import { useSpeciesUnlock } from '../hooks/useSpeciesUnlock';
import { useTutorial } from '../hooks/useTutorial';
import { readPlayerName } from '../playerName';
import { loadTutorialEngine } from '../tutorialEngine';
import { setTutorialFocus } from '../tutorialFocus';
import { markHintShown, setContextHelp, tutorialProgress } from '../tutorialProgress';
import type { DisplayedGame } from './useDisplayedGame';

/**
 * Espèces débloquées pour la première fois dans une partie locale : la bande de leur découverte (fin du tour) propose
 * leur chapitre du tutoriel. `openRef` : ouverture du chapitre, donnée plus tard par useTutorialGame
 */
export function useChapterOffer() {
  const [species, setSpecies] = useState<string[]>([]);
  const openRef = useRef<(species: string) => void>(() => {});
  const offer = useMemo(() => ({ species, open: (name: string) => openRef.current(name) }), [species]);
  return { offer, setSpecies, openRef };
}

interface TutorialGameOptions {
  displayed: DisplayedGame;
  chapterOffer: ReturnType<typeof useChapterOffer>;
  /** Espèce de la bande de découverte affichée, s'il y en a une */
  shownDiscovery?: string;
  /** Remplace la partie affichée par une partie locale */
  loadGame: (game: Game, entries: HistoryEntry[]) => void;
  resetInterface: () => void;
  setHomeVisible: (visible: boolean) => void;
  showMessage: (message: string) => void;
}

/** Tutoriel de l'écran de jeu : chapitre sur la partie locale, menu, espèce masquée, conseils en partie, déblocage des espèces */
export function useTutorialGame({ displayed, chapterOffer, shownDiscovery, loadGame, resetInterface, setHomeVisible, showMessage }: TutorialGameOptions) {
  const { session, isOnline, realGame, me } = displayed;

  // Ellipse d'un chapitre : la partie avancée remplace la partie affichée, historique gardé et annoté
  const { load: loadSession, historyLog: sessionLog } = session;
  const onEllipsis = useCallback((advanced: Game) => {
    loadSession(advanced, [...sessionLog, { id: uniqueId(), message: '--- Quelques tours plus tard… ---', kind: 'note', playerId: '' }]);
  }, [loadSession, sessionLog]);
  const tutorial = useTutorial(isOnline ? null : session.game, onEllipsis);
  const { active, ensureText, refreshProgress, unlockedSpecies } = tutorial;
  /** Chapitre à position préparée en cours : la partie ne se sauvegarde pas */
  const isPrepared = !!active && active.chapter.seed !== undefined;

  // Étape vue par les plateaux mémoïsés : seules les actions permises clignotent, le panneau décrit s'ouvre
  useEffect(() => {
    setTutorialFocus({ active: !!active && (!tutorial.finished || !!tutorial.lockReason), block: tutorial.block, target: tutorial.step?.target, duringChoice: tutorial.duringChoice });
  }, [active, tutorial.finished, tutorial.lockReason, tutorial.block, tutorial.step, tutorial.duringChoice]);

  // Conseils en partie (« Première vraie partie ») : une fois chacun, désactivables dans l'accueil
  const [contextHelp, setContextHelpState] = useState(() => tutorialProgress().contextHelp);
  const [hintsShown, setHintsShown] = useState(() => tutorialProgress().hintsShown);
  const changeContextHelp = (enabled: boolean) => setContextHelpState(setContextHelp(enabled).contextHelp);
  useEffect(() => { if (contextHelp) ensureText(); }, [contextHelp, ensureText]);
  const hint = !isOnline && contextHelp && !active && me && realGame && tutorial.text ? nextContextHint(realGame, me, hintsShown) : null;
  const dismissHint = () => { if (hint) setHintsShown(markHintShown(hint.id).hintsShown); };

  // Chapitre « Traces de vie et espèces » : espèce pas encore rencontrée en partie, anonyme à l'écran
  const mask = useMemo(() => (active ? speciesMask(active.chapter, active.start, unlockedSpecies) : NO_SPECIES_MASK), [active, unlockedSpecies]);

  // Espèces découvertes en partie (pas dans un chapitre) : leur chapitre du tutoriel et leurs règles se débloquent
  const { setSpecies: setOfferedSpecies, openRef } = chapterOffer;
  useSpeciesUnlock(realGame, isPrepared, (species: string[]) => {
    refreshProgress();
    // Partie locale : la bande de la découverte propose le chapitre ; en ligne (quitter abandonnerait la salle), ou sans
    // bande de découverte affichée pour l'espèce (partie reprise), un message le signale
    if (!isOnline) setOfferedSpecies(previous => [...previous, ...species.filter(name => !previous.includes(name))]);
    if (isOnline || !species.every(name => name === shownDiscovery)) showMessage(`Nouveau chapitre du tutoriel : ${species.join(', ')}`);
  });

  const [menuVisible, setMenuVisible] = useState(false);
  const loadFailed = (error: unknown) => {
    console.error(error);
    showMessage('Impossible de charger le tutoriel.');
  };
  const openMenu = () => {
    ensureText();
    refreshProgress();
    tutorial.loadChapters().then(() => setMenuVisible(true)).catch(loadFailed);
  };
  const closeMenu = () => {
    setMenuVisible(false);
    setHomeVisible(true);
  };

  /** Démarre un chapitre : position préparée (jamais sauvegardée), ou vraie partie contre un robot Débutant */
  const start = async (pick: (chapters: TutorialChapter[]) => TutorialChapter | undefined) => {
    try {
      const engine = await loadTutorialEngine();
      const chapter = pick(engine.TUTORIAL_CHAPTERS);
      if (!chapter || !isChapterUnlocked(chapter, tutorialProgress().species)) return;
      setMenuVisible(false);
      setHomeVisible(false);
      const name = readPlayerName() || 'Vous';
      if (chapter.seed !== undefined) {
        const prepared = await engine.prepareChapter(chapter, name, { unlockedSpecies: tutorialProgress().species });
        loadGame(prepared.game, prepared.entries);
        tutorial.begin(engine, chapter, session.gameRef.current ?? prepared.game, prepared.humanId);
      } else {
        // « Première vraie partie » : partie normale (sauvegardée), avec l'aide au contexte
        const { game: created, entries } = await GameSetup.newGame(
          [{ name, type: 'human' }, { name: 'HAL 9000', type: 'robot', aiDifficulty: 'EASY' }], { firstPlayer: 'random' });
        changeContextHelp(true);
        loadGame(created, entries);
        const loaded = session.gameRef.current ?? created;
        tutorial.begin(engine, chapter, loaded, loaded.players[0].id);
      }
    } catch (error) {
      console.error(error);
      showMessage('Impossible de préparer ce chapitre du tutoriel.');
    }
  };
  const startChapter = (chapterId: string) => start(chapters => chapters.find(c => c.id === chapterId));

  // Chapitre de l'espèce proposé par la bande de sa découverte : la partie en cours reste sauvegardée (« Continuer »)
  openRef.current = (species: string) => {
    setOfferedSpecies(previous => previous.filter(name => name !== species));
    void start(chapters => chapters.find(c => c.species === species));
  };

  /** Quitte le chapitre : un chapitre préparé disparaît (la partie sauvegardée reste intacte) */
  const leave = (toMenu: boolean) => {
    tutorial.end();
    if (isPrepared) {
      session.clear();
      resetInterface();
    }
    refreshProgress();
    if (toMenu) openMenu();
    else if (isPrepared) setHomeVisible(true);
  };

  return {
    tutorial, isPrepared, mask,
    contextHelp, changeContextHelp, hint, dismissHint,
    menuVisible, openMenu, closeMenu,
    startChapter, startFirstChapter: () => start(chapters => chapters[0]), leave,
  };
}

export type TutorialGame = ReturnType<typeof useTutorialGame>;
