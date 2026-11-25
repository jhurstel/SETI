import React, { useState } from 'react';
import { Game, Player, XenolabTile } from '../../core/types';
import { Command } from '../../session/commands';
import { AgencySystem } from '../../systems/AgencySystem';
import { CardSystem } from '../../systems/CardSystem';
import { ProbeSystem } from '../../systems/ProbeSystem';
import { ScanSystem } from '../../systems/ScanSystem';
import { TechnologySystem } from '../../systems/TechnologySystem';
import { actionCost, rewardSlotsOf, XENOLAB_TILES } from '../../core/agencyRules';
import { AgencyFace } from '../components/AgencyFace';
import { BonusIcons } from '../components/BonusIcons';
import { ChoiceModal, ChoiceOption } from '../modals/ChoiceModal';
import { ChoiceCardTile } from '../modals/CardPickModal';
import { setActiveTooltip } from '../tooltipStore';

/** Libellés des tuiles Xenolab : action, couleur de trace qui la réactive */
const XENOLAB_LABELS: Record<XenolabTile, { action: string; trace: string }> = {
  launch: { action: 'Lancer une sonde', trace: 'bleue' },
  scan: { action: 'Scanner un secteur', trace: 'jaune' },
  research: { action: 'Rechercher une technologie', trace: 'rouge' },
};

/** Commande de chaque tuile Xenolab (action principale au coût réduit) */
const XENOLAB_COMMANDS: Record<XenolabTile, Command> = {
  launch: { type: 'LAUNCH_PROBE', xenolab: true },
  scan: { type: 'SCAN', xenolab: true },
  research: { type: 'RESEARCH_TECH', xenolab: true },
};

/**
 * Agence du joueur sur son plateau (extension) : face de l'agence et son action gratuite par manche, emplacements
 * Récompense, tuiles Xenolab (action principale au coût réduit), jeton Futurespan (préparer, puis jouer la carte),
 * technologies posées (Helion). Les choix (cartes, technologie) passent par une fenêtre ; tout part en commande.
 */
export const PlayerAgency: React.FC<{
  game: Game;
  player: Player;
  /** Le joueur affiché est le joueur humain dont c'est le tour (actions possibles) */
  canAct: boolean;
  onCommand: (command: Command) => void;
}> = ({ game, player, canAct, onCommand }) => {
  const [choosing, setChoosing] = useState<'swap-hand' | 'swap-row' | 'borrow' | 'park' | 'prepare' | null>(null);
  const [handCardId, setHandCardId] = useState<string>();
  const agency = AgencySystem.agencyOf(game, player);
  if (!agency || !player.agency) return null;
  const state = player.agency;
  const actionCheck = AgencySystem.canUseAction(game, player.id);
  const startAction = () => {
    const choice = AgencySystem.actionChoice(game, player);
    if (choice === 'swap') setChoosing('swap-hand');
    else if (choice) setChoosing(choice);
    else onCommand({ type: 'AGENCY_ACTION' });
  };
  const close = () => { setChoosing(null); setHandCardId(undefined); };
  const hand = CardSystem.getHandCards(player);
  const mainDone = player.hasPerformedMainAction;
  // Mission de l'agence : emplacements recouverts (marqueur du joueur), réalisables (halo, clic = recouvrir)
  const claimable = AgencySystem.claimableSlots(game, player.id).map(slot => slot.key);
  const slotStates = rewardSlotsOf(agency).map(slot => {
    const fulfillable = canAct && claimable.includes(slot.key);
    return {
      completed: (state.rewardSlots ?? []).includes(slot.key),
      fulfillable,
      markerColor: player.color,
      onClick: fulfillable ? () => onCommand({ type: 'CLAIM_AGENCY_SLOT', slot: slot.key }) : undefined,
    };
  });
  const xenolabCheck = (tile: XenolabTile) => {
    switch (XENOLAB_TILES[tile].action) {
      case 'launch': return ProbeSystem.canLaunchProbe(game, player.id, true, false, true).canLaunch;
      case 'scan': return ScanSystem.canScanSector(game, player.id, true, true).canScan;
      default: return TechnologySystem.canResearchTech(game, player.id, true).canResearch;
    }
  };

  return (
    <div className="seti-player-section seti-agency-section" data-tutorial="agency">
      <div className="seti-player-section-title">Agence</div>
      <AgencyFace agency={agency} compact actionUsed={state.actionUsed}
        onAction={canAct ? startAction : undefined}
        actionDisabledReason={canAct && !actionCheck.canUse && !state.actionUsed ? actionCheck.reason : undefined}
        slotStates={slotStates}>
        {state.xenolabActive && (
          <div className="seti-agency-tiles">
            {(Object.keys(XENOLAB_TILES) as XenolabTile[]).map(tile => {
              const active = state.xenolabActive!.includes(tile);
              // Coût réduit de la tuile, tel que le moteur le fait payer
              const cost = actionCost(game, player, XENOLAB_TILES[tile].action, true);
              return (
                <button key={tile} type="button" className={`seti-agency-tile ${active ? 'active' : 'inactive'}`}
                  disabled={!canAct || !active || mainDone || !xenolabCheck(tile)}
                  onClick={() => onCommand(XENOLAB_COMMANDS[tile])}
                  aria-label={`${XENOLAB_LABELS[tile].action} (tuile Xenolab)`}>
                  <span className="seti-agency-tile-name">{XENOLAB_LABELS[tile].action}</span>
                  {active
                    ? <BonusIcons bonus={{ credits: cost.credits || undefined, energy: cost.energy || undefined, media: cost.media || undefined }} size={14} empty={null} />
                    : <span className="seti-agency-tile-note">Trace {XENOLAB_LABELS[tile].trace} pour la réactiver</span>}
                </button>
              );
            })}
          </div>
        )}
        {state.futurespan && (
          <div className="seti-agency-futurespan">
            {state.futurespan.card ? (
              <>
                <span>Carte préparée : <strong>{state.futurespan.card.name}</strong> (case {state.futurespan.position})</span>
                <button type="button" className="seti-agency-tile active" disabled={!canAct || mainDone || !AgencySystem.canPlayPreparedCard(game, player.id).canPlay}
                  onClick={() => onCommand({ type: 'PLAY_PREPARED_CARD' })}>Jouer la carte préparée</button>
              </>
            ) : (
              <button type="button" className="seti-agency-tile active" disabled={!canAct || hand.length === 0} onClick={() => setChoosing('prepare')}>
                Préparer une carte (jeton Futurespan)
              </button>
            )}
          </div>
        )}
        {(state.parkedTechIds?.length ?? 0) > 0 && (
          <div className="seti-agency-row"><span className="seti-agency-label">Posées</span><span>{state.parkedTechIds!.length} technologie{state.parkedTechIds!.length > 1 ? 's' : ''} sans capacité</span></div>
        )}
      </AgencyFace>

      {(choosing === 'swap-hand' || choosing === 'prepare') && (
        <ChoiceModal wide title={choosing === 'prepare' ? 'Préparer une carte' : 'Échange : carte de votre main'}
          subtitle={choosing === 'prepare' ? 'La carte quitte votre main, face visible ; le jeton Futurespan avance selon son coût.' : 'Choisissez la carte à échanger.'}>
          {hand.map(card => (
            <ChoiceCardTile key={card.id} card={card} selected={false} highlightedAttribute="revenue" onHover={setActiveTooltip}
              onClick={() => {
                if (choosing === 'prepare') { onCommand({ type: 'PREPARE_CARD', cardId: card.id }); close(); }
                else { setHandCardId(card.id); setChoosing('swap-row'); }
              }} />
          ))}
          <ChoiceOption label="Annuler" onClick={close} />
        </ChoiceModal>
      )}
      {choosing === 'swap-row' && (
        <ChoiceModal wide title="Échange : carte de la rangée" subtitle="Elle prend la place de votre carte dans la rangée.">
          {game.decks.cardRow.map(card => (
            <ChoiceCardTile key={card.id} card={card} selected={false} highlightedAttribute="revenue" onHover={setActiveTooltip}
              onClick={() => { onCommand({ type: 'AGENCY_ACTION', params: { handCardId, rowCardId: card.id } }); close(); }} />
          ))}
          <ChoiceOption label="Annuler" onClick={close} />
        </ChoiceModal>
      )}
      {(choosing === 'borrow' || choosing === 'park') && (
        <ChoiceModal title={choosing === 'borrow' ? 'Emprunter une amélioration' : 'Poser une technologie'}
          subtitle={choosing === 'borrow' ? 'Vous utilisez son amélioration ce tour-ci, sans sa récompense.' : 'Elle compte toujours comme acquise, sans sa capacité ; vous réservez une carte.'}>
          {(choosing === 'borrow' ? AgencySystem.borrowableTechs(game, player) : AgencySystem.parkableTechs(player)).map(tech => (
            <ChoiceOption key={tech.id} label={`${tech.type} ${tech.name}`} detail={tech.description}
              onClick={() => { onCommand({ type: 'AGENCY_ACTION', params: { techId: tech.id } }); close(); }} />
          ))}
          <ChoiceOption label="Annuler" onClick={close} />
        </ChoiceModal>
      )}
    </div>
  );
};
