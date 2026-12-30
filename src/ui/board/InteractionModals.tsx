import React from 'react';
import { ScanSystem } from '../../systems/ScanSystem';
import { MOBILE_LAYOUT_QUERY, useMediaQuery } from '../hooks/useMediaQuery';
import { BonusChoiceModal, CentaurienRewardModal, ExertienCardModal, LifeTraceTrackWarning, MediaOrMoveModal, MissionRequirementModal, Observation2Modal, Observation3Modal, Observation4Modal, SpecimenModal, TokenDiscardModal } from '../modals/GameModals';
import type { ChoiceModalsProps } from './choiceModalProps';
import { ExpansionModals } from './ExpansionModals';
import { actingPlayer } from './handlerContext';
import { HandCardModals } from './HandCardModals';
import { MobileCardModals } from './MobileCardModals';

/** Fenêtre de choix de l'interaction en cours : une seule est affichée à la fois */
export const InteractionModals: React.FC<ChoiceModalsProps & { onCancelTrade: () => void }> = ({ onCancelTrade, ...props }) => {
  const { game, interactionState, handlers } = props;
  const { run, choose } = handlers;
  const isMobile = useMediaQuery(MOBILE_LAYOUT_QUERY);
  const player = actingPlayer(game, interactionState);
  const isHuman = player.type === 'human';
  return (
    <>
      {isHuman && <HandCardModals {...props} player={player} onCancelTrade={onCancelTrade} />}
      <ExpansionModals {...props} player={player} />

      {/* Modale de choix Média ou Déplacement (Carte 19) */}
      {interactionState.type === 'CHOOSING_MEDIA_OR_MOVE' && (
        <MediaOrMoveModal onChoice={(choice: 'MEDIA' | 'MOVE') => choose({ kind: 'MEDIA_OR_MOVE', choice })} />
      )}

      {/* Défausse de Token pour le gain d'une carte (ET.24, ET.25, ET.28) */}
      {interactionState.type === 'DISCARDING_TOKEN' && (
        <TokenDiscardModal interaction={interactionState} tokens={game.players[game.currentPlayerIndex].tokens || 0} onChoice={(accepted: boolean) => choose({ kind: 'ACCEPT', accepted })} />
      )}

      {/* Modale pour Observation 2 (Scanner un secteur) */}
      {interactionState.type === 'CHOOSING_OBS2_ACTION' && (
        <Observation2Modal onChoice={(accepted: boolean) => choose({ kind: 'ACCEPT', accepted })} reason={ScanSystem.observationAvailability(game, player.id).obs2} />
      )}

      {/* Modale pour Observation 3 (Scanner un secteur) */}
      {interactionState.type === 'CHOOSING_OBS3_ACTION' && (
        <Observation3Modal onChoice={(accepted: boolean) => choose({ kind: 'ACCEPT', accepted })} reason={ScanSystem.observationAvailability(game, player.id).obs3} />
      )}

      {/* Modale pour Observation 4 (Scanner un secteur) */}
      {interactionState.type === 'CHOOSING_OBS4_ACTION' && (() => {
        const available = ScanSystem.observationAvailability(game, player.id);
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
        onChoice={handlers.handleMenuChoice}
        onFinish={() => run({ type: 'SKIP' })}
        unavailable={state => ScanSystem.observationUnavailable(game, player.id, state)}
      />


      {/* Modal pour récompense Centaurienne */}
      <CentaurienRewardModal
        game={game}
        interactionState={interactionState}
        onChoice={handlers.handleCentaurienRewardClick}
      />

      {/* Modal pour palier Exertien */}
      <ExertienCardModal
        game={game}
        interactionState={interactionState}
        onChoice={handlers.handleExertienCardChoice}
      />

      {/* Spécimen Mascamite à prélever ou à étudier */}
      <SpecimenModal
        game={game}
        interactionState={interactionState}
        onChoice={handlers.handleMascamiteClick}
      />

      {/* Modal pour une mission déclenchée hors de son tour */}
      <MissionRequirementModal
        game={game}
        interactionState={interactionState}
        onChoice={handlers.handleMissionRequirementChoice}
      />

      {isMobile && isHuman && <MobileCardModals {...props} />}
    </>
  );
};
