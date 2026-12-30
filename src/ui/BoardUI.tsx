import React, { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense } from 'react';
import { Game, ActionType, DiskName, SectorNumber, GAME_CONSTANTS, Bonus, Technology, LifeTraceType, InteractionState, GamePhase, SignalType, getInteractionLabel, LifeTraceLocation, GlyphSymbol } from '../core/types';
import { ConfirmModal, MediaOrMoveModal, Observation2Modal, TokenDiscardModal, SignalTokenModal, GlyphGroupModal, OrganelleChoiceModal, AmoebaMarkerModal, SecurityDeactivationModal, FreeActionSymbolModal, SpendCreditsModal, OrbiterToProbeModal, TakeBackMissionModal, DiscardForRevenuesModal, Observation3Modal, Observation4Modal, BonusChoiceModal, EndGameModal, LifeTraceTrackWarning, CentaurienRewardModal, ExertienCardModal, MissionRequirementModal, SpecimenModal } from './modals/GameModals';
import { SolarSystemBoardUI } from './SolarSystemBoardUI';
import { GlyphRewardsContext, glyphRewardsOf } from './glyphRewards';
import { useLocalChoice } from './localChoiceStore';
import { TechnologyBoardUI } from './TechnologyBoardUI';
import { PlayerBoardUI } from './PlayerBoardUI';
import { ActionValidator } from '../engine/ActionValidator';
import { AnalyzeDataAction } from '../actions/AnalyzeDataAction';
import { ProbeSystem } from '../systems/ProbeSystem';
import { CardSystem } from '../systems/CardSystem';
import { AgencySystem } from '../systems/AgencySystem';
import { ResourceSystem } from '../systems/ResourceSystem';
import { ComputerSystem } from '../systems/ComputerSystem';
import { ScanSystem } from '../systems/ScanSystem';
import { SpeciesSystem } from '../systems/SpeciesSystem';
import { Announcement } from './components/Announcement';
import { GameSession } from '../session/GameSession';
import { Choice, Command } from '../session/commands';
import { useAITurn } from './hooks/useAITurn';
import { useAutosave } from './hooks/useAutosave';
import { useGameSession, RobotStep } from './hooks/useGameSession';
import { useOnlineSession } from './hooks/useOnlineSession';
import { useAnnouncements } from './hooks/useAnnouncements';
import { useUndo } from './hooks/useUndo';
import { useStableHandlers } from './hooks/useStableHandlers';
import { SpaceBackdrop } from './components/SpaceBackdrop';
import { FirstPlayerDraw } from './components/FirstPlayerDraw';
import { useDebugSetting } from './hooks/useDebugSetting';
import { PassModal } from './modals/PassModal';
import { DiscardCardIcon, ResourceIcon, ResourceIconKind, SignalGainIcon, SignalIcon } from './components/GameIcons';
import { ReservationIcon } from './components/ObjectiveSymbol';
import { CardPickModal } from './modals/CardPickModal';
import { SetupChoiceModal } from './modals/SetupChoiceModal';
import { AcquireCardModal } from './modals/AcquireCardModal';
import { MOBILE_LAYOUT_QUERY, useMediaQuery } from './hooks/useMediaQuery';
import { setActiveTooltip } from './tooltipStore';
import { TooltipLayer } from './TooltipLayer';
import { ObjectiveBoardUI } from './ObjectiveBoardUI';
import { HistoryBoardUI } from './HistoryBoardUI';
import { CardRowUI } from './CardRowUI';
import { AlienBoardUI } from './AlienBoardUI';
import { SettingsModal } from './modals/SettingsModal';
import { PlanetBoardUI } from './PlanetBoardUI';
import './BoardUI.css';
import { useCloseTooltipOnClick } from './hooks/useCloseTooltipOnClick';
import { useTutorial } from './hooks/useTutorial';
import { useSpeciesUnlock } from './hooks/useSpeciesUnlock';
import { setTutorialFocus } from './tutorialFocus';
import { TutorialOverlay } from './components/TutorialOverlay';
import { TutorialMenu } from './components/TutorialMenu';
import { TUTORIAL_CHAPTERS, chapterById } from '../tutorial/chapters';
import { tutorialCommandBlockReason } from '../tutorial/guidance';
import { prepareChapter } from '../tutorial/prepare';
import { GameSetup } from '../session/GameSetup';
import { readPlayerName } from './playerName';
import { markHintShown, setContextHelp, tutorialProgress } from './tutorialProgress';
import { isChapterUnlocked, NO_SPECIES_MASK, speciesMask } from '../tutorial/unlock';
import { SpeciesMaskContext } from './speciesMask';
import { uniqueId } from '../core/ids';
import { playCardWarning, tripleActionCards } from '../core/expansionCards';
import { CONTEXT_HINTS_TEXT_ID, nextContextHint } from '../tutorial/contextHints';
import { wakeServer } from './serverWake';
import { listErrors } from './errorLog';
import { ErrorNotice } from './components/ErrorNotice';
import { browserEnv, buildBugReport } from './bugReport';
import { readAutosave } from './hooks/useAutosave';
import { BugReportModal } from './modals/BugReportModal';
import { HeaderIcons } from './player/HeaderIcons';
import { MobileBoardSheet, MobilePlayerTabs, MobileSheet } from './player/MobileBoardTabs';
import { useInteractiveTooltip } from './hooks/useInteractiveTooltip';

// Fenêtres chargées à la demande (morceaux séparés du bundle), montées seulement quand elles sont ouvertes
const OnlineModal = lazy(() => import('./modals/OnlineModal').then(m => ({ default: m.OnlineModal })));
const DocumentationModal = lazy(() => import('./modals/DocumentationModal').then(m => ({ default: m.DocumentationModal })));
const DebugPanel = lazy(() => import('./DebugPanel').then(m => ({ default: m.DebugPanel })));

/** Modes propres à l'interface (sélection avant la commande, animation) : la partie n'en sait rien */
type LocalMode = Extract<InteractionState, { type: 'DISCARDING_CARD' | 'TRADING_CARD' | 'ANALYZING' }>;

/** Symbole de la ressource gagnée par un échange de cartes (bouton « Échanger ») */
const TRADE_GAINS: ResourceIconKind[] = ['credit', 'energy', 'card'];
const tradeGainIcon = (targetGain: string) => {
  const kind = TRADE_GAINS.find(k => k === targetGain.toLowerCase());
  // Carte gagnée par l'échange : rangée ou pioche, au choix
  return kind ? <ResourceIcon kind={kind === 'card' ? 'anyCard' : kind} amount={1} size={22} /> : undefined;
};



export const BoardUI: React.FC = () => {
  // La partie et son journal : tout passe par la session (GameSession)
  const session = useGameSession();
  // Partie en ligne : la partie vient du serveur (vue de ce joueur), les commandes y partent
  const online = useOnlineSession({
    onNotifications: messages => showNotifications(messages),
    onError: message => setToast({ message, visible: true }),
  });
  const isOnline = online.active || !!online.game;
  const realGame = isOnline ? online.game : session.game;
  const gameRef = isOnline ? online.gameRef : session.gameRef;
  const historyLog = isOnline ? online.state.entries : session.historyLog;
  /** Joueur de cet écran : sa place en ligne, sinon le joueur humain de la partie locale */
  const me = isOnline ? online.me : session.game?.players.find(p => p.type === 'human')?.id;
  // En ligne, les autres joueurs humains se jouent ailleurs : l'affichage les traite comme des robots
  // (actions désactivées pendant leur tour) ; les vrais types restent dans realGame
  const game = useMemo(() => (realGame && isOnline
    ? { ...realGame, players: realGame.players.map(p => (p.id !== me && p.type === 'human' ? { ...p, type: 'robot' as const } : p)) }
    : realGame), [realGame, isOnline, me]);
  const [onlineVisible, setOnlineVisible] = useState(false);
  // La partie en ligne commence : la fenêtre (salon) se ferme
  const onlineStarted = !!online.game;
  useEffect(() => { if (onlineStarted) setOnlineVisible(false); }, [onlineStarted]);

  // États de l'interface
  const [toast, setToast] = useState<{ message: string; visible: boolean } | null>(null);
  /** Étape d'un choix tenu par l'interface (fenêtre d'une action d'agence) : remplace le message du bandeau */
  const localChoice = useLocalChoice();
  // Zone sous le système solaire où le plateau joueur affiche ses actions et sa main sur mobile
  const [mobileDock, setMobileDock] = useState<HTMLDivElement | null>(null);
  // Mobile : plateau du joueur (Exploration, Observation, Informatique, Missions) ouvert par une languette du système
  // solaire, et la fenêtre où PlayerBoardUI l'affiche ; une case de l'ordinateur à choisir ouvre l'Informatique
  const [mobileSheetChoice, setMobileSheet] = useState<MobileSheet | null>(null);
  const [mobileSheetHost, setMobileSheetHost] = useState<HTMLDivElement | null>(null);
  const showMessage = useCallback((message: string) => setToast({ message, visible: true }), []);
  // Espèces débloquées pour la première fois dans une partie locale : la bande de leur découverte (fin du tour) propose
  // leur chapitre du tutoriel (ouvert par startChapter, défini plus bas)
  const [newChapterSpecies, setNewChapterSpecies] = useState<string[]>([]);
  const openSpeciesChapter = useRef<(species: string) => void>(() => {});
  const chapterOffer = useMemo(() => ({ species: newChapterSpecies, open: (species: string) => openSpeciesChapter.current(species) }), [newChapterSpecies]);
  // Annonces au centre de l'écran (début de tour, découverte d'une espèce, tirage du premier joueur)
  const { announcement, onAnnouncementDone, drawing, endDrawing, showNotifications } = useAnnouncements({ game: realGame, historyLog, me, onMessage: showMessage, chapterOffer });
  const shownDiscoveryRef = useRef<string | undefined>(undefined);
  shownDiscoveryRef.current = announcement?.key.startsWith('discovery') ? announcement.title : undefined;
  const [showDebug, setShowDebug] = useDebugSetting();
  const [localMode, setLocalMode] = useState<LocalMode | null>(null);
  // Cartes sélectionnées pour l'interaction en cours (réservation, défausse pour signaux)
  const [selection, setSelection] = useState<string[]>([]);
  // Action Orbite / Atterrissage / Jouer une carte choisie : planètes ou cartes jouables mises en avant
  const [actionFocus, setActionFocus] = useState<'orbit' | 'land' | 'card' | null>(null);
  const [viewedPlayerId, setViewedPlayerId] = useState<string | null>(null);
  // Infobulle active : hors de l'état de BoardUI (tooltipStore), un survol ne redessine pas tout l'écran
  useCloseTooltipOnClick(() => setActiveTooltip(null));
  const [confirmModalState, setConfirmModalState] = useState<{ visible: boolean; cardId: string | null; message: string; onConfirm?: () => void }>({ visible: false, cardId: null, message: '', onConfirm: undefined });
  const [settingsVisible, setSettingsVisible] = useState(true); // Ouvert au lancement
  const [docVisible, setDocVisible] = useState(false);

  // Interaction affichée : le mode local s'il y en a un, sinon celle de la partie (avec la sélection de cartes en cours).
  // En ligne, celle d'un autre joueur n'est pas affichée (sa vue masquée n'en a pas le détail) : on l'attend
  const interactionOwnerId = game?.interaction ? (game.interaction.playerId ?? game.players[game.currentPlayerIndex].id) : undefined;
  const waitingPlayer = isOnline && interactionOwnerId && interactionOwnerId !== me ? realGame?.players.find(p => p.id === interactionOwnerId) : undefined;
  const sessionInteraction = waitingPlayer ? undefined : game?.interaction;
  const interactionState: InteractionState = useMemo(() => localMode
    ?? (sessionInteraction
      ? ('selectedCards' in sessionInteraction ? { ...sessionInteraction, selectedCards: selection } as InteractionState : sessionInteraction)
      : { type: 'IDLE' }), [localMode, sessionInteraction, selection]);

  // Nouvelle interaction de la partie : sélection remise à zéro
  useEffect(() => { setSelection([]); }, [sessionInteraction]);

  // Ouverture du jeu : réveille le serveur du jeu en ligne (endormi après 15 min sans trafic)
  useEffect(() => { wakeServer(); }, []);

  // Signaler un problème (accueil, message d'erreur)
  const [reportVisible, setReportVisible] = useState(false);

  const focusPlayer = game?.players[game.currentPlayerIndex];
  useEffect(() => {
    // L'action effectuée, une interaction ou un changement de joueur referme la mise en avant
    setActionFocus(null);
  }, [focusPlayer?.id, focusPlayer?.hasPerformedMainAction, interactionState.type]);

  // Message d'aide selon l'interaction en cours
  useEffect(() => {
    if (interactionState.type === 'IDLE') {
      // (tour d'un autre joueur : le message d'attente remplace celui-ci à l'affichage)
      if (game?.players[game.currentPlayerIndex].hasPerformedMainAction) {
        setToast({ message: 'Action faite : action gratuite ou fin du tour.', visible: true });
      } else {
        setToast({ message: 'Choisissez une action principale ou gratuite.', visible: true });
      }
    } else {
      setToast({ message: getInteractionLabel(interactionState), visible: true });
    }
  }, [interactionState, game]);

  // Mise en place : le plateau du joueur humain qui réserve sa carte est affiché
  useEffect(() => {
    if (game?.phase === GamePhase.SETUP && sessionInteraction?.type === 'RESERVING_CARD') {
      setViewedPlayerId(game.players[game.currentPlayerIndex].id);
    }
  }, [game, sessionInteraction]);

  // Joueur qui résout l'interaction en cours : celui qu'elle désigne (gain reçu pendant le tour
  // d'un autre joueur, ex. secteur couvert par un robot), sinon le joueur actif
  const actingPlayer = (g: Game) => g.players.find(p => p.id === interactionState.playerId) ?? g.players[g.currentPlayerIndex];

  // Réservation d'une carte par le joueur humain : fenêtre centrale, comme le choix de fin de manche
  const reservingPlayer = game && interactionState.type === 'RESERVING_CARD' ? actingPlayer(game) : undefined;
  const isReservationModalActive = !!reservingPlayer && reservingPlayer.type === 'human';

  // Tutoriel : chapitre en cours sur la partie locale, étape courante déduite de la partie
  // Ellipse d'un chapitre : la partie avancée remplace la partie affichée, historique gardé et annoté
  const { load: loadSession, historyLog: sessionLog } = session;
  const tutorialEllipsis = useCallback((advanced: Game) => {
    loadSession(advanced, [...sessionLog, { id: uniqueId(), message: '--- Quelques tours plus tard… ---', kind: 'note', playerId: '' }]);
  }, [loadSession, sessionLog]);
  const tutorial = useTutorial(isOnline ? null : session.game, tutorialEllipsis);
  const [tutorialMenuVisible, setTutorialMenuVisible] = useState(false);
  // Étape vue par les plateaux mémoïsés : seules les actions permises clignotent, le panneau décrit s'ouvre
  useEffect(() => {
    setTutorialFocus({ active: !!tutorial.active && (!tutorial.finished || !!tutorial.lockReason), block: tutorial.block, target: tutorial.step?.target, duringChoice: tutorial.duringChoice });
  }, [tutorial.active, tutorial.finished, tutorial.lockReason, tutorial.block, tutorial.step, tutorial.duringChoice]);
  // Mobile : une case de l'ordinateur à choisir (ou l'analyse) garde l'Informatique ouverte sur le système solaire ;
  // une étape du tutoriel qui décrit l'ordinateur ou les missions ouvre ce plateau, une fois le choix en cours terminé
  // (Télescope Lovell : son scan, carte de la rangée puis secteur, se fait sur le système solaire avant le carré)
  const tutorialTarget = tutorial.active && !tutorial.finished ? tutorial.step?.target : undefined;
  const tutorialSheet: MobileSheet | null = (tutorialTarget === 'computer' || tutorialTarget === 'missions') && (interactionState.type === 'IDLE' || tutorial.duringChoice)
    ? tutorialTarget : null;
  const mobileSheetForced = interactionState.type === 'SELECTING_COMPUTER_SLOT' || interactionState.type === 'ANALYZING' || tutorialSheet !== null;
  const mobileSheet: MobileSheet | null = interactionState.type === 'SELECTING_COMPUTER_SLOT' || interactionState.type === 'ANALYZING'
    ? 'computer' : tutorialSheet ?? mobileSheetChoice;
  const [docSection, setDocSection] = useState<string | undefined>(undefined);
  // Conseils en partie (« Première vraie partie ») : une fois chacun, désactivables dans l'accueil
  const [contextHelp, setContextHelpState] = useState(() => tutorialProgress().contextHelp);
  const [hintsShown, setHintsShown] = useState(() => tutorialProgress().hintsShown);
  const changeContextHelp = (enabled: boolean) => setContextHelpState(setContextHelp(enabled).contextHelp);
  const { ensureText } = tutorial;
  useEffect(() => { if (contextHelp) ensureText(); }, [contextHelp, ensureText]);
  /** Chapitre à position préparée en cours : la partie ne se sauvegarde pas */
  const isTutorialGame = !!tutorial.active && tutorial.active.chapter.seed !== undefined;

  // Chapitre « Traces de vie et espèces » : espèce pas encore rencontrée en partie, anonyme à l'écran
  const tutorialActive = tutorial.active;
  const speciesMaskValue = useMemo(
    () => (tutorialActive ? speciesMask(tutorialActive.chapter, tutorialActive.start, tutorial.unlockedSpecies) : NO_SPECIES_MASK),
    [tutorialActive, tutorial.unlockedSpecies],
  );
  // Annonce de découverte d'une espèce masquée : sans son nom
  const shownAnnouncement = announcement && speciesMaskValue.species.length > 0 && announcement.key.startsWith('discovery')
    ? { ...announcement, title: 'Espèce Alien découverte' }
    : announcement;

  // Espèces découvertes en partie (pas dans un chapitre) : leur chapitre du tutoriel et leurs règles se débloquent
  const { refreshProgress: refreshTutorialProgress } = tutorial;
  useSpeciesUnlock(realGame, isTutorialGame, useCallback((species: string[]) => {
    refreshTutorialProgress();
    // Partie locale : la bande de la découverte propose le chapitre ; en ligne (quitter abandonnerait la salle), ou sans
    // bande de découverte affichée pour l'espèce (partie reprise), un message le signale
    if (!isOnline) setNewChapterSpecies(previous => [...previous, ...species.filter(name => !previous.includes(name))]);
    if (isOnline || !species.every(name => name === shownDiscoveryRef.current)) showMessage(`Nouveau chapitre du tutoriel : ${species.join(', ')}`);
  }, [refreshTutorialProgress, showMessage, isOnline]));

  // Sauvegarde automatique à chaque modification de la partie locale (une partie en ligne est gardée par le serveur ;
  // un chapitre du tutoriel n'est jamais sauvegardé et ne remplace pas la partie sauvegardée)
  useAutosave(isTutorialGame ? null : session.game, session.historyLog);



  /**
   * Envoie une commande au nom du joueur qui agit : à la session locale, ou au serveur en ligne (le joueur est alors
   * celui de la place). Se termine quand la partie affichée est à jour ; affiche l'erreur s'il y en a une.
   */
  const run = async (command: Command, playerId?: string): Promise<boolean> => {
    const current = gameRef.current;
    if (!current) return false;
    if (isOnline) {
      const { error } = await online.send(command);
      if (error) setToast({ message: error, visible: true });
      return !error;
    }
    const actor = playerId ?? actingPlayer(current).id;
    // Pendant le tour d'un robot, le plateau reste consultable : un clic ne joue jamais à sa place
    if (current.players.find(p => p.id === actor)?.type === 'robot') {
      setToast({ message: "Ce n'est pas votre tour.", visible: true });
      return false;
    }
    // Tutoriel : chapitre terminé (plus aucune commande), sinon guidage souple (action principale hors sujet refusée)
    const tutorialReason = tutorial.lockReason ?? (current.interaction ? null : tutorialCommandBlockReason(tutorial.step, command));
    if (tutorialReason) {
      setToast({ message: tutorialReason, visible: true });
      return false;
    }
    const result = session.dispatch(actor, command);
    if (result.error) {
      setToast({ message: result.error, visible: true });
      return false;
    }
    showNotifications(result.notifications);
    return true;
  };
  const choose = (choice: Choice) => run({ type: 'CHOOSE', choice });

  const checkDataLimitAndProceed = (potentialDataGain: number, onConfirm: () => void) => {
    if (!game) return;
    const warning = ResourceSystem.lostBonusWarning(game, game.players[game.currentPlayerIndex].id, { data: potentialDataGain });
    if (warning) {
      setConfirmModalState({ visible: true, cardId: null, message: warning, onConfirm });
    } else {
      onConfirm();
    }
  };

  const checkBonusAndConfirm = useCallback((bonus: Bonus, onConfirm: () => void, cardId: string | null = null): boolean => {
    if (!game) return false;
    // Joueur qui reçoit le gain : celui de l'interaction (mission déclenchée hors de son tour…), sinon le joueur actif
    const receiver = game.players.find(p => p.id === interactionState.playerId) ?? game.players[game.currentPlayerIndex];
    const warning = ResourceSystem.lostBonusWarning(game, receiver.id, bonus);
    if (!warning) return false;
    setConfirmModalState({ visible: true, cardId, message: warning, onConfirm });
    return true;
  }, [game, interactionState.playerId]);

  // --- Annulation ---

  const resetInterface = () => {
    setLocalMode(null);
  };
  // Mobile : prise d'une carte de la rangée ou d'une carte Alien dans une fenêtre centrale (AcquireCardModal)
  const isMobile = useMediaQuery(MOBILE_LAYOUT_QUERY);
  const { onUndo, onUndoTurn, undoBlockedReason } = useUndo({
    isOnline, online, session, me,
    onError: showMessage,
    confirm: (message, onConfirm) => setConfirmModalState({ visible: true, cardId: null, message, onConfirm }),
    onDone: resetInterface,
  });

  // --- Robots ---

  // En ligne, les robots jouent sur le serveur
  useAITurn(isOnline ? null : session.game, !!localMode || drawing, (step: RobotStep) => {
    const result = session.applyRobotStep(step);
    if (!result) return;
    if (result.error) {
      console.error('[AI] Étape refusée :', result.error);
      return;
    }
    showNotifications(result.notifications);
    if (step.step.kind === 'END_TURN_DONE') setToast({ message: 'Au tour du joueur suivant…', visible: true });
  });

  // --- Tour ---

  /** Glyphides : déchiffrer un jeton sur le plateau Traduction (action gratuite) */
  const handleDecipher = (symbol: GlyphSymbol, slotIndex: number) => { run({ type: 'DECIPHER_GLYPH', symbol, slotIndex }); };

  /** Commandes de l'agence du joueur (extension) : la session applique la règle */
  // Action gratuite de l'agence : avertissement si un gain connu d'avance serait perdu (déplacement sans sonde…), comme pour une carte
  const handleAgencyCommand = (command: Command) => {
    const execute = () => { run(command); };
    const bonus = command.type === 'AGENCY_ACTION' && game ? AgencySystem.actionPreviewBonus(game, actingPlayer(game)) : undefined;
    if (bonus && checkBonusAndConfirm(bonus, execute)) return;
    execute();
  };

  const handleNextPlayer = async () => {
    if (!game || !GameSession.canEndTurn(game)) {
      setToast({ message: "Terminez d'abord l'action en cours.", visible: true });
      return;
    }
    const before = game.currentPlayerIndex;
    const endTurn = async () => {
      if (await run({ type: 'END_TURN' }) && gameRef.current?.currentPlayerIndex !== before) {
        setToast({ message: 'Au tour du joueur suivant…', visible: true });
      }
    };
    // Objectifs de mission à valider, 2e palier Exertien atteint sans crédit pour y jouer sa carte : confirmation
    const playerId = game.players[before].id;
    const warning = [CardSystem.unclaimedMissionWarning(game, playerId, 'END_TURN'), SpeciesSystem.exertienMilestoneWarning(game, playerId)]
      .filter(Boolean).join('\n\n');
    if (warning) {
      setConfirmModalState({ visible: true, cardId: null, message: warning, onConfirm: () => { endTurn(); } });
      return;
    }
    await endTurn();
  };

  /** Passer : la main est ramenée à 4 cartes ; la carte de fin de manche se choisit ensuite (pile cachée jusque-là) */
  const startPass = (cardsToKeep: string[]) => {
    run({ type: 'PASS', cardsToKeep });
  };

  // --- Sélection de cartes de la main ---

  const toggle = (selected: string[], cardId: string, max: number) =>
    selected.includes(cardId) ? selected.filter(id => id !== cardId) : max === 1 ? [cardId] : selected.length < max ? [...selected, cardId] : selected;

  const handleCardClick = (cardId: string) => {
    if (!game) return;
    if (localMode?.type === 'DISCARDING_CARD') {
      const max = CardSystem.cardsToDiscardAtPass(actingPlayer(game));
      setLocalMode({ ...localMode, selectedCards: toggle(localMode.selectedCards, cardId, Math.max(max, 2)).slice(0, max) });
    } else if (localMode?.type === 'TRADING_CARD') {
      setLocalMode({ ...localMode, selectedCards: toggle(localMode.selectedCards, cardId, Math.max(localMode.count, 2)).slice(0, localMode.count) });
    } else if (interactionState.type === 'RESERVING_CARD' || interactionState.type === 'DISCARDING_FOR_SIGNAL') {
      setSelection(toggle(selection, cardId, interactionState.count));
    }
  };

  // Confirmer la défausse : fin de manche (mode local), ou défausse pour signaux (interaction de la partie)
  const handleConfirmDiscard = () => {
    if (!game) return;
    if (localMode?.type === 'DISCARDING_CARD') {
      const hand = CardSystem.getHandCards(game.players[game.currentPlayerIndex]);
      const cardsToKeep = hand.filter(c => !localMode.selectedCards.includes(c.id)).map(c => c.id);
      setLocalMode(null);
      startPass(cardsToKeep);
    } else if (interactionState.type === 'DISCARDING_FOR_SIGNAL') {
      choose({ kind: 'CARDS', cardIds: selection });
    }
  };

  const handleConfirmReservation = (cardIds?: string[]) => {
    if (interactionState.type !== 'RESERVING_CARD') return;
    const cards = cardIds ?? selection;
    if (cards.length > 0) choose({ kind: 'CARDS', cardIds: cards });
  };

  const handleTradeCardAction = (targetGain?: string) => {
    if (interactionState.type !== 'IDLE' || !targetGain) return;
    setLocalMode({ type: 'TRADING_CARD', count: 2, targetGain, selectedCards: [] });
  };

  const handleConfirmTrade = () => {
    if (localMode?.type !== 'TRADING_CARD') return;
    run({ type: 'TRADE', spend: 'card', gain: localMode.targetGain, cardIds: localMode.selectedCards }).then(done => { if (done) setLocalMode(null); });
  };

  // --- Actions principales ---

  const handleSectorClick = (sectorId: string) => {
    if (!game) return;
    const sector = ScanSystem.getSectorById(game, sectorId);
    if (!sector) return;
    const nextSignal = sector.signals.find(s => !s.marked);

    if (interactionState.type === 'SELECTING_SCAN_SECTOR') {
      const dataGain = nextSignal && nextSignal.type !== SignalType.OTHER && !interactionState.noData ? 1 : 0;
      checkDataLimitAndProceed(dataGain, () => choose({ kind: 'SECTOR', sectorId }));
    } else if (interactionState.type === 'IDLE' && !game.players[game.currentPlayerIndex].hasPerformedMainAction) {
      // Clic direct sur un secteur : raccourci de l'action Scanner
      const dataGain = nextSignal && nextSignal.type !== SignalType.OTHER ? 1 : 0;
      checkDataLimitAndProceed(dataGain, () => run({ type: 'SCAN', sectorId }));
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
        setToast({ message: "Choisissez un emplacement d'orbite.", visible: true });
        break;
      case ActionType.LAND:
        setActionFocus('land');
        setToast({ message: "Choisissez un emplacement d'atterrissage.", visible: true });
        break;
      case ActionType.PLAY_CARD:
        setActionFocus('card');
        setToast({ message: 'Choisissez une carte.', visible: true });
        break;
      case ActionType.RESEARCH_TECH:
        run({ type: 'RESEARCH_TECH' });
        break;
      case ActionType.ANALYZE_DATA: {
        const validation = ActionValidator.validateAction(game, new AnalyzeDataAction(currentPlayer.id));
        if (!validation.valid) {
          setToast({ message: validation.errors[0]?.message || "Analyse impossible", visible: true });
          return;
        }
        // Animation de l'analyse, puis la commande
        setLocalMode({ type: 'ANALYZING' });
        setTimeout(() => {
          setLocalMode(null);
          run({ type: 'ANALYZE' });
        }, 1500);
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
          setConfirmModalState({
            visible: true,
            cardId: null,
            message: `${reminder}Passer définitivement ? Vous ne pourrez plus agir avant la prochaine manche. Vous avez ${handSize} cartes en main : vous devrez en défausser ${toDiscard} pour n'en garder que ${GAME_CONSTANTS.HAND_SIZE_AFTER_PASS}.`,
            onConfirm: () => {
              setLocalMode({ type: 'DISCARDING_CARD', count: toDiscard, selectedCards: [] });
              setToast({ message: `Défaussez jusqu'à ${GAME_CONSTANTS.HAND_SIZE_AFTER_PASS} cartes en main.`, visible: true });
            }
          });
          return;
        }
        setConfirmModalState({
          visible: true,
          cardId: null,
          message: `${reminder}Passer définitivement ? Vous ne pourrez plus agir avant la prochaine manche.`,
          onConfirm: () => startPass(CardSystem.getHandCards(currentPlayer).map(c => c.id)),
        });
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
      setConfirmModalState({ visible: true, cardId, message: useless, onConfirm: () => handlePlayCardRequest(cardId, true) });
      return;
    }
    if (!force && checkBonusAndConfirm(CardSystem.previewImmediateBonuses(card), () => handlePlayCardRequest(cardId, true), cardId)) return;
    run({ type: 'PLAY_CARD', cardId });
  };

  // --- Planètes et sondes ---

  /** Orbite ou atterrissage : retrait (cartes 15, 84), placement bonus, ou action principale */
  const handlePlanetPlacement = (kind: 'orbit' | 'land', planetId: string, slotIndex?: number) => {
    if (!game) return;
    if (interactionState.type === (kind === 'orbit' ? 'REMOVING_ORBITER' : 'REMOVING_LANDER')) {
      choose({ kind: 'PLANET', planetId, slotIndex });
      return;
    }
    if (!ProbeSystem.findProbeAtPlanet(game, actingPlayer(game).id, planetId)) return;

    const execute = async () => {
      const bonusPlacement = interactionState.type === (kind === 'orbit' ? 'ORBITING_PROBE' : 'LANDING_PROBE');
      const done = await (bonusPlacement
        ? choose({ kind: 'PLANET', planetId, slotIndex })
        : run(kind === 'orbit' ? { type: 'ORBIT', planetId } : { type: 'LAND', planetId, slotIndex }));
      if (done && !gameRef.current?.interaction) {
        setToast({ message: kind === 'orbit' ? 'Sonde mise en orbite' : 'Atterrissage réussi', visible: true });
      }
    };

    // Avertissement si le bonus de l'emplacement serait perdu (atterrissage sans case choisie : celle que prendra la sonde)
    const bonus = ProbeSystem.getSlotBonus(game, planetId, kind, slotIndex);
    if (bonus && checkBonusAndConfirm(bonus, execute)) return;
    execute();
  };
  const handleOrbit = (planetId: string, slotIndex?: number) => handlePlanetPlacement('orbit', planetId, slotIndex);
  const handleLand = (planetId: string, slotIndex?: number) => handlePlanetPlacement('land', planetId, slotIndex);

  const handlePlanetClick = (planetId: string) => {
    if (interactionState.type === 'REMOVING_ORBITER') handleOrbit(planetId);
    else if (interactionState.type === 'REMOVING_LANDER') handleLand(planetId);
    else if (planetId === 'earth') run({ type: 'LAUNCH_PROBE' });
  };

  const handleMascamiteClick = (planetId: string, tokenIndex: number) => {
    if (interactionState.type !== 'COLLECTING_SPECIMEN' && interactionState.type !== 'CONSULTING_SPECIMEN') return;
    choose({ kind: 'SPECIMEN', planetId, tokenIndex });
  };

  /** Déplacement d'une sonde case par case (déplacements gratuits d'abord, puis énergie), animé */
  const handleProbeMove = async (probeId: string, path: string[]) => {
    for (let i = 1; i < path.length; i++) {
      const cellKey = path[i];
      if (!(await run({ type: 'MOVE_PROBE', probeId, disk: cellKey[0] as DiskName, sector: parseInt(cellKey.substring(1)) as SectorNumber }))) break;
      // Carte 19 : le choix Média / déplacement interrompt le chemin
      if (gameRef.current?.interaction?.type === 'CHOOSING_MEDIA_OR_MOVE') {
        if (i < path.length - 1) setToast({ message: "Déplacement interrompu. Choisissez un bonus.", visible: true });
        return;
      }
      await new Promise(resolve => setTimeout(resolve, 300));
    }
    const moving = gameRef.current?.interaction;
    if (moving?.type === 'MOVING_PROBE') {
      setToast({ message: `${moving.count} déplacement${moving.count > 1 ? 's' : ''} gratuit${moving.count > 1 ? 's' : ''} : choisissez une sonde.`, visible: true });
    }
  };

  const handleBackgroundClick = () => {
    setActionFocus(null);
    if (interactionState.type !== 'MOVING_PROBE') return;
    // Un clic à côté est vite arrivé (zoom, déplacement du plateau) : l'abandon se confirme
    const count = interactionState.count;
    setConfirmModalState({
      visible: true, cardId: null,
      message: `Abandonner ${count > 1 ? `vos ${count} déplacements gratuits` : 'votre déplacement gratuit'} ?`,
      onConfirm: () => { run({ type: 'SKIP' }); },
    });
  };

  // --- Cartes, technologies, objectifs ---

  const handleCardRowClick = (cardId?: string) => { // cardId absent : la pioche
    if (interactionState.type === 'SELECTING_SCAN_CARD') {
      if (cardId) choose({ kind: 'CARD', cardId });
    } else if (interactionState.type === 'ACQUIRING_CARD') {
      const pick = () => { choose({ kind: 'CARD', cardId }); };
      // Carte révélée dont on gagne l'action gratuite (donnée, média…) : avertissement si le gain serait perdu
      const card = interactionState.triggerFreeAction && cardId ? game?.decks.cardRow.find(c => c.id === cardId) : undefined;
      const gain = card ? CardSystem.freeActionGain(card.freeAction) : undefined;
      if (gain && checkBonusAndConfirm(gain, pick)) return;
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
    if (bonus && checkBonusAndConfirm(bonus, place)) return;
    place();
  };

  const handleSpeciesCardClick = (speciesId: string, cardId: string) => {
    if (interactionState.type === 'ACQUIRING_ALIEN_CARD' && interactionState.speciesId === speciesId) choose({ kind: 'ALIEN_CARD', cardId });
  };

  const handleCentaurienRewardClick = (tokenIndex: number) => {
    if (interactionState.type !== 'CHOOSING_CENTAURIEN_REWARD' || !game) return;
    const claim = () => { choose({ kind: 'CENTAURIEN', tokenIndex }); };
    const bonus = SpeciesSystem.centaurienRewardBonus(game, tokenIndex);
    if (bonus && checkBonusAndConfirm(bonus, claim)) return;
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
    const bonus = CardSystem.missionRequirementBonus(game, actingPlayer(game).id, missionId, requirementId);
    if (bonus && checkBonusAndConfirm(bonus, onConfirm)) return;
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

  // --- Actions gratuites ---

  const handleDiscardCardAction = (cardId: string) => {
    if (interactionState.type !== 'IDLE' || !game) return;
    const discard = () => run({ type: 'DISCARD_FOR_FREE_ACTION', cardId });
    // Carte Glyphides : un symbole non déchiffré ne rapporte rien, la défausse demande confirmation
    const card = game.players[game.currentPlayerIndex].cards.find(c => c.id === cardId);
    const gain = card ? CardSystem.freeActionGain(card.freeAction) : undefined;
    if (!gain?.glyph || !checkBonusAndConfirm(gain, discard, cardId)) discard();
  };

  const handleBuyCardAction = () => {
    if (interactionState.type === 'IDLE') run({ type: 'BUY_CARD' });
  };

  const handleDirectTrade = (spend: string, gain: string) => {
    if (interactionState.type === 'IDLE') run({ type: 'TRADE', spend, gain });
  };

  const handleTransferData = (slotId: string) => {
    if (interactionState.type === 'IDLE') run({ type: 'TRANSFER_DATA', slotId });
  };

  const handleMissionClick = (missionId: string, requirementId: string) => {
    confirmMissionReward(missionId, requirementId, () => {
      // Mobile : le plateau Missions se referme pour laisser la place au choix qui suit la récompense (déplacement, carte…)
      setMobileSheet(null);
      run({ type: 'CLAIM_MISSION', missionId, requirementId });
    });
  };

  // Partie chargée ou nouvelle partie (locale : on quitte la partie en ligne, qui reste reprenable)
  const handleLoadGame = (loaded: Game, log = historyLog.slice(0, 0)) => {
    if (isOnline) online.leave();
    setOnlineVisible(false);
    resetInterface();
    showNotifications(session.load(loaded, log).notifications);
  };

  // --- Tutoriel ---

  /** Démarre un chapitre : position préparée (jamais sauvegardée), ou vraie partie contre un robot Débutant */
  // Chapitre de l'espèce proposé par la bande de sa découverte : la partie en cours reste sauvegardée (« Continuer »)
  openSpeciesChapter.current = (species: string) => {
    const chapter = TUTORIAL_CHAPTERS.find(c => c.species === species);
    setNewChapterSpecies(previous => previous.filter(name => name !== species));
    if (chapter) void startChapter(chapter.id);
  };

  const startChapter = async (chapterId: string) => {
    const chapter = chapterById(chapterId);
    if (!chapter || !isChapterUnlocked(chapter, tutorialProgress().species)) return;
    setTutorialMenuVisible(false);
    setSettingsVisible(false);
    const name = readPlayerName() || 'Vous';
    try {
      if (chapter.seed !== undefined) {
        const prepared = await prepareChapter(chapter, name, { unlockedSpecies: tutorialProgress().species });
        handleLoadGame(prepared.game, prepared.entries);
        tutorial.begin(chapter, session.gameRef.current ?? prepared.game, prepared.humanId);
      } else {
        // « Première vraie partie » : partie normale (sauvegardée), avec l'aide au contexte
        const { game: created, entries } = await GameSetup.newGame(
          [{ name, type: 'human' }, { name: 'HAL 9000', type: 'robot', aiDifficulty: 'EASY' }], { firstPlayer: 'random' });
        changeContextHelp(true);
        handleLoadGame(created, entries);
        const loaded = session.gameRef.current ?? created;
        tutorial.begin(chapter, loaded, loaded.players[0].id);
      }
    } catch (error) {
      console.error(error);
      setToast({ message: 'Impossible de préparer ce chapitre du tutoriel.', visible: true });
    }
  };

  /** Quitte le chapitre : un chapitre préparé disparaît (la partie sauvegardée reste intacte) */
  const leaveTutorial = (openMenu: boolean) => {
    const prepared = isTutorialGame;
    tutorial.end();
    if (prepared) {
      session.clear();
      resetInterface();
    }
    tutorial.refreshProgress();
    if (openMenu) {
      tutorial.ensureText();
      setTutorialMenuVisible(true);
    } else if (prepared) {
      setSettingsVisible(true);
    }
  };

  const openTutorialMenu = () => {
    tutorial.ensureText();
    tutorial.refreshProgress();
    setTutorialMenuVisible(true);
  };

  const resumeOnline = () => {
    setOnlineVisible(true);
    online.resume().catch((e: Error) => setToast({ message: e.message, visible: true }));
  };

  // Menu principal : la sauvegarde et le chargement portent sur la partie locale
  const settingsModal = (
    <SettingsModal
      visible={settingsVisible}
      setVisible={setSettingsVisible}
      game={session.game}
      historyLog={session.historyLog}
      onLoadGame={(loaded, log) => { tutorial.end(); handleLoadGame(loaded, log); }}
      setToast={setToast}
      showDebug={showDebug}
      setShowDebug={setShowDebug}
      canClose={!!game}
      onOnline={online.available ? () => { if (isOnline) online.leave(); setOnlineVisible(true); } : undefined}
      onResumeOnline={online.available && online.storedSeat && !isOnline ? resumeOnline : undefined}
      onLeaveOnline={isOnline ? () => { online.leave(true); setSettingsVisible(true); } : undefined}
      onDocumentation={() => { setDocSection(undefined); setDocVisible(true); }}
      onTutorial={openTutorialMenu}
      onStartTutorial={() => startChapter(TUTORIAL_CHAPTERS[0].id)}
      isTutorial={isTutorialGame}
      contextHelp={contextHelp}
      onContextHelpChange={changeContextHelp}
      onReportProblem={() => setReportVisible(true)}
    />
  );

  // Menu des chapitres (accueil, fin d'un chapitre)
  const tutorialMenu = tutorialMenuVisible && (
    <TutorialMenu chapters={TUTORIAL_CHAPTERS} text={tutorial.text} done={tutorial.done} unlockedSpecies={tutorial.unlockedSpecies} onStart={startChapter}
      onClose={() => { setTutorialMenuVisible(false); setSettingsVisible(true); }} />
  );

  // Infobulles des icônes du haut (mobile : à droite du toast)
  const headerTooltip = useInteractiveTooltip(setActiveTooltip);

  // Si le jeu n'est pas initialisé (ou dans le salon d'une partie en ligne), afficher uniquement les modales de démarrage
  // Handlers stables (même identité à chaque rendu) : les plateaux mémoïsés ne se redessinent que si la partie,
  // l'interaction ou leurs autres données changent, pas pour un message, une annonce ou une fenêtre
  const h = useStableHandlers({
    handleAction,
    handleAgencyCommand,
    handleDecipher,
    handleBackgroundClick,
    handleBuyCardAction,
    handleCardClick,
    handleCardRowClick,
    handleCentaurienRewardClick,
    handleComputerColumnSelect,
    handleConfirmDiscard,
    handleConfirmTrade,
    handleDirectTrade,
    handleDiscardCardAction,
    handleExertienCardChoice,
    handleLand,
    handleMascamiteClick,
    handleMenuChoice,
    handleMissionClick,
    handleMissionRequirementChoice,
    handleNextPlayer,
    handleObjectiveClick,
    handleOrbit,
    handlePlaceLifeTrace,
    handlePlanetClick,
    handlePlayCardRequest,
    handleProbeMove,
    handleSectorClick,
    handleSpeciesCardClick,
    handleTechClick,
    handleTradeCardAction,
    handleTransferData,
    onUndo,
    onUndoTurn,
    viewPlayer: setViewedPlayerId,
    openSettings: () => setSettingsVisible(true),
    openDocumentation: () => setDocVisible(true),
    openDocumentationAt: (section: string) => { setDocSection(section); setDocVisible(true); },
    confirmAction: (message: string, onConfirm: () => void) => setConfirmModalState({ visible: true, cardId: null, message, onConfirm }),
  });
  // Joueurs humains d'autres écrans (en ligne) : liste gardée tant que la partie ne change pas (plateau mémoïsé)
  const remoteHumanIds = useMemo(
    () => (isOnline && realGame ? realGame.players.filter(p => p.type === 'human' && p.id !== me).map(p => p.id) : undefined),
    [isOnline, realGame, me],
  );

  // Signaler un problème : rapport construit au téléchargement (partie affichée, sinon autosauvegarde)
  const buildReport = (comment: string) => {
    const seat = online.state.seat;
    return buildBugReport({
      comment,
      mode: isOnline ? 'online' : isTutorialGame ? 'tutorial' : session.game ? 'solo' : 'none',
      game: isOnline ? null : session.game,
      historyLog: session.historyLog,
      autosave: isOnline || session.game ? null : readAutosave(),
      // Code et joueur seulement : le jeton de la place n'est jamais recopié
      online: isOnline && seat ? { code: seat.code, playerId: seat.playerId, game: online.game, entries: online.state.entries } : undefined,
      errors: listErrors(),
      env: browserEnv(),
    });
  };
  const supportUi = (
    <>
      {/* Erreur hors de l'affichage : message discret qui propose de signaler le problème */}
      <ErrorNotice hidden={reportVisible} onReport={() => setReportVisible(true)} />
      {reportVisible && <BugReportModal buildReport={buildReport} onClose={() => setReportVisible(false)} />}
    </>
  );

  if (!game) {
    return (
      <div className="seti-root">
        {settingsModal}
      {supportUi}
        {supportUi}
        {onlineVisible && <SpaceBackdrop />}
        {tutorialMenu && <><SpaceBackdrop />{tutorialMenu}</>}
        <Suspense fallback={null}>
          {onlineVisible && <OnlineModal visible online={online} onBack={() => { setOnlineVisible(false); setSettingsVisible(true); }} />}
          {docVisible && <DocumentationModal visible onClose={() => setDocVisible(false)} />}
        </Suspense>
      </div>
    );
  }

  const currentPlayer = game.players[game.currentPlayerIndex];
  // Conseil en partie à montrer (partie locale hors chapitre préparé, conseils activés)
  const contextHint = !isOnline && contextHelp && !isTutorialGame && me && tutorial.text ? nextContextHint(game, me, hintsShown) : null;
  const currentPlayerIdToDisplay = viewedPlayerId || me || currentPlayer.id;
  const viewedPlayerColor = game.players.find(p => p.id === currentPlayerIdToDisplay)?.color;
  // Tour d'un robot, ou en ligne d'un autre joueur (ou interaction qu'il doit résoudre) : l'écran attend
  const realCurrent = realGame!.players[realGame!.currentPlayerIndex];
  const waitingText = waitingPlayer
    ? `En attente de ${waitingPlayer.name}`
    : realCurrent.type === 'robot' ? `Tour de ${realCurrent.name} (robot)` : `Tour de ${realCurrent.name}`;
  // Couleur du joueur qui a la main (joueur en cours, ou celui qui doit résoudre l'interaction) : contour des plateaux et toast
  const turnColor = (waitingPlayer ?? realCurrent).color;
  const isWaiting = (currentPlayer.type === 'robot' && interactionState.type === 'IDLE') || !!waitingPlayer;


  return (
    <SpeciesMaskContext.Provider value={speciesMaskValue}>
    <GlyphRewardsContext.Provider value={glyphRewardsOf(game)}>
    <div className="seti-root">
      <Announcement announcement={shownAnnouncement} onDone={onAnnouncementDone} />
      {drawing && !settingsVisible && (
        <FirstPlayerDraw players={realGame!.players} firstIndex={realGame!.firstPlayerIndex} meId={me} onDone={endDrawing} />
      )}
      {isOnline && online.state.status !== 'connected' && (
        <div className="seti-online-banner">
          {online.state.status === 'connecting' ? 'Connexion au serveur perdue, reconnexion…' : 'Déconnecté du serveur.'}
          {/* Reprise automatique abandonnée (2 minutes) : nouvelle tentative à la demande, avec la place gardée */}
          {online.state.status === 'disconnected' && online.storedSeat && (
            <button className="seti-modal-btn" onClick={() => online.resume().catch((e: Error) => setToast({ message: e.message, visible: true }))}>Reconnecter</button>
          )}
          {online.state.status === 'disconnected' && <button className="seti-modal-btn" onClick={() => setSettingsVisible(true)}>Menu</button>}
        </div>
      )}
      {/* Outils de débogage (réglage du menu Paramètres, masqués par défaut ; pas en ligne) */}
      {showDebug && !isOnline && (
        <Suspense fallback={null}>
          <DebugPanel
            game={game}
            setGame={(newGame) => session.replace(newGame, 'DEBUG : partie modifiée', currentPlayer.id)}
            onHistory={(message) => setToast({ message, visible: true })}
            interactionState={interactionState}
            onClose={() => setShowDebug(false)}
          />
        </Suspense>
      )}

      <TooltipLayer />

      {/* Carte de fin de manche, découverte et choisie une fois passé */}
      {interactionState.type === 'CHOOSING_ROUND_CARD' && actingPlayer(game).type === 'human' && (
        <PassModal
          visible
          cards={game.decks.roundDecks[interactionState.round] || []}
          onConfirm={(cardId) => choose({ kind: 'CARD', cardId })}
          currentRound={interactionState.round}
          confirmLabel="Choisir"
          confirmIcon={<ResourceIcon kind="anyCard" amount={1} size={22} />}
        />
      )}

      {/* Modale de réservation de carte (mise en place et bonus de réservation) */}
      {isReservationModalActive && interactionState.type === 'RESERVING_CARD' && (
        <PassModal
          visible
          cards={CardSystem.getHandCards(reservingPlayer!)}
          onConfirm={(selectedCardId) => handleConfirmReservation([selectedCardId])}
          currentRound={game.currentRound}
          title={`Réservez une carte${interactionState.count > 1 ? ` (${interactionState.count} réservations restantes)` : ''}`}
          subtitle="La carte réservée est glissée sous votre plateau : vous gagnez aussitôt son revenu, puis à chaque manche."
          confirmLabel="Réserver"
          confirmIcon={<ReservationIcon size={20} />}
          highlightedAttribute="revenue"
        />
      )}

      {/* ET.15 : une des cartes piochées défaussée pour son action gratuite, puis une autre pour son revenu */}
      {interactionState.type === 'DISCARDING_DRAWN_CARD' && actingPlayer(game).type === 'human' && (
        <PassModal
          visible
          cards={actingPlayer(game).cards.filter(c => interactionState.cardIds.includes(c.id))}
          onConfirm={(cardId) => choose({ kind: 'CARD', cardId })}
          currentRound={game.currentRound}
          title={interactionState.step === 'FREE_ACTION' ? 'Défaussez une carte pour son action gratuite' : 'Défaussez une carte pour son revenu'}
          subtitle={interactionState.step === 'FREE_ACTION'
            ? "Vie Quotidienne : vous gagnez l'action gratuite indiquée dans le coin de la carte."
            : 'Vie Quotidienne : vous gagnez 1 ressource du type de son revenu.'}
          confirmLabel="Défausser"
          confirmIcon={<DiscardCardIcon size={20} />}
          highlightedAttribute={interactionState.step === 'FREE_ACTION' ? 'freeAction' : 'revenue'}
        />
      )}

      {/* Défausse de fin de manche (garder 4 cartes) : action gratuite en surbrillance */}
      {interactionState.type === 'DISCARDING_CARD' && actingPlayer(game).type === 'human' && (() => {
        const hand = CardSystem.getHandCards(actingPlayer(game));
        const toDiscard = CardSystem.cardsToDiscardAtPass(actingPlayer(game));
        return (
          <CardPickModal
            title={`Défaussez ${toDiscard} carte${toDiscard > 1 ? 's' : ''}`}
            subtitle={`Vous ne gardez que ${GAME_CONSTANTS.HAND_SIZE_AFTER_PASS} cartes en main pour la manche suivante.`}
            cards={hand}
            selectedIds={interactionState.selectedCards}
            onToggle={h.handleCardClick}
            highlightedAttribute="freeAction"
            status={`Sélectionnées : ${interactionState.selectedCards.length} / ${toDiscard}`}
            confirmLabel="Défausser"
            confirmIcon={<DiscardCardIcon size={20} />}
            canConfirm={interactionState.selectedCards.length === toDiscard}
            onConfirm={h.handleConfirmDiscard}
          />
        );
      })()}

      {/* Échange de 2 cartes de la main contre une ressource */}
      {interactionState.type === 'TRADING_CARD' && actingPlayer(game).type === 'human' && (
        <CardPickModal
          title={`Échangez ${interactionState.count} cartes contre ${ResourceSystem.formatResource(1, interactionState.targetGain)}`}
          subtitle="Les cartes échangées sont défaussées."
          cards={CardSystem.getHandCards(actingPlayer(game))}
          selectedIds={interactionState.selectedCards}
          onToggle={h.handleCardClick}
          highlightedAttribute="freeAction"
          status={`Sélectionnées : ${interactionState.selectedCards.length} / ${interactionState.count}`}
          confirmLabel="Échanger"
          confirmIcon={tradeGainIcon(interactionState.targetGain)}
          canConfirm={interactionState.selectedCards.length === interactionState.count}
          onConfirm={h.handleConfirmTrade}
          onCancel={() => setLocalMode(null)}
        />
      )}

      {/* Défausse pour marquer des signaux : signal en surbrillance */}
      {interactionState.type === 'DISCARDING_FOR_SIGNAL' && actingPlayer(game).type === 'human' && (
        <CardPickModal
          title={`Défaussez jusqu'à ${interactionState.count} carte${interactionState.count > 1 ? 's' : ''}`}
          subtitle="Chaque carte défaussée marque un signal dans un secteur de sa couleur."
          cards={CardSystem.getHandCards(actingPlayer(game))}
          selectedIds={interactionState.selectedCards}
          onToggle={h.handleCardClick}
          highlightedAttribute="scan"
          status={`Sélectionnées : ${interactionState.selectedCards.length} / ${interactionState.count}`}
          confirmLabel="Défausser"
          confirmIcon={<SignalGainIcon badge="discard" size={22} />}
          refuseLabel="Ne pas défausser"
          canConfirm
          onConfirm={h.handleConfirmDiscard}
        />
      )}

      {/* Modale de choix Média ou Déplacement (Carte 19) */}
      {interactionState.type === 'CHOOSING_MEDIA_OR_MOVE' && (
        <MediaOrMoveModal onChoice={(choice: 'MEDIA' | 'MOVE') => choose({ kind: 'MEDIA_OR_MOVE', choice })} />
      )}

      {/* Mise en place de l'extension : agence et cartes Démarrage rapide (choix secret, en même temps que les autres) */}
      {game.phase === GamePhase.SETUP && (() => {
        const chooser = game.players.find(p => p.type === 'human' && p.setupOffer && !p.setupOffer.chosen);
        return chooser && (
          // Au nom du joueur qui choisit, même quand un robot a la main (premier joueur) : tous choisissent en même temps
          <SetupChoiceModal game={game} player={chooser} onConfirm={(agencyId, quickStartIds) => run({ type: 'SETUP_CHOICE', agencyId, quickStartIds }, chooser.id)} />
        );
      })()}

      {/* Arkhos : désactivation d'une carte Sécurité après un emplacement excédentaire */}
      {interactionState.type === 'DEACTIVATING_SECURITY' && (
        <SecurityDeactivationModal game={game} interaction={interactionState} onChoice={accepted => accepted ? choose({ kind: 'ACCEPT', accepted: true }) : run({ type: 'SKIP' })} />
      )}

      {/* Cartes de l'extension : choix des cartes 2, 17, 19, 20, 28, 29 */}
      {actingPlayer(game).type === 'human' && (() => {
        const playerId = actingPlayer(game).id;
        switch (interactionState.type) {
          case 'CHOOSING_FREE_ACTION_SYMBOL': return <FreeActionSymbolModal game={game} playerId={playerId} onChoice={index => choose({ kind: 'MENU', index })} />;
          case 'SPENDING_CREDITS': return <SpendCreditsModal game={game} playerId={playerId} interaction={interactionState} onChoice={index => choose({ kind: 'MENU', index })} />;
          case 'ORBITER_TO_PROBE': return <OrbiterToProbeModal game={game} playerId={playerId} onChoice={planetId => choose({ kind: 'PLANET', planetId })} />;
          case 'TAKING_BACK_MISSION': return <TakeBackMissionModal game={game} playerId={playerId} interaction={interactionState} onChoice={missionId => choose({ kind: 'MISSION', missionId })} onSkip={() => run({ type: 'SKIP' })} />;
          case 'DISCARDING_FOR_REVENUES': return <DiscardForRevenuesModal cards={CardSystem.getHandCards(actingPlayer(game))} onConfirm={cardIds => choose({ kind: 'CARDS', cardIds })} />;
          case 'DISCARDING_FOR_TRIPLE_ACTION': return (
            <PassModal
              visible
              cards={tripleActionCards(actingPlayer(game))}
              onConfirm={cardId => choose({ kind: 'CARD', cardId })}
              currentRound={game.currentRound}
              title="Mission Accomplie"
              subtitle={`Défaussez une carte (non extraterrestre) de votre main : vous gagnez ${interactionState.times} fois son action gratuite.`}
              confirmLabel="Défausser"
              confirmIcon={<DiscardCardIcon size={20} />}
              highlightedAttribute="freeAction"
              onRefuse={() => run({ type: 'SKIP' })}
              refuseLabel="Ne rien défausser"
            />
          );
          default: return null;
        }
      })()}

      {/* Amibe (ET.74) : marqueur à retirer des pistes de l'Amibe */}
      {interactionState.type === 'REMOVING_AMOEBA_MARKER' && (
        <AmoebaMarkerModal game={game} interaction={interactionState} onChoice={index => choose({ kind: 'MENU', index })} />
      )}

      {/* Amibe : choix de l'organite d'un symbole Amibe de carte */}
      {interactionState.type === 'CHOOSING_ORGANELLE' && (
        <OrganelleChoiceModal game={game} interaction={interactionState} onChoice={index => choose({ kind: 'MENU', index })} />
      )}

      {/* Carte Glyphides : choix d'un groupe de symboles */}
      {interactionState.type === 'CHOOSING_GLYPH_GROUP' && (
        <GlyphGroupModal game={game} interaction={interactionState} onChoice={index => choose({ kind: 'MENU', index })} />
      )}

      {/* Jeton Signal pendant l'action Scanner (extension) : une carte de plus de la rangée */}
      {interactionState.type === 'USING_SIGNAL_TOKEN' && (
        <SignalTokenModal game={game} tokens={currentPlayer.signalTokens} onCard={cardId => choose({ kind: 'CARD', cardId })} onSkip={() => run({ type: 'SKIP' })} />
      )}

      {/* Défausse de Token pour le gain d'une carte (ET.24, ET.25, ET.28) */}
      {interactionState.type === 'DISCARDING_TOKEN' && (
        <TokenDiscardModal interaction={interactionState} tokens={currentPlayer.tokens || 0} onChoice={(accepted: boolean) => choose({ kind: 'ACCEPT', accepted })} />
      )}

      {/* Modale pour Observation 2 (Scanner un secteur) */}
      {interactionState.type === 'CHOOSING_OBS2_ACTION' && (
        <Observation2Modal onChoice={(accepted: boolean) => choose({ kind: 'ACCEPT', accepted })} reason={ScanSystem.observationAvailability(game, actingPlayer(game).id).obs2} />
      )}

      {/* Modale pour Observation 3 (Scanner un secteur) */}
      {interactionState.type === 'CHOOSING_OBS3_ACTION' && (
        <Observation3Modal onChoice={(accepted: boolean) => choose({ kind: 'ACCEPT', accepted })} reason={ScanSystem.observationAvailability(game, actingPlayer(game).id).obs3} />
      )}

      {/* Modale pour Observation 4 (Scanner un secteur) */}
      {interactionState.type === 'CHOOSING_OBS4_ACTION' && (() => {
        const available = ScanSystem.observationAvailability(game, actingPlayer(game).id);
        return (
          <Observation4Modal onChoice={(choice: 'PROBE' | 'MOVE') => choose({ kind: 'OBS4', choice })} onRefuse={() => run({ type: 'SKIP' })}
            probeReason={available.obs4Probe} moveReason={available.obs4Move} />
        );
      })()}

      {/* Trace de vie : la piste des espèces découvertes ne peut pas la recevoir, il reste les triangles */}
      <LifeTraceTrackWarning game={game} interactionState={interactionState} />

      {/* Menu de choix des bonus interactifs */}
      <BonusChoiceModal
        interactionState={interactionState}
        onChoice={h.handleMenuChoice}
        onFinish={() => run({ type: 'SKIP' })}
        unavailable={state => ScanSystem.observationUnavailable(game, actingPlayer(game).id, state)}
      />


      {/* Modal pour récompense Centaurienne */}
      <CentaurienRewardModal
        game={game}
        interactionState={interactionState}
        onChoice={h.handleCentaurienRewardClick}
      />

      {/* Modal pour palier Exertien */}
      <ExertienCardModal
        game={game}
        interactionState={interactionState}
        onChoice={h.handleExertienCardChoice}
      />

      {/* Spécimen Mascamite à prélever ou à étudier */}
      <SpecimenModal
        game={game}
        interactionState={interactionState}
        onChoice={h.handleMascamiteClick}
      />

      {/* Mobile : carte à prendre dans la rangée principale ou sa pioche */}
      {isMobile && interactionState.type === 'ACQUIRING_CARD' && actingPlayer(game).type === 'human' && (
        <AcquireCardModal
          title={`Prenez ${interactionState.count > 1 ? `${interactionState.count} cartes` : 'une carte'}`}
          subtitle="Une carte de la rangée principale ou la première de la pioche."
          cards={game.decks.cardRow}
          deckCount={game.decks.cards.length}
          highlightedAttribute={interactionState.triggerFreeAction ? 'freeAction' : 'scan'}
          onConfirm={h.handleCardRowClick}
        />
      )}

      {/* Mobile : carte de la rangée dont le secteur reçoit un signal (scan, bonus de signal de la rangée) */}
      {isMobile && interactionState.type === 'SELECTING_SCAN_CARD' && actingPlayer(game).type === 'human' && (
        <AcquireCardModal
          title="Signal d'une carte de la rangée"
          subtitle="La carte est défaussée et le secteur de sa couleur reçoit le signal."
          cards={game.decks.cardRow}
          highlightedAttribute="scan"
          confirmLabel="Marquer"
          confirmIcon={<SignalIcon badge="card" size={22} />}
          onConfirm={h.handleCardRowClick}
        />
      )}

      {/* Mobile : carte Alien à prendre dans la rangée de l'espèce ou sa pioche */}
      {isMobile && interactionState.type === 'ACQUIRING_ALIEN_CARD' && actingPlayer(game).type === 'human' && (() => {
        const species = game.species.find(s => s.id === interactionState.speciesId);
        if (!species) return null;
        // Tutoriel : l'espèce masquée n'est pas nommée
        const masked = speciesMaskValue.species.includes(species.name);
        return (
          <AcquireCardModal
            title={`Prenez ${interactionState.count > 1 ? `${interactionState.count} cartes` : 'une carte'} ${masked ? 'Alien' : species.name}`}
            subtitle="Une carte face visible de l'espèce ou la première de sa pioche."
            cards={species.cardRow ?? []}
            deckCount={species.cards.length}
            species={masked ? undefined : species.name}
            onConfirm={cardId => h.handleSpeciesCardClick(species.id, cardId ?? 'deck')}
          />
        );
      })()}

      {/* Modal pour une mission déclenchée hors de son tour */}
      <MissionRequirementModal
        game={game}
        interactionState={interactionState}
        onChoice={h.handleMissionRequirementChoice}
      />

      {/* Modale de confirmation */}
      <ConfirmModal
        visible={confirmModalState.visible}
        message={confirmModalState.message}
        onCancel={() => setConfirmModalState({ visible: false, cardId: null, message: '', onConfirm: undefined })}
        onConfirm={() => {
          if (confirmModalState.onConfirm) {
            confirmModalState.onConfirm();
          } else if (confirmModalState.cardId) {
            handlePlayCardRequest(confirmModalState.cardId);
          }
          setConfirmModalState({ visible: false, cardId: null, message: '', onConfirm: undefined });
        }}
      />

      {settingsModal}
      {/* Partie en ligne demandée depuis le menu pendant une partie solo (qui reste reprenable) */}
      {onlineVisible && !isOnline && (
        <>
          {/* Le fond de l'accueil, pas la partie en cours */}
          <SpaceBackdrop overGame />
          <Suspense fallback={null}>
            <OnlineModal visible online={online} onBack={() => { setOnlineVisible(false); setSettingsVisible(true); }} />
          </Suspense>
        </>
      )}

      {docVisible && (
        <Suspense fallback={null}>
          <DocumentationModal visible onClose={() => setDocVisible(false)} section={docSection} />
        </Suspense>
      )}

      {/* Tutoriel : bulle de l'étape en cours (sous les fenêtres de choix), menu des chapitres */}
      {tutorial.active && !tutorial.choicePending && !settingsVisible && !docVisible && !drawing && (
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
          canUndo={!!onUndo || !!onUndoTurn}
          onRestart={() => startChapter(tutorial.active!.chapter.id)}
          onNext={tutorial.next}
          onDocLink={() => { setDocSection(tutorial.step?.docLink); setDocVisible(true); }}
          onQuit={() => leaveTutorial(false)}
          onNextChapter={() => { if (tutorial.nextChapter) startChapter(tutorial.nextChapter.id); }}
          onMenu={() => leaveTutorial(true)}
        />
      )}
      {/* Conseil en partie : situation clé rencontrée pour la première fois */}
      {contextHint && !tutorial.active && !settingsVisible && !docVisible && !drawing && (
        <TutorialOverlay
          chapterTitle="Conseil"
          text={tutorial.text?.[CONTEXT_HINTS_TEXT_ID]?.steps[contextHint.id]}
          stepNumber={1}
          stepCount={1}
          hideCount
          isExplanation
          finished={false}
          hasDocLink={!!contextHint.docLink}
          nextLabel="Compris"
          quitLabel="Ne plus afficher les conseils"
          onNext={() => setHintsShown(markHintShown(contextHint.id).hintsShown)}
          onDocLink={() => { setDocSection(contextHint.docLink); setDocVisible(true); }}
          onQuit={() => changeContextHelp(false)}
          onNextChapter={() => {}}
          onMenu={() => {}}
        />
      )}
      {/* Le fond de l'accueil, pas la partie en cours */}
      {tutorialMenu && <><SpaceBackdrop overGame />{tutorialMenu}</>}

      {/* Ecran de fin de partie */}
      {game.phase === GamePhase.FINAL_SCORING && <EndGameModal game={realGame!} historyLog={historyLog} setActiveTooltip={setActiveTooltip} />}

      {/* --board-color : joueur affiché (mobile : son cadre, ses onglets et la fenêtre de ses plateaux) */}
      <div className="seti-root-inner" style={{ '--turn-color': turnColor, '--board-color': viewedPlayerColor } as React.CSSProperties}>
        <div className="seti-left-panel">
          <div className={"seti-left-panel-wrapper"}>
            <PlayerBoardUI
              game={game}
              playerId={currentPlayerIdToDisplay}
              interactionState={interactionState}
              onViewPlayer={h.viewPlayer}
              onAction={h.handleAction}
              highlightPlayableCards={actionFocus === 'card'}
              onCardClick={h.handleCardClick}
              onDiscardCardAction={h.handleDiscardCardAction}
              onTradeCardAction={h.handleTradeCardAction}
              onBuyCardAction={h.handleBuyCardAction}
              onDirectTradeAction={h.handleDirectTrade}
              onPlayCard={h.handlePlayCardRequest}
              onTransferData={h.handleTransferData}
              onComputerSlotSelect={h.handleComputerColumnSelect}
              onNextPlayer={h.handleNextPlayer}
              setActiveTooltip={setActiveTooltip}
              onSettingsClick={h.openSettings}
              onDocumentationClick={h.openDocumentation}
              remoteHumanIds={remoteHumanIds}
              onMissionClick={h.handleMissionClick}
              onConfirmAction={h.confirmAction}
              tutorialBlock={tutorial.block}
              onAgencyCommand={h.handleAgencyCommand}
              mobileDock={mobileDock}
              mobileSheet={mobileSheet}
              mobileSheetHost={mobileSheetHost}
            />
          </div>
        </div>
        {/* Tour d'un autre joueur : le plateau reste consultable, son cadre s'illumine */}
        <div className={`seti-right-panel${isWaiting ? ' seti-waiting' : ''}`}>
          {/* Message (toast) au-dessus du plateau, à la hauteur des onglets des joueurs */}
          <div className="seti-toast-bar">
            {isWaiting && !settingsVisible ? (
              <div className="seti-toast" role="status">
                <span className="seti-toast-spinner" /><span className="seti-toast-text">{waitingText} · plateau consultable</span>
              </div>
            ) : toast && toast.visible && !settingsVisible && (
              <div className="seti-toast">{localChoice ?? toast.message}</div>
            )}
            {/* Mobile : plein écran, documentation et paramètres à droite du toast (sur ordinateur : à droite des onglets) */}
            <HeaderIcons className="seti-header-icons-toast" onDocumentationClick={h.openDocumentation} onSettingsClick={h.openSettings}
              handleTooltipHover={headerTooltip.show} handleTooltipLeave={headerTooltip.scheduleClose} />
          </div>
          <div className="seti-right-board">
          <SolarSystemBoardUI
            game={game}
            interactionState={interactionState}
            onProbeMove={h.handleProbeMove}
            onPlanetClick={h.handlePlanetClick}
            onOrbit={h.handleOrbit}
            onLand={h.handleLand}
            onSectorClick={h.handleSectorClick}
            onBackgroundClick={h.handleBackgroundClick}
            setActiveTooltip={setActiveTooltip}
            onMascamiteClick={h.handleMascamiteClick}
            planetFocus={actionFocus === 'orbit' || actionFocus === 'land' ? actionFocus : null}
          />

          {/* Plateaux annexes en haut à gauche */}
          <div className={`seti-side-panels-container ${(interactionState.type === 'ACQUIRING_TECH' || interactionState.type === 'ACQUIRING_CARD' || interactionState.type === 'SELECTING_SCAN_CARD') ? 'high-z-index' : ''}`}>
            {/* Objectifs */}
            <ObjectiveBoardUI
              game={game}
              interactionState={interactionState}
              onObjectiveClick={h.handleObjectiveClick}
              setActiveTooltip={setActiveTooltip}
            />

            {/* Technologies */}
            <TechnologyBoardUI
              game={game}
              interactionState={interactionState}
              onTechClick={h.handleTechClick}
              setActiveTooltip={setActiveTooltip}
            />

            {/* Rangée de Cartes */}
            <CardRowUI
              game={game}
              interactionState={interactionState}
              onCardClick={h.handleCardRowClick}
              setActiveTooltip={setActiveTooltip}
            />

            {/* Planètes */}
            <PlanetBoardUI
              game={game}
              interactionState={interactionState}
              onOrbit={h.handleOrbit}
              onLand={h.handleLand}
              setActiveTooltip={setActiveTooltip}
            />
          </div>

          {/* Historique en haut à droite */}
          <HistoryBoardUI
            historyLog={historyLog}
            game={realGame!}
            onUndo={h.onUndo}
            onUndoTurn={h.onUndoTurn}
            undoBlockedReason={undoBlockedReason}
            setActiveTooltip={setActiveTooltip}
          />

          {/* Plateau Alien en bas à gauche */}
          <AlienBoardUI
            game={game}
            boardIndex={0}
            interactionState={interactionState}
            onPlaceLifeTrace={h.handlePlaceLifeTrace}
            onSpeciesCardClick={h.handleSpeciesCardClick}
            setActiveTooltip={setActiveTooltip}
            onOpenDocumentation={h.openDocumentationAt}
            onDecipher={h.handleDecipher}
            forceOpen={!isMobile && interactionState.type === 'ACQUIRING_ALIEN_CARD' && game.species.find(s => s.id === interactionState.speciesId)?.name === game.board.alienBoards[0].speciesId}
          />

          {/* Plateau Alien en bas à droite */}
          <AlienBoardUI
            game={game}
            boardIndex={1}
            interactionState={interactionState}
            onPlaceLifeTrace={h.handlePlaceLifeTrace}
            onSpeciesCardClick={h.handleSpeciesCardClick}
            setActiveTooltip={setActiveTooltip}
            onOpenDocumentation={h.openDocumentationAt}
            onDecipher={h.handleDecipher}
            forceOpen={!isMobile && interactionState.type === 'ACQUIRING_ALIEN_CARD' && game.species.find(s => s.id === interactionState.speciesId)?.name === game.board.alienBoards[1].speciesId}
          />

          {/* Mobile : fenêtre du plateau Exploration, Observation, Informatique ou Missions, ouverte par l'onglet du joueur */}
          <MobileBoardSheet open={mobileSheet} forced={mobileSheetForced} onChange={setMobileSheet} setHost={setMobileSheetHost} />
          </div>
          {/* Mobile : onglets des joueurs, posés sur le cadre du joueur affiché : ses ressources, ses actions et sa main
              (portail de PlayerBoardUI) */}
          <div className="seti-mobile-player-area">
            <MobilePlayerTabs game={game} viewedId={currentPlayerIdToDisplay} remoteHumanIds={remoteHumanIds} onViewPlayer={h.viewPlayer}
              open={mobileSheet} forced={mobileSheetForced} onChange={setMobileSheet} />
            <div className="seti-mobile-dock" ref={setMobileDock} />
          </div>
        </div>
      </div>
    </div>
    </GlyphRewardsContext.Provider>
    </SpeciesMaskContext.Provider>
  );
};
