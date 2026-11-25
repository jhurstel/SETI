import React, { useState } from 'react';
import { Game, LifeTraceType, Player, XenolabTile } from '../../core/types';
import { Command } from '../../session/commands';
import { AgencySystem } from '../../systems/AgencySystem';
import { CardSystem } from '../../systems/CardSystem';
import { rewardSlotsOf, XENOLAB_TILES } from '../../core/agencyRules';
import { AgencyFace, FuturespanTokenIcon, XenolabTiles, XenolabTileState } from '../components/AgencyFace';
import { XENOLAB_COMMANDS } from './xenolabCommands';
import { ProbeSystem } from '../../systems/ProbeSystem';
import { ScanSystem } from '../../systems/ScanSystem';
import { TechnologySystem } from '../../systems/TechnologySystem';
import { agencyColor, agencyMissionPanel } from '../components/agencyFaceModel';
import { MissionPanelView, RichText } from '../components/CardFace';
import { HoverTooltip } from '../components/HoverTooltip';
import { SlotTooltip } from '../components/SlotTooltip';
import { CardTooltip } from '../components/CardTooltip';
import { ActionHexIcon } from '../components/GameIcons';
import { SLOT_COLORS } from '../styles/slotColors';
import { ChoiceModal, ChoiceOption } from '../modals/ChoiceModal';
import { ChoiceCardTile } from '../modals/CardPickModal';
import { setActiveTooltip } from '../tooltipStore';


/** Couleur d'une trace de vie, accordée (« une trace bleue ») */
const TRACE_NAMES: Record<string, string> = { [LifeTraceType.BLUE]: 'bleue', [LifeTraceType.YELLOW]: 'jaune', [LifeTraceType.RED]: 'rouge' };

/**
 * Emplacement d'une action de l'agence sur le plateau du joueur, comme ceux de l'ordinateur ou des missions : vert si
 * jouable (clic), estompé sinon, coché une fois utilisé ; son infobulle dit ce qu'il fait, et pourquoi il est indisponible
 */
const AgencySlot: React.FC<{
  icon: React.ReactNode;
  label: string;
  /** Ce que fait l'action (infobulle) */
  effect: React.ReactNode;
  state: 'available' | 'unavailable' | 'used' | 'idle';
  reason?: string;
  onClick?: () => void;
}> = ({ icon, label, effect, state, reason, onClick }) => {
  const tooltip = state === 'available'
    ? <SlotTooltip status="Disponible" statusColor={SLOT_COLORS.available} label="Effet" value={effect} note="Cliquez pour jouer cette action gratuite" />
    : state === 'used'
      ? <SlotTooltip status="Utilisée" statusColor={SLOT_COLORS.neutral} label="Effet" value={effect} note="De nouveau disponible au début de la prochaine manche" />
      : state === 'idle'
        ? <SlotTooltip status={label} statusColor={SLOT_COLORS.neutral} label="Effet" value={effect} />
        : <SlotTooltip status="Indisponible" statusColor={SLOT_COLORS.unavailable} label="Effet" value={effect} note={reason} />;
  return (
    <HoverTooltip content={tooltip} className={`seti-agency-action-slot ${state === 'idle' ? '' : state}${state === 'available' ? ' seti-flash-green' : ''}`}>
      <span role="button" tabIndex={state === 'available' ? 0 : -1} aria-disabled={state !== 'available'} aria-label={label}
        onClick={state === 'available' ? onClick : undefined}
        onKeyDown={e => { if (state === 'available' && (e.key === 'Enter' || e.key === ' ')) onClick?.(); }}>
        {icon}
      </span>
    </HoverTooltip>
  );
};

/** Texte d'une action avec ses symboles (infobulle et ligne de l'agence) */
const Effect: React.FC<{ text: string }> = ({ text }) => <RichText techs text={text} size={12} className="seti-agency-text" />;

/**
 * Agence du joueur sur son plateau (extension) : cadre à sa couleur autour des actions principales (`children`), son nom
 * (sa face en infobulle), et une 2e ligne avec ce qui se joue en plus : missions de l'agence (Cosmos, Helion), jeton
 * Futurespan (préparer, jouer la carte préparée), action gratuite une fois par manche. Les coûts réduits et les tuiles
 * Xenolab sont dessinés sur les actions principales (PlayerActions). Les choix passent par une fenêtre ; tout part en commande.
 */
export const PlayerAgency: React.FC<{
  game: Game;
  player: Player;
  /** Le joueur affiché est le joueur humain dont c'est le tour (actions possibles) */
  canAct: boolean;
  onCommand: (command: Command) => void;
  children?: React.ReactNode;
}> = ({ game, player, canAct, onCommand, children }) => {
  const [choosing, setChoosing] = useState<'swap-hand' | 'swap-row' | 'borrow' | 'park' | 'prepare' | null>(null);
  const [handCardId, setHandCardId] = useState<string>();
  const agency = AgencySystem.agencyOf(game, player);
  if (!agency || !player.agency) return <>{children}</>;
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
  // Mission de l'agence : emplacements recouverts (marqueur du joueur), réalisables (halo, clic = recouvrir)
  const mission = agencyMissionPanel(agency);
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
  const actionState = !canAct ? 'idle' : state.actionUsed ? 'used' : actionCheck.canUse ? 'available' : 'unavailable';
  const futurespan = state.futurespan;
  const prepared = futurespan?.card;
  const playPrepared = AgencySystem.canPlayPreparedCard(game, player.id);
  const parked = state.parkedTechIds?.length ?? 0;
  // Tuiles Xenolab : toujours visibles sur la 2e ligne ; pendant le tour du joueur, jouables (action principale au coût
  // réduit) ou estompées avec la raison du moteur
  const xenolabReason = (tile: XenolabTile): string | undefined => {
    if (player.hasPerformedMainAction) return 'Action principale déjà effectuée';
    switch (XENOLAB_TILES[tile].action) {
      case 'launch': return ProbeSystem.canLaunchProbe(game, player.id, true, false, true).reason;
      case 'scan': return ScanSystem.canScanSector(game, player.id, true, true).reason;
      default: return TechnologySystem.canResearchTech(game, player.id, true).reason;
    }
  };
  // Hors du tour du joueur : les tuiles gardent leur aspect (face active ou inactive), sans être jouables
  const xenolabTiles = state.xenolabActive
    ? Object.fromEntries((Object.keys(XENOLAB_TILES) as XenolabTile[]).map((tile): [XenolabTile, XenolabTileState] => {
      if (!state.xenolabActive!.includes(tile)) return [tile, { state: 'inactive', reason: `Nécessite une trace de vie ${TRACE_NAMES[XENOLAB_TILES[tile].trace]} pour réactiver` }];
      if (!canAct) return [tile, { state: 'idle', reason: 'Jouable pendant votre tour' }];
      // Raison du moteur, sans son détail entre parenthèses (« Limite de sondes atteinte »)
      const reason = xenolabReason(tile)?.replace(/\s*\(.*\)\s*$/, '');
      return [tile, reason ? { state: 'unavailable', reason } : { state: 'available', onClick: () => onCommand(XENOLAB_COMMANDS[tile]) }];
    }))
    : undefined;

  return (
    <div className="seti-agency-frame" data-tutorial="agency" style={{ '--agency-color': agencyColor(agency) } as React.CSSProperties}>
      <HoverTooltip content={<AgencyFace agency={agency} />} className="seti-agency-frame-name" below>{agency.name}</HoverTooltip>
      {children}
      {/* Avec des missions (Cosmos, Helion) : elles sur la moitié gauche, l'action gratuite centrée sur la moitié droite */}
      <div className={`seti-agency-line${mission ? ' with-mission' : ''}`}>
        {state.xenolabActive && <XenolabTiles size={30} tiles={xenolabTiles} />}
        {mission && <div className="card-face large seti-agency-mission"><MissionPanelView mission={mission} size={14} states={slotStates} /></div>}
        {futurespan && (prepared ? (
          // Carte préparée : jouée gratuitement en action principale quand le score atteint le jeton
          <span className="seti-agency-line-item">
            <AgencySlot icon={<ActionHexIcon kind="card" size={30} />} label="Jouer la carte préparée"
              effect={<>Jouer « {prepared.name} » gratuitement (case {futurespan.position}) <CardTooltip card={prepared} /></>}
              state={!canAct ? 'idle' : playPrepared.canPlay ? 'available' : 'unavailable'} reason={playPrepared.reason}
              onClick={() => onCommand({ type: 'PLAY_PREPARED_CARD' })} />
          </span>
        ) : (
          <span className="seti-agency-line-item">
            <AgencySlot icon={<FuturespanTokenIcon size={30} />} label="Préparer une carte (jeton Futurespan)"
              effect={<Effect text={agency.passiveText} />}
              state={!canAct ? 'idle' : hand.length > 0 ? 'available' : 'unavailable'} reason="Aucune carte en main"
              onClick={() => setChoosing('prepare')} />
          </span>
        ))}
        {agency.action && (
          <span className="seti-agency-line-item seti-agency-line-free">
            <AgencySlot icon={<span className="seti-agency-action-badge">{state.actionUsed ? '✓' : '1×'}</span>}
              label={`Action gratuite de ${agency.name}`} effect={<Effect text={agency.actionText} />}
              state={actionState} reason={actionCheck.reason} onClick={startAction} />
            {/* Helion : technologies posées à côté du plateau, sous son action */}
            {parked > 0 && <span className="seti-agency-line-text">{parked} technologie{parked > 1 ? 's' : ''} posée{parked > 1 ? 's' : ''}</span>}
          </span>
        )}
      </div>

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
