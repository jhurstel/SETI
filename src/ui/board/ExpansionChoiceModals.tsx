import React from 'react';
import { Player } from '../../core/types';
import { tripleActionCards } from '../../core/expansionCards';
import { CardSystem } from '../../systems/CardSystem';
import { DiscardCardIcon } from '../components/GameIcons';
import { AmoebaMarkerModal, DiscardForRevenuesModal, FreeActionSymbolModal, GlyphGroupModal, OrbiterToProbeModal, OrganelleChoiceModal, SecurityDeactivationModal, SignalTokenModal, SpendCreditsModal, TakeBackMissionModal } from '../modals/GameModals';
import { PassModal } from '../modals/PassModal';
import type { ChoiceModalsProps } from './choiceModalProps';

type ExpansionModalProps = ChoiceModalsProps & { player: Player };

/** Cartes de l'extension : choix des cartes 2, 17, 19, 20, 28, 29 */
const ExpansionCardModal: React.FC<ExpansionModalProps> = ({ game, interactionState, handlers: { run, choose }, player }) => {
  const playerId = player.id;
  switch (interactionState.type) {
    case 'CHOOSING_FREE_ACTION_SYMBOL': return <FreeActionSymbolModal game={game} playerId={playerId} onChoice={index => choose({ kind: 'MENU', index })} />;
    case 'SPENDING_CREDITS': return <SpendCreditsModal game={game} playerId={playerId} interaction={interactionState} onChoice={index => choose({ kind: 'MENU', index })} />;
    case 'ORBITER_TO_PROBE': return <OrbiterToProbeModal game={game} playerId={playerId} onChoice={planetId => choose({ kind: 'PLANET', planetId })} />;
    case 'TAKING_BACK_MISSION': return <TakeBackMissionModal game={game} playerId={playerId} interaction={interactionState} onChoice={missionId => choose({ kind: 'MISSION', missionId })} onSkip={() => run({ type: 'SKIP' })} />;
    case 'DISCARDING_FOR_REVENUES': return <DiscardForRevenuesModal cards={CardSystem.getHandCards(player)} onConfirm={cardIds => choose({ kind: 'CARDS', cardIds })} />;
    case 'DISCARDING_FOR_TRIPLE_ACTION': return (
      <PassModal
        visible
        cards={tripleActionCards(player)}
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
};

/** Choix propres à l'extension : ses cartes, Arkhos, Amibe, Glyphides, jeton Signal */
export const ExpansionChoiceModals: React.FC<ExpansionModalProps> = props => {
  const { game, interactionState, handlers: { run, choose }, player } = props;
  return (
    <>
      {/* Arkhos : désactivation d'une carte Sécurité après un emplacement excédentaire */}
      {interactionState.type === 'DEACTIVATING_SECURITY' && (
        <SecurityDeactivationModal game={game} interaction={interactionState} onChoice={accepted => accepted ? choose({ kind: 'ACCEPT', accepted: true }) : run({ type: 'SKIP' })} />
      )}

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
        <SignalTokenModal game={game} tokens={game.players[game.currentPlayerIndex].signalTokens} onCard={cardId => choose({ kind: 'CARD', cardId })} onSkip={() => run({ type: 'SKIP' })} />
      )}

      {player.type === 'human' && <ExpansionCardModal {...props} />}
    </>
  );
};
