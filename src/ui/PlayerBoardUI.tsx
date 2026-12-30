import type { TutorialAction } from '../tutorial/types';
import { PlayerAgency } from './player/PlayerAgency';
import type { Command } from '../session/commands';
import { isExpansion } from '../core/expansion';
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Bonus, Game, GamePhase, QuickStartCard, ActionType, GAME_CONSTANTS, Card, Mission, InteractionState, CardType } from '../core/types';
import { createPortal } from 'react-dom';
import { CardSystem } from '../systems/CardSystem';
import { PlayerComputer } from './components/PlayerComputer';
import { HandCard } from './components/HandCard';
import { CardBack } from './components/CardBack';
import { cardSpecies } from './cardSpecies';
import { MissionCard } from './components/MissionCard';
import { PlayedMissionCard } from './components/PlayedMissionCard';
import { SlotTooltip } from './components/SlotTooltip';
import { CardTooltip } from './components/CardTooltip';
import { ExpandIcon } from './components/GameIcons';
import { HandModal } from './modals/HandModal';
import { PlayerTabs } from './player/PlayerTabs';
import { PlayerResources } from './player/PlayerResources';
import { PlayerActions } from './player/PlayerActions';
import { AgencySystem } from '../systems/AgencySystem';
import { ExplorationTrack, ObservationTrack } from './player/PlayerTracks';
import './PlayerBoardUI.css';
import { useSpeciesMask } from './speciesMask';
import { MOBILE_LAYOUT_QUERY, useMediaQuery } from './hooks/useMediaQuery';
import type { MobileSheet } from './player/MobileBoardTabs';
import { closeTooltipLater } from './tooltipStore';

/** Revenus de départ du jeu de base (carte Revenus de départ) et revenus vides (extension, avant la mise en place) */
const BASE_START_REVENUE: Bonus = { credits: GAME_CONSTANTS.INITIAL_REVENUE_CREDITS, energy: GAME_CONSTANTS.INITIAL_REVENUE_ENERGY, card: GAME_CONSTANTS.INITIAL_REVENUE_CARDS };
const NO_REVENUE: Bonus = {};

interface PlayerBoardUIProps {
  game: Game;
  playerId: string;
  interactionState: InteractionState;
  onViewPlayer: (playerId: string) => void;
  onAction: (actionType: ActionType) => void;
  onCardClick: (cardId: string) => void;
  onDiscardCardAction: (cardId: string) => void;
  onPlayCard: (cardId: string) => void;
  onBuyCardAction: () => void;
  onTradeCardAction: (targetGain?: string) => void;
  /** Transfert d'une donnée sur une case de l'ordinateur (commande TRANSFER_DATA) */
  onTransferData: (slotId: string) => void;
  onComputerSlotSelect: (col: number) => void;
  onNextPlayer: () => void;
  onDirectTradeAction: (spendType: string, gainType: string) => void;
  setActiveTooltip: (tooltip: { content: React.ReactNode, rect: DOMRect, pointerEvents?: 'none' | 'auto', onMouseEnter?: () => void, onMouseLeave?: () => void } | null) => void;
  onSettingsClick: () => void;
  onDocumentationClick: () => void;
  onMissionClick: (missionId: string, requirementId: string) => void;
  onConfirmAction: (message: string, onConfirm: () => void) => void;
  /** Partie en ligne : joueurs humains joués sur un autre écran (affichés comme robots pour bloquer les actions) */
  remoteHumanIds?: string[];
  /** Tutoriel : raison pour laquelle l'étape en cours refuse une action principale ou la fin du tour */
  tutorialBlock?: (action: TutorialAction) => string | null;
  /** Action « Jouer une carte » choisie : met en avant les cartes jouables de la main */
  highlightPlayableCards?: boolean;
  /** Commandes de l'agence (extension) : action gratuite, tuiles Xenolab, carte préparée */
  onAgencyCommand?: (command: Command) => void;
  /** Mobile : zone sous le système solaire où s'affichent les actions et la main (jouables sans changer d'écran) */
  mobileDock?: HTMLElement | null;
  /** Mobile : plateau ouvert par une languette du système solaire, et la fenêtre où il s'affiche (portail) */
  mobileSheet?: MobileSheet | null;
  mobileSheetHost?: HTMLElement | null;
}

const PlayerBoardUIView: React.FC<PlayerBoardUIProps> = ({ game, playerId, interactionState, onViewPlayer, onAction, onCardClick, onDiscardCardAction, onPlayCard, onBuyCardAction, onTradeCardAction, onTransferData, onComputerSlotSelect, onNextPlayer, onDirectTradeAction, setActiveTooltip, onSettingsClick, onDocumentationClick, onMissionClick, onConfirmAction, highlightPlayableCards = false, remoteHumanIds = [], tutorialBlock, onAgencyCommand, mobileDock = null, mobileSheet = null, mobileSheetHost = null }) => {
  const isMobile = useMediaQuery(MOBILE_LAYOUT_QUERY);
  // Mobile : actions et main sous le système solaire (portail), plus dans le plateau joueur
  const dock = isMobile ? mobileDock : null;
  // Mobile : plateau (Exploration, Observation, Informatique, Missions) affiché dans la fenêtre des languettes
  const sheet = isMobile && mobileSheetHost ? mobileSheet : null;
  // Cartes d'une espèce masquée (chapitre « Traces de vie et espèces ») : montrées de dos
  const speciesMaskValue = useSpeciesMask();
  // Symbole d'espèce au dos d'une carte Alien, sauf pour l'espèce masquée par le chapitre du tutoriel
  const backSpecies = (card: Card) => {
    const species = cardSpecies(card);
    return species && !speciesMaskValue.species.includes(species) && !speciesMaskValue.cardIds.includes(card.id) ? species : undefined;
  };
  const currentPlayer = playerId 
    ? (game.players.find(p => p.id === playerId) || game.players[game.currentPlayerIndex])
    : game.players[game.currentPlayerIndex];
  
  // Partie terminée (décompte final) : plus de tour, rien n'est jouable ni ne clignote (actions, agence, missions)
  const isCurrentTurn = game.phase !== GamePhase.FINAL_SCORING && game.players[game.currentPlayerIndex].id === currentPlayer.id;
  const isRobot = currentPlayer.type === 'robot';
  const [highlightedCardId, setHighlightedCardId] = useState<string | null>(null);
  // Main en grand : joueur affiché et cartes de sa main à l'ouverture (null : fenêtre fermée)
  const [handSnapshot, setHandSnapshot] = useState<{ playerId: string, ids: string[] } | null>(null);
  const closeHandModal = useCallback(() => setHandSnapshot(null), []);

  const isDiscarding = interactionState.type === 'DISCARDING_CARD';
  const isTrading = interactionState.type === 'TRADING_CARD';
  const isReserving = interactionState.type === 'RESERVING_CARD';
  const isDiscardingForSignal = interactionState.type === 'DISCARDING_FOR_SIGNAL';
  const isSelectingComputerSlot = interactionState.type === 'SELECTING_COMPUTER_SLOT';
  const isAnalyzing = interactionState.type === 'ANALYZING';
  const isPlacingLifeTrace = interactionState.type === 'PLACING_LIFE_TRACE';
  const isSelectingSector = interactionState.type === 'SELECTING_SCAN_SECTOR' || interactionState.type === 'SELECTING_SCAN_CARD';



  const handCards = currentPlayer.cards.filter(c => c.type !== CardType.EXERTIEN);
  // Revenus de départ : ceux de l'agence avec l'extension (données figées, référence stable), sinon ceux du jeu de base
  const startRevenue = isExpansion(game) ? (AgencySystem.agencyOf(game, currentPlayer)?.revenue ?? NO_REVENUE) : BASE_START_REVENUE;
  // Cartes Démarrage rapide choisies qui glissent un revenu (comptées avec les cartes réservées)
  const chosenQuickStarts = currentPlayer.agency ? currentPlayer.setupOffer?.chosen?.quickStartIds : undefined;
  const tuckedQuickStarts = useMemo(() => (chosenQuickStarts ?? [])
    .map(id => AgencySystem.quickStart(game, id))
    .filter((card): card is QuickStartCard => !!card?.revenueTuck), [game, chosenQuickStarts]);
  // Joueur de cet écran : le seul humain de la partie affichée (en ligne, les autres humains y sont des robots)
  const viewerId = game.players.find(p => p.type === 'human')?.id;
  const playableCardIds = highlightPlayableCards ? CardSystem.getPlayableCardIds(game, currentPlayer.id) : [];
  // Action « Jouer une carte » choisie : la main est ramenée à l'écran
  const cardsListRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (highlightPlayableCards) cardsListRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [highlightPlayableCards]);

  // Infobulles du plateau : on peut y entrer (elles restent ouvertes) pour cliquer les actions gratuites d'une ressource
  // ou survoler les symboles d'une action
  const tooltipCloseRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelTooltipClose = useCallback(() => {
    if (tooltipCloseRef.current) clearTimeout(tooltipCloseRef.current);
    tooltipCloseRef.current = null;
  }, []);
  const scheduleTooltipClose = useCallback(() => {
    cancelTooltipClose();
    tooltipCloseRef.current = closeTooltipLater(() => setActiveTooltip(null), 250);
  }, [cancelTooltipClose, setActiveTooltip]);
  useEffect(() => cancelTooltipClose, [cancelTooltipClose]);
  const showInteractiveTooltip = useCallback((e: React.MouseEvent, content: React.ReactNode) => {
    cancelTooltipClose();
    setActiveTooltip({ content, rect: e.currentTarget.getBoundingClientRect(), pointerEvents: 'auto', onMouseEnter: cancelTooltipClose, onMouseLeave: scheduleTooltipClose });
  }, [cancelTooltipClose, scheduleTooltipClose, setActiveTooltip]);
  const handleTooltipHover = showInteractiveTooltip;
  const handleTooltipLeave = scheduleTooltipClose;
  
  const isInteractiveMode = isDiscarding || isTrading || isReserving || isSelectingComputerSlot || isAnalyzing || isPlacingLifeTrace || isSelectingSector || isDiscardingForSignal || interactionState.type === 'CHOOSING_BONUS_ACTION' || interactionState.type === 'CLAIMING_MISSION_REQUIREMENT';


  // Effect to reset selection when exiting trading mode
  useEffect(() => {
    if (!isTrading) {
      setHighlightedCardId(null);
    }
  }, [isTrading]);

  const handleComputerSlotClick = (slotId: string) => {
    if (isRobot) return;
    if (isInteractiveMode && !isSelectingComputerSlot) return;

    const executeFillSlot = () => onTransferData(slotId);

    const slot = currentPlayer.dataComputer.slots[slotId];
    if (slot && slot.bonus === 'media') {
      let mediaAmount = 1;
      if (slot.technologyId && slot.technologyId.startsWith('computing-4')) mediaAmount = 2;
      if (currentPlayer.mediaCoverage + mediaAmount > GAME_CONSTANTS.MAX_MEDIA_COVERAGE && onConfirmAction) {
        onConfirmAction("Vous avez atteint la limite de couverture médiatique. Le gain de médias sera perdu. Voulez-vous continuer ?", executeFillSlot);
        return;
      }
    }

    executeFillSlot();
  };



  // Helper pour les boutons d'action (factorisé)
  const renderActionButton = React.useCallback((
    icon: React.ReactNode,
    tooltip: React.ReactNode,
    onClick: (e: React.MouseEvent) => void,
    disabled: boolean,
    color: string = '#fff',
    style: React.CSSProperties = {},
    extraClassName: string = '',
    ariaLabel?: string
  ) => {
    return (
      <button
        aria-label={ariaLabel}
        // Écran tactile : un appui joue ou défausse la carte, l'infobulle demande un appui long
        data-long-press-tooltip
        onClick={(e) => {
          e.stopPropagation();
          if (!disabled) onClick(e);
        }}
        className={`seti-action-btn ${extraClassName}`}
        aria-disabled={disabled}
        style={{
          color: !disabled ? color : '#555',
          ...style
        }}
        onMouseEnter={(e) => {
          handleTooltipHover(e, tooltip);
        }}
        onMouseLeave={() => {
          handleTooltipLeave();
        }}
      >
        {icon}
      </button>
    );
  }, [handleTooltipHover, handleTooltipLeave]);

  // Cartes de la main (plateau et fenêtre « main en grand ») : face visible, ou de dos pour une carte masquée
  const handContent = (
    !isRobot ? (
      handCards.length > 0 ? (
        handCards.map(card => speciesMaskValue.cardIds.includes(card.id) ? (
          // Carte d'une espèce masquée (chapitre du tutoriel) : de dos, sans nom ni texte
          <CardBack key={card.id}
            onMouseEnter={e => handleTooltipHover(e, <SlotTooltip status="Carte Alien" statusColor="#9fb2da" note="Découvrez cette espèce en partie pour lire ses cartes" />)}
            onMouseLeave={handleTooltipLeave} />
        ) : (
          <HandCard
            key={card.id}
            card={card}
            game={game}
            currentPlayerId={currentPlayer.id}
            interactionState={interactionState}
            highlightedCardId={highlightedCardId}
            setHighlightedCardId={setHighlightedCardId}
            onCardClick={onCardClick}
            onPlayCard={onPlayCard}
            onDiscardCardAction={onDiscardCardAction}
            handleTooltipHover={handleTooltipHover}
            handleTooltipLeave={handleTooltipLeave}
            renderActionButton={renderActionButton}
            cardOrigin="hand"
            isPlayableFocus={playableCardIds.includes(card.id)}
          />
        ))
      ) : (
        <div className="seti-player-list-empty">Aucune carte en main</div>
      )
    ) : (
      // Main d'un robot : cartes révélées face visible, les autres de dos
      handCards.length > 0 ? (
        <>
          {handCards.filter(c => c.isRevealed).map(card => (
            <HandCard
              key={card.id}
              card={card}
              game={game}
              currentPlayerId={currentPlayer.id}
              interactionState={interactionState}
              highlightedCardId={null}
              setHighlightedCardId={() => {}}
              onCardClick={() => {}}
              onPlayCard={() => {}}
              onDiscardCardAction={() => {}}
              handleTooltipHover={handleTooltipHover}
              handleTooltipLeave={handleTooltipLeave}
              renderActionButton={() => null}
              cardOrigin="hand"
            />
          ))}
          {handCards.filter(c => !c.isRevealed).map(card => (
            <CardBack key={card.id} species={backSpecies(card)}
              onMouseEnter={e => handleTooltipHover(e, <SlotTooltip status="Carte masquée" statusColor="#9fb2da" note={`Main de ${currentPlayer.name}`} />)}
              onMouseLeave={handleTooltipLeave} />
          ))}
        </>
      ) : (
        <div className="seti-player-list-empty">Aucune carte en main</div>
      )
    )
  );

  // Main en grand ouverte tant que le plateau affiché reste le même et qu'aucune carte n'a quitté la main (carte jouée ou défaussée)
  const handIdSet = new Set(handCards.map(c => c.id));
  const showHandModal = handSnapshot !== null && handSnapshot.playerId === currentPlayer.id && handCards.length > 0
    && handSnapshot.ids.every(id => handIdSet.has(id));

  // Ressources et revenus (actions gratuites dans leurs infobulles) : dans le plateau, ou sous le système solaire sur mobile
  const resourcesSection = (
    <PlayerResources player={currentPlayer} expansion={isExpansion(game)} startRevenue={startRevenue} tuckedQuickStarts={tuckedQuickStarts} handCount={handCards.length} isRobot={isRobot} isCurrentTurn={isCurrentTurn}
      isInteractiveMode={isInteractiveMode} onDirectTradeAction={onDirectTradeAction} onTradeCardAction={onTradeCardAction}
      onBuyCardAction={onBuyCardAction} setActiveTooltip={setActiveTooltip} showInteractiveTooltip={showInteractiveTooltip}
      scheduleTooltipClose={scheduleTooltipClose} />
  );

  // Les 8 actions principales en hexagones, puis la fin du tour dans son propre cadre (dans le plateau, ou sous le système solaire sur mobile)
  const actionsSection = !isRobot && (
    <PlayerActions game={game} playerId={currentPlayer.id} interactionState={interactionState} isInteractiveMode={isInteractiveMode}
      onAction={onAction} onNextPlayer={onNextPlayer} handleTooltipHover={handleTooltipHover} handleTooltipLeave={handleTooltipLeave}
      tutorialBlock={tutorialBlock} />
  );

  // Main (cartes réduites, bouton « main en grand ») : dans le plateau, ou sous le système solaire sur mobile
  const handSection = (
    <div className="seti-player-section" data-tutorial="hand">
      {/* Main en grand, dans une fenêtre (bouton dans le coin de la section) */}
      <div className="seti-hand-expand-corner">
        <button className="seti-hand-expand-btn" aria-label="Voir la main en grand" aria-disabled={handCards.length === 0}
          onClick={() => { if (handCards.length > 0) setHandSnapshot({ playerId: currentPlayer.id, ids: handCards.map(c => c.id) }); }}
          onMouseEnter={e => handleTooltipHover(e, <SlotTooltip status="Voir la main en grand" statusColor="#9fb2da" note={handCards.length > 0 ? 'Les cartes en grande taille, avec leurs boutons' : 'Aucune carte en main'} />)}
          onMouseLeave={handleTooltipLeave}>
          <ExpandIcon size={14} />
        </button>
      </div>
      <div className="seti-player-list seti-cards-list seti-thin-scroll" ref={cardsListRef}>
        {handContent}
      </div>
    </div>
  );

  // Ressources et actions, dans le cadre de l'agence avec l'extension
  const statsSection = currentPlayer.agency && onAgencyCommand
    ? <PlayerAgency game={game} player={currentPlayer} canAct={!isRobot && isCurrentTurn && interactionState.type === 'IDLE'} onCommand={onAgencyCommand}>{resourcesSection}{actionsSection}</PlayerAgency>
    : <>{resourcesSection}{actionsSection}</>;

  // Exploration, Observation, Informatique et Missions : dans le plateau, ou (mobile) dans la fenêtre ouverte par la
  // languette du système solaire, où ils sont déplacés (pas de copie : un seul élément [data-tutorial])
  const explorationSection = (
    <div className="seti-player-section seti-exploration-section">
      <ExplorationTrack
        game={game}
        playerId={currentPlayer.id}
        handleTooltipHover={handleTooltipHover}
        handleTooltipLeave={handleTooltipLeave}
      />
    </div>
  );
  const observationSection = (
    <div className="seti-player-section seti-observation-section">
      <ObservationTrack
        game={game}
        playerId={currentPlayer.id}
        handleTooltipHover={handleTooltipHover}
        handleTooltipLeave={handleTooltipLeave}
      />
    </div>
  );
  const computerSection = (
    <div className="seti-player-section" data-tutorial="computer">
      <div className="seti-player-list seti-computer-list">
        <PlayerComputer 
          player={currentPlayer} 
          onSlotClick={handleComputerSlotClick}
          isSelecting={isSelectingComputerSlot && !isRobot}
          onColumnSelect={onComputerSlotSelect}
          isAnalyzing={isAnalyzing}
          disabled={isInteractiveMode || isRobot}
          onHover={handleTooltipHover}
          onLeave={handleTooltipLeave}
        />
      </div>
    </div>
  );
  const missionsSection = (
    <div className="seti-player-section" data-tutorial="missions">
      {/*isSelectingMission && !isRobot && (
        <div className="seti-cards-warning">
          Veuillez sélectionner une mission à accomplir.
          <br />
          Sélectionnées : {selectedMissionId ? 1 : 0} / 1
          <button className="seti-confirm-btn" onClick={onConfirmMissionClaim}>Confirmer</button>
          <button className="seti-cancel-btn" onClick={onCancelMissionClaim}>Annuler</button>
        </div>
      )*/}
      <div className="seti-player-list seti-cards-list seti-thin-scroll">
        {((currentPlayer.missions && currentPlayer.missions.length > 0) || (currentPlayer.playedCards && currentPlayer.playedCards.length > 0)) ? (
          <>
          {/* Missions accomplies : retournées et empilées à gauche (la face s'affiche au survol) */}
          {(currentPlayer.missions || []).some(mission => mission.completed) && (
            <div className="seti-mission-pile" aria-label="Missions accomplies">
              {(currentPlayer.missions || []).filter(mission => mission.completed).map((mission: Mission) => (
                <CardBack key={mission.id} className="seti-mission-pile-card" species={mission.originalCard ? backSpecies(mission.originalCard) : undefined}
                  onMouseEnter={e => handleTooltipHover(e, mission.originalCard
                    ? <CardTooltip card={mission.originalCard} />
                    : <SlotTooltip status="Mission accomplie" statusColor="#8fe3a2" note={mission.name} />)}
                  onMouseLeave={handleTooltipLeave} />
              ))}
              {/* Nombre de missions accomplies, sur la carte du dessus (comme une pioche) */}
              <span className="seti-deck-pile-count seti-mission-pile-count">{(currentPlayer.missions || []).filter(mission => mission.completed).length}</span>
            </div>
          )}
          {/* Mission conditionnelle et Mission déclenchable en cours */}
          {(currentPlayer.missions || []).filter(mission => !mission.completed).map((mission: Mission) => (
            <MissionCard
              key={mission.id}
              mission={mission}
              game={game}
              playerId={currentPlayer.id}
              currentPlayerColor={currentPlayer.color || '#fff'}
              isCurrentTurn={isCurrentTurn}
              isRobot={isRobot}
              isInteractiveMode={isInteractiveMode}
              onMissionClick={onMissionClick}
              handleTooltipHover={handleTooltipHover}
              handleTooltipLeave={handleTooltipLeave}
            />
          ))}
          {/* Fin de jeu et Centaurien */}
          {(currentPlayer.playedCards || []).map((card: Card) => (
            // Carte Exertien d'un adversaire : jouée face cachée jusqu'au décompte final (règles)
            card.type === CardType.EXERTIEN && currentPlayer.id !== viewerId && game.phase !== GamePhase.FINAL_SCORING ? (
              <CardBack key={card.id} species={backSpecies(card)}
                onMouseEnter={e => handleTooltipHover(e, <SlotTooltip status="Carte Exertien face cachée" statusColor="#9fb2da" note="Révélée au décompte final" />)}
                onMouseLeave={handleTooltipLeave} />
            ) : <PlayedMissionCard
              key={card.id}
              card={card}
              centaurienMarker={currentPlayer.centaurienMilestones.find(m => m.cardId === card.id)}
              handleTooltipHover={handleTooltipHover}
              handleTooltipLeave={handleTooltipLeave}
            />
          ))}
          </>
        ) : (
          <div className="seti-player-list-empty">Aucune mission</div>
        )}
      </div>
    </div>
  );
  const sheetSections: Record<MobileSheet, React.ReactNode> = { exploration: explorationSection, observation: observationSection, computer: computerSection, missions: missionsSection };

  return (
    <div className="seti-player-board-container">
      {/* Onglets des joueurs */}
      <PlayerTabs game={game} viewedId={currentPlayer.id} remoteHumanIds={remoteHumanIds} onViewPlayer={onViewPlayer}
        onDocumentationClick={onDocumentationClick} onSettingsClick={onSettingsClick}
        handleTooltipHover={handleTooltipHover} handleTooltipLeave={handleTooltipLeave} />

      {/* Plateau du joueur */}
      {/* Contour à la couleur du joueur dont le plateau est affiché (celle du joueur qui a la main sinon, BoardUI.css) */}
      <div className="seti-player-panel" data-tutorial={isMobile ? undefined : 'player-board'} style={{ '--board-color': currentPlayer.color } as React.CSSProperties}>
        <div className="seti-player-layout-container seti-thin-scroll">
          {/* Sections Ressources (tuiles symbole + valeur, revenus) et Actions (actions principales, fin du tour) */}
          {/* Ressources, puis les 8 actions principales en hexagones et la fin du tour dans son propre cadre ; avec
              l'extension, dans le cadre de l'agence (son nom, sa face en infobulle), suivies de la ligne de ses missions et
              actions gratuites (sous le système solaire sur mobile) */}
          <div className="seti-stats-bar">
            {!dock && statsSection}
          </div>

          {/* Exploration et Observation sur une ligne (l'une sous l'autre si le plateau est trop étroit) */}
          <div className="seti-player-row">
            {sheet !== 'exploration' && explorationSection}
            {sheet !== 'observation' && observationSection}
          </div>

          {/* Informatique (ordinateur de données) */}
          {sheet !== 'computer' && computerSection}

          {!dock && handSection}

          {/* Missions */}
          {sheet !== 'missions' && missionsSection}

        </div>
      </div>
      {/* Mobile : ressources, actions puis main, sous le système solaire */}
      {dock && createPortal(<>{statsSection}{handSection}</>, dock)}
      {sheet && mobileSheetHost && createPortal(sheetSections[sheet], mobileSheetHost)}
      {showHandModal && (
        <HandModal title={currentPlayer.id === viewerId ? 'Votre main' : `Main de ${currentPlayer.name}`} onClose={closeHandModal}>
          {handContent}
        </HandModal>
      )}
    </div>
  );
};

/** Mémoïsé : redessiné seulement quand ses props changent (partie, interaction…), pas à chaque rendu de BoardUI */
export const PlayerBoardUI = React.memo(PlayerBoardUIView);
