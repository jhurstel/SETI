import React, { useState, useEffect, useCallback, useMemo, lazy, Suspense } from 'react';
import { Game, InteractionState, GamePhase, getInteractionLabel } from '../core/types';
import { Choice, Command } from '../session/commands';
import { choiceHandlers } from './board/choiceHandlers';
import { ActionFocus, actingPlayer, HandlerContext, LocalMode } from './board/handlerContext';
import { handHandlers } from './board/handHandlers';
import { planetHandlers } from './board/planetHandlers';
import { SupportLayer } from './board/SupportLayer';
import { turnHandlers } from './board/turnHandlers';
import { TutorialMenuLayer } from './board/TutorialMenuLayer';
import { useDisplayedGame } from './board/useDisplayedGame';
import { useMobileSheet } from './board/useMobileSheet';
import { useChapterOffer, useTutorialGame } from './board/useTutorialGame';
import { Announcement } from './components/Announcement';
import { FirstPlayerDraw } from './components/FirstPlayerDraw';
import { SpaceBackdrop } from './components/SpaceBackdrop';
import { useAITurn } from './hooks/useAITurn';
import { useAnnouncements } from './hooks/useAnnouncements';
import { useAutosave } from './hooks/useAutosave';
import { useCloseTooltipOnClick } from './hooks/useCloseTooltipOnClick';
import { useDebugSetting } from './hooks/useDebugSetting';
import { RobotStep } from './hooks/useGameSession';
import { useStableHandlers } from './hooks/useStableHandlers';
import { useUndo } from './hooks/useUndo';
import { ConfirmModal } from './modals/ConfirmModal';
import { SettingsModal } from './modals/SettingsModal';
import { wakeServer } from './serverWake';
import { SpeciesMaskContext } from './speciesMask';
import { setActiveTooltip } from './tooltipStore';
import './BoardUI.css';

// Fenêtres chargées à la demande (morceaux séparés du bundle), montées seulement quand elles sont ouvertes
const OnlineModal = lazy(() => import('./modals/OnlineModal').then(m => ({ default: m.OnlineModal })));
const DocumentationModal = lazy(() => import('./modals/DocumentationModal').then(m => ({ default: m.DocumentationModal })));
const DebugPanel = lazy(() => import('./DebugPanel').then(m => ({ default: m.DebugPanel })));

/** Plateaux et fenêtres d'une partie : chargés en arrière-plan dès que l'accueil est affiché */
const loadGameScreen = () => import('./board/GameScreen').then(m => ({ default: m.GameScreen }));
const GameScreen = lazy(loadGameScreen);

const IDLE: InteractionState = { type: 'IDLE' };

/** Écran du jeu : partie affichée, choix en cours, fenêtres et plateaux ; toute commande part à la session ou au serveur */
export const BoardUI: React.FC = () => {
  const [toast, setToast] = useState<{ message: string; visible: boolean } | null>(null);
  const showMessage = useCallback((message: string) => setToast({ message, visible: true }), []);
  const displayed = useDisplayedGame({ onNotifications: messages => showNotifications(messages), onError: showMessage });
  const { session, online, isOnline, realGame, game, gameRef, historyLog, me, remoteHumanIds } = displayed;

  // Fenêtres de l'écran
  const [settingsVisible, setSettingsVisible] = useState(true); // Ouvert au lancement
  const [onlineVisible, setOnlineVisible] = useState(false);
  /** Documentation ouverte, à une section ou au début */
  const [documentation, setDocumentation] = useState<{ section?: string } | null>(null);
  const [reportVisible, setReportVisible] = useState(false);
  const [confirmation, setConfirmation] = useState<{ message: string; onConfirm: () => void } | null>(null);
  const confirm = (message: string, onConfirm: () => void) => setConfirmation({ message, onConfirm });
  const [showDebug, setShowDebug] = useDebugSetting();
  // La partie en ligne commence : la fenêtre (salon) se ferme
  const onlineStarted = !!online.game;
  useEffect(() => { if (onlineStarted) setOnlineVisible(false); }, [onlineStarted]);
  // Ouverture du jeu : réveille le serveur du jeu en ligne (endormi après 15 min sans trafic)
  useEffect(() => { wakeServer(); }, []);
  // Écran de jeu préparé pendant que l'accueil est affiché (un échec se retentera au début de la partie)
  useEffect(() => { loadGameScreen().catch(() => {}); }, []);
  // Infobulle active : hors de l'état de BoardUI (tooltipStore), un survol ne redessine pas tout l'écran
  useCloseTooltipOnClick(() => setActiveTooltip(null));

  // Annonces au centre de l'écran (début de tour, découverte d'une espèce, tirage du premier joueur)
  const chapterOffer = useChapterOffer();
  const { announcement, onAnnouncementDone, drawing, endDrawing, showNotifications } = useAnnouncements({ game: realGame, historyLog, me, onMessage: showMessage, chapterOffer: chapterOffer.offer });

  // Choix en cours
  const [localMode, setLocalMode] = useState<LocalMode | null>(null);
  const [selection, setSelection] = useState<string[]>([]);
  const [actionFocus, setActionFocus] = useState<ActionFocus | null>(null);
  const [viewedPlayerId, setViewedPlayerId] = useState<string | null>(null);

  // Interaction affichée : le mode local s'il y en a un, sinon celle de la partie (avec la sélection de cartes en cours).
  // En ligne, celle d'un autre joueur n'est pas affichée (sa vue masquée n'en a pas le détail) : on l'attend
  const interactionOwnerId = game?.interaction ? (game.interaction.playerId ?? game.players[game.currentPlayerIndex].id) : undefined;
  const waitingPlayer = isOnline && interactionOwnerId && interactionOwnerId !== me ? realGame?.players.find(p => p.id === interactionOwnerId) : undefined;
  const sessionInteraction = waitingPlayer ? undefined : game?.interaction;
  const interactionState: InteractionState = useMemo(() => localMode
    ?? (sessionInteraction
      ? ('selectedCards' in sessionInteraction ? { ...sessionInteraction, selectedCards: selection } as InteractionState : sessionInteraction)
      : IDLE), [localMode, sessionInteraction, selection]);

  // Nouvelle interaction de la partie : sélection remise à zéro
  useEffect(() => { setSelection([]); }, [sessionInteraction]);

  const focusPlayer = game?.players[game.currentPlayerIndex];
  useEffect(() => {
    // L'action effectuée, une interaction ou un changement de joueur referme la mise en avant
    setActionFocus(null);
  }, [focusPlayer?.id, focusPlayer?.hasPerformedMainAction, interactionState.type]);

  // Message d'aide selon l'interaction en cours (tour d'un autre joueur : le message d'attente le remplace à l'affichage)
  useEffect(() => {
    if (interactionState.type !== 'IDLE') showMessage(getInteractionLabel(interactionState));
    else if (game?.players[game.currentPlayerIndex].hasPerformedMainAction) showMessage('Action faite : action gratuite ou fin du tour.');
    else showMessage('Choisissez une action principale ou gratuite.');
  }, [interactionState, game, showMessage]);

  // Mise en place : le plateau du joueur humain qui réserve sa carte est affiché
  useEffect(() => {
    if (game?.phase === GamePhase.SETUP && sessionInteraction?.type === 'RESERVING_CARD') {
      setViewedPlayerId(game.players[game.currentPlayerIndex].id);
    }
  }, [game, sessionInteraction]);

  // --- Partie locale : chargement, tutoriel, sauvegarde ---

  const resetInterface = () => setLocalMode(null);
  // Partie chargée ou nouvelle partie (locale : on quitte la partie en ligne, qui reste reprenable)
  const loadGame = (loaded: Game, log = historyLog.slice(0, 0)) => {
    if (isOnline) online.leave();
    setOnlineVisible(false);
    resetInterface();
    showNotifications(session.load(loaded, log).notifications);
  };
  const tutorialGame = useTutorialGame({
    displayed, chapterOffer, loadGame, resetInterface, showMessage, setHomeVisible: setSettingsVisible,
    shownDiscovery: announcement?.key.startsWith('discovery') ? announcement.title : undefined,
  });
  const { tutorial, mask } = tutorialGame;
  const mobileSheet = useMobileSheet(interactionState, tutorial);

  // Sauvegarde automatique à chaque modification de la partie locale (une partie en ligne est gardée par le serveur ;
  // un chapitre du tutoriel n'est jamais sauvegardé et ne remplace pas la partie sauvegardée)
  useAutosave(tutorialGame.isPrepared ? null : session.game, session.historyLog);

  // --- Commandes ---

  /**
   * Envoie une commande au nom du joueur qui agit : à la session locale, ou au serveur en ligne (le joueur est alors
   * celui de la place). Se termine quand la partie affichée est à jour ; affiche l'erreur s'il y en a une.
   */
  const run = async (command: Command, playerId?: string): Promise<boolean> => {
    const current = gameRef.current;
    if (!current) return false;
    if (isOnline) {
      const { error } = await online.send(command);
      if (error) showMessage(error);
      return !error;
    }
    const actor = playerId ?? actingPlayer(current, interactionState).id;
    // Pendant le tour d'un robot, le plateau reste consultable : un clic ne joue jamais à sa place
    if (current.players.find(p => p.id === actor)?.type === 'robot') {
      showMessage("Ce n'est pas votre tour.");
      return false;
    }
    const tutorialReason = tutorial.commandBlockReason(command, !!current.interaction);
    if (tutorialReason) {
      showMessage(tutorialReason);
      return false;
    }
    const result = session.dispatch(actor, command);
    if (result.error) {
      showMessage(result.error);
      return false;
    }
    showNotifications(result.notifications);
    return true;
  };
  const choose = (choice: Choice) => run({ type: 'CHOOSE', choice });

  const { onUndo, onUndoTurn, undoBlockedReason } = useUndo({ isOnline, online, session, me, onError: showMessage, confirm, onDone: resetInterface });

  // En ligne, les robots jouent sur le serveur
  useAITurn(isOnline ? null : session.game, !!localMode || drawing, (step: RobotStep) => {
    const result = session.applyRobotStep(step);
    if (!result) return;
    if (result.error) {
      console.error('[AI] Étape refusée :', result.error);
      return;
    }
    showNotifications(result.notifications);
    if (step.step.kind === 'END_TURN_DONE') showMessage('Au tour du joueur suivant…');
  });

  // Handlers stables (même identité à chaque rendu) : les plateaux mémoïsés ne se redessinent que si la partie,
  // l'interaction ou leurs autres données changent, pas pour un message, une annonce ou une fenêtre
  const context: HandlerContext = {
    game, gameRef, interactionState, localMode, setLocalMode, selection, setSelection, setActionFocus, showMessage, confirm, run, choose,
    closeMobileSheet: () => mobileSheet.setSheet(null),
  };
  const h = useStableHandlers({
    ...turnHandlers(context),
    ...planetHandlers(context),
    ...choiceHandlers(context),
    ...handHandlers(context),
    run,
    choose,
    onUndo,
    onUndoTurn,
    viewPlayer: setViewedPlayerId,
    openSettings: () => setSettingsVisible(true),
    openDocumentation: () => setDocumentation({}),
    openDocumentationAt: (section?: string) => setDocumentation({ section }),
    confirmAction: confirm,
  });

  // --- Fenêtres de l'accueil, avec ou sans partie ---

  const resumeOnline = () => { online.resume().catch((e: Error) => showMessage(e.message)); };
  // Menu principal : la sauvegarde et le chargement portent sur la partie locale
  const settingsModal = (
    <SettingsModal
      visible={settingsVisible}
      setVisible={setSettingsVisible}
      game={session.game}
      historyLog={session.historyLog}
      onLoadGame={(loaded, log) => { tutorial.end(); loadGame(loaded, log); }}
      setToast={setToast}
      showDebug={showDebug}
      setShowDebug={setShowDebug}
      canClose={!!game}
      onOnline={online.available ? () => { if (isOnline) online.leave(); setOnlineVisible(true); } : undefined}
      onResumeOnline={online.available && online.storedSeat && !isOnline ? () => { setOnlineVisible(true); resumeOnline(); } : undefined}
      onLeaveOnline={isOnline ? () => { online.leave(true); setSettingsVisible(true); } : undefined}
      onDocumentation={() => setDocumentation({})}
      onTutorial={tutorialGame.openMenu}
      onStartTutorial={tutorialGame.startFirstChapter}
      isTutorial={tutorialGame.isPrepared}
      contextHelp={tutorialGame.contextHelp}
      onContextHelpChange={tutorialGame.changeContextHelp}
      onReportProblem={() => setReportVisible(true)}
    />
  );
  const onlineModal = <OnlineModal visible online={online} onBack={() => { setOnlineVisible(false); setSettingsVisible(true); }} />;
  const documentationModal = documentation && <DocumentationModal visible onClose={() => setDocumentation(null)} section={documentation.section} />;
  const supportLayer = <SupportLayer displayed={displayed} isTutorial={tutorialGame.isPrepared} visible={reportVisible} setVisible={setReportVisible} />;

  // Pas de partie (ou salon d'une partie en ligne) : seulement l'accueil et ses fenêtres
  if (!game || !realGame) {
    return (
      <div className="seti-root">
        {settingsModal}
        {supportLayer}
        {onlineVisible && <SpaceBackdrop />}
        <TutorialMenuLayer tutorialGame={tutorialGame} />
        <Suspense fallback={null}>
          {onlineVisible && onlineModal}
          {documentationModal}
        </Suspense>
      </div>
    );
  }

  // Tour d'un robot, ou en ligne d'un autre joueur (ou interaction qu'il doit résoudre) : l'écran attend
  const realCurrent = realGame.players[realGame.currentPlayerIndex];
  const isWaiting = !!waitingPlayer || (game.players[game.currentPlayerIndex].type === 'robot' && interactionState.type === 'IDLE');
  const waitingText = waitingPlayer ? `En attente de ${waitingPlayer.name}` : `Tour de ${realCurrent.name}${realCurrent.type === 'robot' ? ' (robot)' : ''}`;
  // Annonce de découverte d'une espèce masquée : sans son nom
  const shownAnnouncement = announcement && mask.species.length > 0 && announcement.key.startsWith('discovery')
    ? { ...announcement, title: 'Espèce Alien découverte' }
    : announcement;

  return (
    <SpeciesMaskContext.Provider value={mask}>
    <div className="seti-root">
      <Announcement announcement={shownAnnouncement} onDone={onAnnouncementDone} />
      {drawing && !settingsVisible && (
        <FirstPlayerDraw players={realGame.players} firstIndex={realGame.firstPlayerIndex} meId={me} onDone={endDrawing} />
      )}
      {isOnline && online.state.status !== 'connected' && (
        <div className="seti-online-banner">
          {online.state.status === 'connecting' ? 'Connexion au serveur perdue, reconnexion…' : 'Déconnecté du serveur.'}
          {/* Reprise automatique abandonnée (2 minutes) : nouvelle tentative à la demande, avec la place gardée */}
          {online.state.status === 'disconnected' && online.storedSeat && <button className="seti-modal-btn" onClick={resumeOnline}>Reconnecter</button>}
          {online.state.status === 'disconnected' && <button className="seti-modal-btn" onClick={() => setSettingsVisible(true)}>Menu</button>}
        </div>
      )}
      {/* Outils de débogage (réglage du menu Paramètres, masqués par défaut ; pas en ligne) */}
      {showDebug && !isOnline && (
        <Suspense fallback={null}>
          <DebugPanel
            game={game}
            setGame={(newGame) => session.replace(newGame, 'DEBUG : partie modifiée', game.players[game.currentPlayerIndex].id)}
            onHistory={showMessage}
            interactionState={interactionState}
            onClose={() => setShowDebug(false)}
          />
        </Suspense>
      )}

      {confirmation && (
        <ConfirmModal message={confirmation.message} onCancel={() => setConfirmation(null)}
          onConfirm={() => { confirmation.onConfirm(); setConfirmation(null); }} />
      )}

      {settingsModal}
      {supportLayer}
      {/* Partie en ligne demandée depuis le menu pendant une partie solo (qui reste reprenable) : sur le fond de l'accueil */}
      {onlineVisible && !isOnline && <><SpaceBackdrop overGame /><Suspense fallback={null}>{onlineModal}</Suspense></>}
      <Suspense fallback={null}>{documentationModal}</Suspense>
      <TutorialMenuLayer tutorialGame={tutorialGame} overGame />

      <Suspense fallback={<p className="seti-game-loading" role="status">Chargement du plateau…</p>}>
        <GameScreen
          game={game}
          realGame={realGame}
          historyLog={historyLog}
          interactionState={interactionState}
          h={h}
          actionFocus={actionFocus}
          viewedPlayerId={viewedPlayerId || me || game.players[game.currentPlayerIndex].id}
          remoteHumanIds={remoteHumanIds}
          undoBlockedReason={undoBlockedReason}
          tutorialGame={tutorialGame}
          hideBubbles={settingsVisible || !!documentation || drawing}
          onCancelTrade={() => setLocalMode(null)}
          mobileSheet={mobileSheet}
          homeVisible={settingsVisible}
          message={toast?.visible ? toast.message : undefined}
          waitingText={isWaiting ? waitingText : undefined}
          turnColor={(waitingPlayer ?? realCurrent).color}
        />
      </Suspense>
    </div>
    </SpeciesMaskContext.Provider>
  );
};
