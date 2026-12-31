import React, { useState } from 'react';
import { Game, HistoryEntry, InteractionState } from '../../core/types';
import { AlienBoardUI } from '../AlienBoardUI';
import { CardRowUI } from '../CardRowUI';
import { HistoryBoardUI } from '../HistoryBoardUI';
import { useInteractiveTooltip } from '../hooks/useInteractiveTooltip';
import { MOBILE_LAYOUT_QUERY, useMediaQuery } from '../hooks/useMediaQuery';
import { useLocalChoice } from '../localChoiceStore';
import { ObjectiveBoardUI } from '../ObjectiveBoardUI';
import { PlanetBoardUI } from '../PlanetBoardUI';
import { HeaderIcons } from '../player/HeaderIcons';
import { MobileBoardSheet, MobilePlayerTabs } from '../player/MobileBoardTabs';
import { PlayerBoardUI } from '../PlayerBoardUI';
import { SolarSystemBoardUI } from '../SolarSystemBoardUI';
import { TechnologyBoardUI } from '../TechnologyBoardUI';
import { setActiveTooltip } from '../tooltipStore';
import type { choiceHandlers } from './choiceHandlers';
import type { ActionFocus } from './handlerContext';
import type { handHandlers } from './handHandlers';
import type { planetHandlers } from './planetHandlers';
import type { turnHandlers } from './turnHandlers';
import type { MobileSheetState } from './useMobileSheet';

/** Longueur au-delà de laquelle un message ne tient plus sur une ligne d'un téléphone de 360 px */
const LONG_MESSAGE = 34;

/** Gestes du joueur (stables : useStableHandlers) */
export type BoardHandlers = ReturnType<typeof turnHandlers> & ReturnType<typeof planetHandlers> & ReturnType<typeof choiceHandlers> & ReturnType<typeof handHandlers> & {
  onUndo?: () => void;
  onUndoTurn?: () => void;
  viewPlayer: (playerId: string) => void;
  openSettings: () => void;
  openDocumentation: () => void;
  openDocumentationAt: (section?: string) => void;
  confirmAction: (message: string, onConfirm: () => void) => void;
};

export interface GameBoardsProps {
  game: Game;
  /** Partie avec les vrais types des joueurs (en ligne) */
  realGame: Game;
  historyLog: HistoryEntry[];
  interactionState: InteractionState;
  h: BoardHandlers;
  actionFocus: ActionFocus | null;
  viewedPlayerId: string;
  remoteHumanIds?: string[];
  undoBlockedReason?: string;
  tutorialBlock: React.ComponentProps<typeof PlayerBoardUI>['tutorialBlock'];
  mobileSheet: MobileSheetState;
  /** Accueil ou paramètres ouverts : pas de message */
  homeVisible: boolean;
  message?: string;
  /** Tour d'un autre joueur : message d'attente */
  waitingText?: string;
  /** Couleur du joueur qui a la main : contour des plateaux et toast */
  turnColor: string;
}

/** Écran de jeu : plateau joueur à gauche, système solaire et plateaux annexes à droite, message au-dessus */
export const GameBoards: React.FC<GameBoardsProps> = ({ game, realGame, historyLog, interactionState, h, actionFocus, viewedPlayerId, remoteHumanIds, undoBlockedReason, tutorialBlock, mobileSheet, homeVisible, message, waitingText, turnColor }) => {
  const isMobile = useMediaQuery(MOBILE_LAYOUT_QUERY);
  /** Étape d'un choix tenu par l'interface (fenêtre d'une action d'agence) : remplace le message du bandeau */
  const localChoice = useLocalChoice();
  // Zone sous le système solaire où le plateau joueur affiche ses actions et sa main sur mobile
  const [mobileDock, setMobileDock] = useState<HTMLDivElement | null>(null);
  // Infobulles des icônes du haut (mobile : à droite du toast)
  const headerTooltip = useInteractiveTooltip(setActiveTooltip);
  // Carte Alien à prendre : le plateau de l'espèce s'ouvre (mobile : fenêtre MobileCardModals)
  const choosingSpecies = !isMobile && interactionState.type === 'ACQUIRING_ALIEN_CARD' ? game.species.find(s => s.id === interactionState.speciesId)?.name : undefined;

  return (
    <div className="seti-root-inner" style={{ '--turn-color': turnColor, '--board-color': game.players.find(p => p.id === viewedPlayerId)?.color } as React.CSSProperties}>
      <div className="seti-left-panel">
        <div className={"seti-left-panel-wrapper"}>
          <PlayerBoardUI
            game={game}
            playerId={viewedPlayerId}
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
            tutorialBlock={tutorialBlock}
            onAgencyCommand={h.handleAgencyCommand}
            mobileDock={mobileDock}
            mobileSheet={mobileSheet.sheet}
            mobileSheetHost={mobileSheet.host}
          />
        </div>
      </div>
      {/* Tour d'un autre joueur : le plateau reste consultable, son cadre s'illumine */}
      <div className={`seti-right-panel${waitingText ? ' seti-waiting' : ''}`}>
        {/* Message (toast) au-dessus du plateau, à la hauteur des onglets des joueurs */}
        <div className="seti-toast-bar">
          {waitingText && !homeVisible ? (
            <div className="seti-toast" role="status">
              <span className="seti-toast-spinner" /><span className="seti-toast-text">{waitingText} · plateau consultable</span>
            </div>
          ) : message && !homeVisible && (
            <div className={`seti-toast${(localChoice ?? message).length > LONG_MESSAGE ? ' long' : ''}`}>{localChoice ?? message}</div>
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
          game={realGame}
          onUndo={h.onUndo}
          onUndoTurn={h.onUndoTurn}
          undoBlockedReason={undoBlockedReason}
          setActiveTooltip={setActiveTooltip}
        />

        {/* Plateaux Alien, en bas à gauche et en bas à droite */}
        {[0, 1].map(boardIndex => (
          <AlienBoardUI
            key={boardIndex}
            game={game}
            boardIndex={boardIndex}
            interactionState={interactionState}
            onPlaceLifeTrace={h.handlePlaceLifeTrace}
            onSpeciesCardClick={h.handleSpeciesCardClick}
            setActiveTooltip={setActiveTooltip}
            onOpenDocumentation={h.openDocumentationAt}
            onDecipher={h.handleDecipher}
            forceOpen={game.board.alienBoards[boardIndex].speciesId === choosingSpecies}
          />
        ))}

        {/* Mobile : fenêtre du plateau Exploration, Observation, Informatique ou Missions, ouverte par l'onglet du joueur */}
        <MobileBoardSheet open={mobileSheet.sheet} forced={mobileSheet.forced} onChange={mobileSheet.setSheet} setHost={mobileSheet.setHost} />
        </div>
        {/* Mobile : onglets des joueurs, posés sur le cadre du joueur affiché : ses ressources, ses actions et sa main
            (portail de PlayerBoardUI) */}
        <div className="seti-mobile-player-area">
          <MobilePlayerTabs game={game} viewedId={viewedPlayerId} remoteHumanIds={remoteHumanIds} onViewPlayer={h.viewPlayer}
            open={mobileSheet.sheet} forced={mobileSheet.forced} onChange={mobileSheet.setSheet} />
          <div className="seti-mobile-dock" ref={setMobileDock} />
        </div>
      </div>
    </div>
  );
};
