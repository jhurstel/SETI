import React, { useMemo, useRef, useState } from 'react';
import { CardNameText } from '../components/GlyphIcon';
import { GlyphCardSymbol } from '../components/GlyphCardSymbol';
import { AmoebaSectionSymbol, AmoebaSymbol } from '../components/AmoebaIcons';
import { OrganelleToken } from '../components/OrganelleToken';
import { PadlockIcon } from '../components/ArkhosIcons';
import { padlocksOf, securityCardOfColor } from '../../core/arkhos';
import { requirePlayer } from '../../core/players';
import { amoebaSectionName, amoebaState, sectionOrganelles } from '../../core/amoeba';
import { glyphRewards } from '../../core/glyphs';
import { InteractionState, Game, AlienBoardType, FinalScore, HistoryEntry, Bonus, Card, FreeActionType } from '../../core/types';
import { cardsWithSymbol, EXPANSION_FREE_ACTION_SYMBOLS, freeActionTimes, ownOrbiterPlanets, unaccomplishedMissions } from '../../core/expansionCards';
import { HistoryList } from '../HistoryBoardUI';
import { HistoryProgressBar } from '../components/HistoryProgressBar';
import { PlayerKindIcon } from '../components/PlayerKindIcon';
import { historyTimeline } from '../../core/historyTimeline';
import { ScoreManager } from '../../engine/ScoreManager';
import { ResourceSystem } from '../../systems/ResourceSystem';
import { CardSystem } from '../../systems/CardSystem';
import { ChoiceModal, ChoiceOption, ChoiceFooterButton, RefuseOrConfirmButton } from './ChoiceModal';
import { HoverTooltip } from '../components/HoverTooltip';
import { BonusIcons } from '../components/BonusIcons';
import { interactionSymbol } from '../components/InteractionSymbol';
import { CardPickModal, ChoiceCardTile } from './CardPickModal';
import { Tooltip } from '../Tooltip';
import { ResourceIcon, ActionHexIcon, CentaurienMessageIcon, TrophyIcon, RefuseIcon, TechTileIcon } from '../components/GameIcons';
import { LanderIcon } from '../components/ObjectiveSymbol';
import { SpeciesSystem } from '../../systems/SpeciesSystem';
import { effectString } from '../../core/cardEffects';
import { InteractionChoices } from '../../engine/InteractionChoices';
import { useCloseTooltipOnClick } from '../hooks/useCloseTooltipOnClick';

export const ConfirmModal = ({ visible, message, onConfirm, onCancel }: { visible: boolean, message: string, onConfirm: () => void, onCancel: () => void }) => {
  if (!visible) return null;
  return (
    <div className="seti-modal-overlay">
      <div className="seti-modal-content-small confirm-modal">
        <h3 className="confirm-modal-title">Attention</h3>
        <p className="confirm-modal-message">{message}</p>
        <div className="confirm-modal-actions">
          <button onClick={onCancel} className="confirm-modal-cancel">Annuler</button>
          <button onClick={onConfirm} className="confirm-modal-confirm">Continuer quand même</button>
        </div>
      </div>
    </div>
  );
};

export const CentaurienRewardModal = ({ game, interactionState, onChoice }: { game: Game, interactionState: InteractionState, onChoice: (index: number) => void }) => {
  if (interactionState.type !== 'CHOOSING_CENTAURIEN_REWARD') return null;

  const species = game.species.find(s => s.name === AlienBoardType.CENTAURIENS);
  if (!species || !species.message) return null;

  return (
    <ChoiceModal
      title={<span className="centaurien-reward-label"><CentaurienMessageIcon size={24} />Message Centaurien décodé</span>}
      subtitle="Choisissez une tuile Message encore disponible : sa récompense est gagnée immédiatement."
    >
      {/* Les 4 tuiles sur une ligne, en symboles, de même taille que les autres choix */}
      {species.message.map((token, index) => {
        const owner = token.claimedBy ? game.players.find(p => p.id === token.claimedBy) : undefined;
        return (
          <ChoiceOption
            key={index}
            icon={<BonusIcons bonus={token.bonus} size={26} />}
            label={`Tuile Message ${index + 1}`}
            detail={ResourceSystem.formatBonus(token.bonus).join(', ')}
            onClick={() => onChoice(index)}
            disabled={!token.isAvailable}
            disabledReason={owner ? <span>Déjà choisie par <strong style={{ color: owner.color }}>{owner.name}</strong></span> : 'Déjà choisie'}
          />
        );
      })}
    </ChoiceModal>
  );
};

/**
 * Spécimen Mascamite à prélever ou à étudier : les spécimens restants (face visible) des planètes permises,
 * avec leur récompense (gagnée à l'arrivée de la capsule en prélevant, tout de suite en étudiant).
 */
export const SpecimenModal = ({ game, interactionState, onChoice }: { game: Game, interactionState: InteractionState, onChoice: (planetId: string, tokenIndex: number) => void }) => {
  if (interactionState.type !== 'COLLECTING_SPECIMEN' && interactionState.type !== 'CONSULTING_SPECIMEN') return null;
  const collect = interactionState.type === 'COLLECTING_SPECIMEN';
  const playerId = game.players[game.currentPlayerIndex].id;
  const planets = InteractionChoices.specimenPlanets(game, playerId, interactionState)
    .map(id => game.board.planets.find(p => p.id === id))
    .filter((planet): planet is NonNullable<typeof planet> => !!planet?.mascamiteTokens?.length);
  if (planets.length === 0) return null;

  return (
    <ChoiceModal
      title={collect ? 'Prélever un spécimen Mascamite' : 'Étudier un spécimen Mascamite'}
      subtitle={collect
        ? 'Choisissez le spécimen à placer dans votre capsule : sa récompense est gagnée en le ramenant à destination.'
        : 'Choisissez le spécimen à étudier : sa récompense est gagnée immédiatement, le spécimen reste sur la planète.'}
    >
      {planets.flatMap(planet => planet.mascamiteTokens!.map((token, index) => (
        <ChoiceOption
          key={`${planet.id}-${index}`}
          icon={<BonusIcons bonus={token.bonus} size={26} />}
          label={planets.length > 1 ? `${planet.name} : spécimen ${index + 1}` : `Spécimen ${index + 1}`}
          detail={ResourceSystem.formatBonus(token.bonus).join(', ')}
          onClick={() => onChoice(planet.id, index)}
        />
      )))}
    </ChoiceModal>
  );
};

/** Missions déclenchées pendant le tour d'un autre joueur : un cercle à recouvrir, ou aucun */
export const MissionRequirementModal = ({ game, interactionState, onChoice }: { game: Game, interactionState: InteractionState, onChoice: (missionId?: string, requirementId?: string) => void }) => {
  if (interactionState.type !== 'CHOOSING_MISSION_REQUIREMENT') return null;
  const player = game.players.find(p => p.id === interactionState.playerId) ?? game.players[game.currentPlayerIndex];

  return (
    <ChoiceModal
      title="Mission déclenchée"
      subtitle="Pendant le tour d'un autre joueur, vous pouvez recouvrir un cercle d'une de vos missions (un seul)."
    >
      {interactionState.options.map(({ missionId, requirementId }) => {
        const mission = player.missions.find(m => m.id === missionId);
        const requirement = mission?.requirements.find(r => r.id === requirementId);
        const bonus = requirement ? CardSystem.evaluateMission(game, player.id, effectString(requirement), true) : null;
        return (
          <ChoiceOption
            key={`${missionId}-${requirementId}`}
            icon={bonus ? <BonusIcons bonus={bonus} size={26} empty={null} /> : undefined}
            label={mission?.name ?? missionId}
            detail={bonus ? ResourceSystem.formatBonus(bonus).join(', ') : undefined}
            onClick={() => onChoice(missionId, requirementId)}
          />
        );
      })}
      <ChoiceOption icon={<RefuseIcon size={26} />} label="Ne pas en profiter" detail="Aucun cercle recouvert" onClick={() => onChoice()} />
    </ChoiceModal>
  );
};

export const ExertienCardModal = ({ game, interactionState, onChoice }: { game: Game, interactionState: InteractionState, onChoice: (cardIds: string[]) => void }) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeTooltip, setActiveTooltip] = useState<{ content: React.ReactNode, rect: DOMRect } | null>(null);
  useCloseTooltipOnClick(() => setActiveTooltip(null));
  if (interactionState.type !== 'CHOOSING_EXERTIEN_CARD') return null;

  // Joueur qui choisit : celui de l'interaction (découverte des Exertiens pendant le tour d'un autre), sinon le joueur actif
  const player = game.players.find(p => p.id === interactionState.playerId) ?? game.players[game.currentPlayerIndex];
  const cards = player.cards.filter(c => CardSystem.isExertienCard(c));
  const cost = SpeciesSystem.exertienCardCost(game, interactionState.milestone);
  // Découverte : une carte par marqueur de découverte du joueur (count), sinon une seule
  const count = interactionState.count ?? 1;
  const canPay = player.credits >= cost * Math.max(1, selectedIds.length);
  const choose = (cardIds: string[]) => { setSelectedIds([]); setActiveTooltip(null); onChoice(cardIds); };
  const toggle = (cardId: string) => setSelectedIds(current => (current.includes(cardId)
    ? current.filter(id => id !== cardId)
    : count === 1 ? [cardId] : current.length < count ? [...current, cardId] : current));

  return (
    <>
      <ChoiceModal
        title={interactionState.milestone === 0 ? 'Découverte des Exertiens' : `Palier Exertien atteint (${interactionState.milestone} PV)`}
        subtitle={count > 1
          ? `Vous avez ${count} marqueurs de découverte : vous pouvez jouer jusqu'à ${count} cartes Exertiens face cachée. Leur DANGER s'ajoute au vôtre (actuellement ${player.danger || 0}).`
          : `Vous pouvez jouer une de vos cartes Exertiens face cachée${cost > 0 ? `, pour ${cost} crédit` : ''}. Son DANGER s'ajoute au vôtre (actuellement ${player.danger || 0}).`}
        status={count > 1 ? `Sélectionnées : ${selectedIds.length} / ${count}` : undefined}
        // Un seul bouton : « Ne pas jouer » tant qu'aucune carte n'est choisie, puis « Jouer »
        footer={<RefuseOrConfirmButton chosen={selectedIds.length > 0} refuseLabel="Ne pas jouer" onRefuse={() => choose([])}
          confirmLabel="Jouer" onConfirm={() => choose(selectedIds)} confirmDisabled={!canPay}
          confirmIcon={<>
            <ResourceIcon kind="anyCard" amount={selectedIds.length} size={22} />
            {cost > 0 && <ResourceIcon kind="credit" amount={-cost * selectedIds.length} size={22} />}
          </>} />}
        wide
      >
        {cards.map(card => (
          <ChoiceCardTile
            key={card.id}
            card={card}
            selected={selectedIds.includes(card.id)}
            highlightedAttribute="freeAction"
            onClick={() => toggle(card.id)}
            onHover={setActiveTooltip}
          />
        ))}
      </ChoiceModal>
      {activeTooltip && <Tooltip content={activeTooltip.content} targetRect={activeTooltip.rect} />}
    </>
  );
};

export const MediaOrMoveModal = ({ onChoice }: { onChoice: (choice: 'MEDIA' | 'MOVE') => void }) => (
  <ChoiceModal title="Assistance gravitationnelle" subtitle="En arrivant sur cette planète, choisissez votre bonus.">
    <ChoiceOption icon={<ResourceIcon kind="media" amount={1} size={28} />} label="1 Média" onClick={() => onChoice('MEDIA')} />
    <ChoiceOption icon={<ResourceIcon kind="movement" amount={1} size={28} />} label="1 Déplacement" detail="gratuit" onClick={() => onChoice('MOVE')} />
  </ChoiceModal>
);

/** Observation II : option grisée avec sa raison quand elle est impossible (ScanSystem.observationAvailability) */
export const Observation2Modal = ({ onChoice, reason }: { onChoice: (accepted: boolean) => void, reason?: string }) => (
  <ChoiceModal title="Observation II" subtitle="Défausser un Média pour marquer un signal supplémentaire dans le secteur de Mercure ?">
    <ChoiceOption icon={<TechTileIcon techId="observation-2" width={30} height={42} />} label="Oui" detail="−1 Média, +1 signal (Mercure)" onClick={() => onChoice(true)} disabled={!!reason} disabledReason={reason} />
    <ChoiceOption icon={<RefuseIcon size={26} />} label="Non" onClick={() => onChoice(false)} />
  </ChoiceModal>
);

export const Observation3Modal = ({ onChoice, reason }: { onChoice: (accepted: boolean) => void, reason?: string }) => (
  <ChoiceModal title="Observation III" subtitle="Défausser une carte de votre main pour marquer un signal supplémentaire ?">
    <ChoiceOption icon={<TechTileIcon techId="observation-3" width={30} height={42} />} label="Oui" detail="une carte de la main pour son signal" onClick={() => onChoice(true)} disabled={!!reason} disabledReason={reason} />
    <ChoiceOption icon={<RefuseIcon size={26} />} label="Non" onClick={() => onChoice(false)} />
  </ChoiceModal>
);

/** Défausser 1 Token pour le gain d'une carte (ET.24, ET.25, ET.28) ; ET.25 revient tant qu'il reste des tokens */
/**
 * Jeton Signal pendant l'action Scanner (extension) : une carte de la rangée par option (signal dans le secteur de sa
 * couleur), ou ne pas l'utiliser
 */
export const SignalTokenModal = ({ game, tokens, onCard, onSkip }: { game: Game, tokens: number, onCard: (cardId: string) => void, onSkip: () => void }) => (
  <ChoiceModal title="Jeton Signal" subtitle={`Défausser 1 jeton Signal pour une carte de plus de la rangée ? (${tokens} jeton${tokens > 1 ? 's' : ''})`}>
    {game.decks.cardRow.map(card => (
      <ChoiceOption key={card.id} icon={<BonusIcons bonus={{ signals: [{ amount: 1, scope: card.scanSector }] }} size={28} empty={null} />} label={card.name} detail={`Signal ${card.scanSector}`} onClick={() => onCard(card.id)} />
    ))}
    <ChoiceOption icon={<RefuseIcon size={26} />} label="Ne pas utiliser de jeton" onClick={onSkip} />
  </ChoiceModal>
);

/** Arkhos : emplacement excédentaire marqué, désactiver (ou non) la carte Sécurité de sa couleur */
export const SecurityDeactivationModal = ({ game, interaction, onChoice }: { game: Game, interaction: Extract<InteractionState, { type: 'DEACTIVATING_SECURITY' }>, onChoice: (accepted: boolean) => void }) => {
  const player = requirePlayer(game, interaction.playerId ?? game.players[game.currentPlayerIndex].id);
  const card = securityCardOfColor(player, interaction.color);
  const padlocks = padlocksOf(player);
  return (
    <ChoiceModal title="Arkhos : carte Sécurité" subtitle={`Vous avez marqué un emplacement excédentaire ${interaction.color.toLowerCase()} d'Arkhos : vous pouvez désactiver votre carte Sécurité de cette couleur. Elle vaut 1 cadenas et entre dans votre main.`}>
      <ChoiceOption icon={<PadlockIcon size={28} amount={padlocks + 1} open />} label={`Désactiver « ${card?.name ?? 'carte Sécurité'} »`}
        detail={`${padlocks + 1} cadenas ; la carte entre en main (action gratuite : 1 exploration mineure)`} onClick={() => onChoice(true)} />
      <ChoiceOption icon={<RefuseIcon size={26} />} label="Laisser la carte active" detail={`${padlocks} cadenas`} onClick={() => onChoice(false)} />
    </ChoiceModal>
  );
};

/** Amibe (ET.74) : marqueur des pistes de l'Amibe à retirer ; chaque option montre les organites de la section de sa couleur */
export const AmoebaMarkerModal = ({ game, interaction, onChoice }: { game: Game, interaction: Extract<InteractionState, { type: 'REMOVING_AMOEBA_MARKER' }>, onChoice: (index: number) => void }) => {
  const board = game.board.alienBoards.find(b => b.speciesId === AlienBoardType.AMIBE);
  const state = amoebaState(game);
  return (
    <ChoiceModal title="Essais en Conditions Extrêmes" subtitle="Retirez un de vos marqueurs des pistes de l'Amibe : sa case redevient libre et vous gagnez les organites de la section de sa couleur.">
      {interaction.traceIds.map((id, index) => {
        const trace = board?.lifeTraces.find(t => t.id === id);
        if (!trace) return null;
        const organelles = state ? sectionOrganelles(state, trace.type) : [];
        return (
          <ChoiceOption key={id}
            icon={<span className="seti-glyph-name"><AmoebaSectionSymbol color={trace.type} size={28} />{organelles.map(o => <OrganelleToken key={o.organelle.id} bonus={o.organelle.bonus} size={28} />)}</span>}
            label={`Marqueur ${amoebaSectionName(trace.type)}, case ${(trace.slotIndex ?? 0) + 1}`}
            detail={organelles.length > 0 ? organelles.map(o => ResourceSystem.formatBonus(o.organelle.bonus).join(', ')).join(' ; ') : 'Aucun organite dans la section'}
            onClick={() => onChoice(index)} />
        );
      })}
    </ChoiceModal>
  );
};

/** Amibe : organite de la section d'un symbole Amibe de carte (son bonus, puis il mute) */
export const OrganelleChoiceModal = ({ game, interaction, onChoice }: { game: Game, interaction: Extract<InteractionState, { type: 'CHOOSING_ORGANELLE' }>, onChoice: (index: number) => void }) => {
  const slots = amoebaState(game)?.slots ?? [];
  return (
    <ChoiceModal title={<span className="seti-glyph-name"><AmoebaSymbol color={interaction.color} size={24} /> Symbole Amibe {amoebaSectionName(interaction.color)}</span>}
      subtitle={`Choisissez un organite de la section ${amoebaSectionName(interaction.color)} : vous gagnez son bonus, puis il mute.`}>
      {interaction.organelleIds.map((id, index) => {
        const organelle = slots.find(o => o?.id === id);
        if (!organelle) return null;
        return <ChoiceOption key={id} icon={<OrganelleToken bonus={organelle.bonus} size={34} />} label={ResourceSystem.formatBonus(organelle.bonus).join(', ')} onClick={() => onChoice(index)} />;
      })}
    </ChoiceModal>
  );
};

/** Carte Glyphides : choix d'un des deux groupes de symboles (chaque symbole rapporte la ressource de son emplacement déchiffré) */
export const GlyphGroupModal = ({ game, interaction, onChoice }: { game: Game, interaction: Extract<InteractionState, { type: 'CHOOSING_GLYPH_GROUP' }>, onChoice: (index: number) => void }) => (
  <ChoiceModal title={<CardNameText name={interaction.cardName} />} subtitle="Choisissez un groupe : chaque symbole déchiffré rapporte la ressource de son emplacement, les autres rien.">
    {interaction.groups.map((group, index) => {
      const { rewards } = glyphRewards(game, group);
      return (
        <ChoiceOption key={index}
          icon={<span className="seti-glyph-name">{group.flatMap(g => Array.from({ length: g.amount }, (_, i) => <GlyphCardSymbol key={`${g.symbol}-${i}`} symbol={g.symbol} size={26} />))}</span>}
          label={group.map(g => `${g.amount} ${g.symbol}`).join(' et ')}
          detail={rewards.length > 0 ? ResourceSystem.formatBonus(ResourceSystem.mergeBonuses(...rewards)).join(', ') : 'Aucun symbole déchiffré : rien'}
          onClick={() => onChoice(index)} />
      );
    })}
  </ChoiceModal>
);

export const TokenDiscardModal = ({ interaction, tokens, onChoice }: { interaction: Extract<InteractionState, { type: 'DISCARDING_TOKEN' }>, tokens: number, onChoice: (accepted: boolean) => void }) => (
  <ChoiceModal title={interaction.cardName} subtitle={`Défausser 1 Token pour gagner ${interaction.rewardText} ? (${tokens} Token${tokens > 1 ? 's' : ''})`}>
    <ChoiceOption icon={<ResourceIcon kind="token" amount={1} size={28} />} label="Défausser 1 Token" detail={`+${interaction.rewardText}`} onClick={() => onChoice(true)} disabled={tokens < 1} disabledReason="Aucun token" />
    <ChoiceOption icon={interaction.then ? <LanderIcon size={26} /> : <RefuseIcon size={26} />} label={interaction.then ? 'Arrêter et gagner 1 Atterrissage' : 'Non'} onClick={() => onChoice(false)} />
  </ChoiceModal>
);

/**
 * Avertissement à l'ouverture du placement d'une trace de vie quand la piste des espèces découvertes ne peut pas
 * la recevoir (SpeciesSystem.speciesTrackWarning) : il ne reste que les triangles. Les deux boutons ferment
 * l'avertissement, le joueur pose ensuite sa trace sur le plateau. Affiché une fois par action (séquence) et par message :
 * l'interaction est recréée à chaque rendu, elle ne peut pas servir de clé.
 */
export const LifeTraceTrackWarning = ({ game, interactionState }: { game: Game, interactionState: InteractionState }) => {
  const [dismissedKey, setDismissedKey] = useState<string>();
  const warning = useMemo(() => {
    if (interactionState.type !== 'PLACING_LIFE_TRACE') return undefined;
    const playerId = interactionState.playerId ?? game.players[game.currentPlayerIndex].id;
    return SpeciesSystem.speciesTrackWarning(game, playerId, interactionState);
  }, [game, interactionState]);
  const key = `${interactionState.sequenceId ?? ''}|${warning ?? ''}`;
  const close = () => setDismissedKey(key);
  return <ConfirmModal visible={!!warning && dismissedKey !== key} message={warning ?? ''} onConfirm={close} onCancel={close} />;
};

/** Observation IV : chaque bonus grisé avec sa raison s'il est impossible ; on peut y renoncer */
export const Observation4Modal = ({ onChoice, onRefuse, probeReason, moveReason }: { onChoice: (choice: 'PROBE' | 'MOVE') => void, onRefuse: () => void, probeReason?: string, moveReason?: string }) => (
  <ChoiceModal title="Observation IV" subtitle="Choisissez votre bonus.">
    <ChoiceOption icon={<ActionHexIcon kind="launch" size={26} />} label="Lancer une sonde" detail="−1 Énergie" onClick={() => onChoice('PROBE')} disabled={!!probeReason} disabledReason={probeReason} />
    <ChoiceOption icon={<ResourceIcon kind="movement" amount={1} size={28} />} label="1 Déplacement" onClick={() => onChoice('MOVE')} disabled={!!moveReason} disabledReason={moveReason} />
    <ChoiceOption icon={<RefuseIcon size={26} />} label="Non" onClick={onRefuse} />
  </ChoiceModal>
);

/** Un bonus découpé en gains d'un seul type (une tuile chacun) : PV, crédits…, un signal par secteur visé */
const splitBonus = (bonus?: Bonus): Bonus[] => {
  if (!bonus) return [];
  return Object.entries(bonus).flatMap(([key, value]) => (key === 'signals' && Array.isArray(value)
    ? value.map(signal => ({ signals: [signal] }) as Bonus)
    : [{ [key]: value } as Bonus]));
};

export const BonusChoiceModal =({ interactionState, onChoice, onFinish, unavailable }: { interactionState: InteractionState, onChoice: (idx: number) => void, onFinish: () => void, unavailable?: (state: InteractionState) => string | undefined }) => {
  if (interactionState.type !== 'CHOOSING_BONUS_ACTION') return null;
  const allDone = interactionState.choices.every(c => c.done);
  return (
    <ChoiceModal
      title="Récompenses"
      subtitle={interactionState.bonusesSummary}
      footer={allDone ? <ChoiceFooterButton onClick={onFinish}>Terminer</ChoiceFooterButton> : undefined}
    >
      {/* Gains appliqués d'office (PV, ressources, signal dans un secteur imposé…) : grisés, déjà faits */}
      {splitBonus(interactionState.autoGains).map((gain, idx) => (
        <ChoiceOption key={`auto-${idx}`} icon={<BonusIcons bonus={gain} size={26} empty={null} />} label={ResourceSystem.formatBonus(gain).join(', ')}
          detail="Gagné automatiquement" onClick={() => {}} done />
      ))}
      {/* Récompense devenue impossible (Observation III sans carte en main…) : grisée, avec sa raison */}
      {interactionState.choices.map((choice, idx) => {
        const reason = choice.done ? undefined : unavailable?.(choice.state);
        return <ChoiceOption key={choice.id} icon={interactionSymbol(choice.state)} label={choice.label} onClick={() => onChoice(idx)} done={choice.done}
          disabled={!!reason} disabledReason={reason} />;
      })}
      {/* Renoncer aux récompenses qui restent */}
      {!allDone && <ChoiceOption icon={<RefuseIcon size={26} />} label="Ne rien faire d'autre" detail="Renoncer aux récompenses restantes" onClick={onFinish} />}
    </ChoiceModal>
  );
};

/** Infobulle d'une case du décompte : une ligne par élément, puis le total */
/** Ligne d'un tableau de décompte : libellé, calcul éventuel, valeur */
type ScoreRow = { label: string; detail?: string; value: string; negative?: boolean; calc?: string };

/** « Libellé : 3 × 5 PV = 15 PV » → libellé, calcul « 3 × 5 PV », valeur « 15 PV » (détails enregistrés en texte par le moteur) */
const parseDetail = (line: string): ScoreRow => {
  const sep = line.indexOf(' : ');
  if (sep < 0) return { label: line, value: '' };
  const label = line.slice(0, sep);
  const rest = line.slice(sep + 3);
  const eq = rest.lastIndexOf(' = ');
  const value = eq < 0 ? rest : rest.slice(eq + 3);
  // « condition non remplie » : explication en gris, aucun point
  if (!/\d/.test(value)) return { label, detail: value, value: '0 PV' };
  return { label, detail: eq < 0 ? undefined : rest.slice(0, eq), value, negative: value.startsWith('−') };
};

/** Tableau d'une infobulle de l'écran de fin, avec une ligne Total (colonne de calcul seulement si utile) */
const ScoreTable = ({ title, rows, total, empty = 'Aucun', typeColumn = false }: { title: string; rows: ScoreRow[]; total?: string; empty?: string; typeColumn?: boolean }) => {
  const withDetail = rows.some(row => row.detail);
  const columns = 2 + (withDetail ? 1 : 0);
  return (
    <table className="seti-score-table">
      <thead><tr><th colSpan={columns}>{title}</th></tr></thead>
      <tbody>
        {rows.length === 0 && <tr><td colSpan={columns} className="empty">{empty}</td></tr>}
        {rows.map((row, i) => (
          <tr key={i}>
            <td className={typeColumn ? 'detail' : undefined}>{row.label}</td>
            {withDetail && <td className={typeColumn ? undefined : 'detail'}>{row.detail}{row.calc && <span className="seti-score-calc"> {row.calc}</span>}</td>}
            <td className={`value ${row.negative ? 'negative' : ''}`}>{row.value}</td>
          </tr>
        ))}
      </tbody>
      {total !== undefined && <tfoot><tr><td colSpan={columns - 1}>Total</td><td className="value">{total}</td></tr></tfoot>}
    </table>
  );
};

const pv = (n: number) => `${n} PV`;

/** Infobulle d'une catégorie (tuiles objectif, cartes fin de partie) */
const categoryTooltip = (title: string, lines: string[] | undefined, total: number, label: (text: string) => string = text => text) => (
  <ScoreTable title={title} rows={(lines || []).map(parseDetail).map(row => ({ ...row, label: label(row.label) }))} total={pv(total)} />
);

/** Tuile objectif : nom et face (« Technologies A ») ; les anciennes sauvegardes notaient le marqueur entre parenthèses */
const objectiveLabel = (game: Game) => (text: string) => {
  const name = text.replace(/\s*\([^)]*marqueur\)/, '');
  const tile = game.board?.objectiveTiles?.find(t => t.name === name);
  return tile ? `${tile.name} ${tile.side}` : name;
};

/** Infobulle de la colonne Espèces : le danger d'abord, puis les cartes d'espèces (espèce, carte, PV) et la pénalité */
const speciesTooltip = (score: FinalScore) => {
  // « Exertiens — Navette des Confins : 14 PV » : espèce, carte, PV (une condition non remplie vaut 0 PV)
  const cardRows: ScoreRow[] = (score.details?.speciesBonuses || []).map(line => {
    const row = parseDetail(line);
    const [species, card] = row.label.includes(' — ') ? row.label.split(' — ') : ['', row.label];
    return { label: species, detail: card, value: row.value };
  });
  // Pénalité calculée sur le total avant pénalité
  if (score.dangerPenalty > 0) cardRows.push({ label: 'Exertiens', detail: 'Pénalité', calc: `−10 % × ${pv(score.finalScore + score.dangerPenalty)}`, value: `−${pv(score.dangerPenalty)}`, negative: true });
  // « Carte Navette des Confins : danger 6 », « Marqueur rouge : danger 2 » : type, nom, danger
  // (anciennes sauvegardes : « Marqueurs sur la piste Exertiens : danger 3 », tous marqueurs confondus)
  const dangerRows: ScoreRow[] = (score.details?.danger || []).map(parseDetail).filter(r => !r.negative).map(r => {
    const match = r.label.match(/^(Carte|Marqueurs?)\s+(.*)$/);
    const type = match ? match[1] : '';
    const name = match ? match[2] : r.label;
    return { label: type === 'Carte' ? 'Carte' : type ? 'Marqueur' : '', detail: /piste Exertiens/.test(name) ? 'Plateau Exertien' : name, value: r.value.replace(/^danger\s*/, '') };
  });
  return (
    <div className="endgame-score-details">
      {(dangerRows.length > 0 || score.danger > 0) && (
        <ScoreTable title="Danger Exertien" rows={dangerRows} typeColumn total={`Danger ${score.danger}`} />
      )}
      <ScoreTable title="Cartes espèces" rows={cardRows} typeColumn total={pv(score.categories.speciesBonuses + score.categories.exertienCards - score.dangerPenalty)} />
    </div>
  );
};

/** Infobulle du total : les 4 colonnes précédentes (Base, Obj., Fin, Esp.) */
const totalTooltip = (score: FinalScore) => {
  const rows: ScoreRow[] = [
    { label: 'Score avant décompte', value: pv(score.baseScore) },
    { label: 'Tuiles objectif', value: pv(score.categories.objectiveTiles) },
    { label: 'Cartes fin de partie', value: pv(score.categories.missionEndGame) },
    { label: 'Espèces', value: pv(score.categories.speciesBonuses + score.categories.exertienCards - score.dangerPenalty) },
  ];
  return <ScoreTable title="Score final" rows={rows} total={pv(score.finalScore)} />;
};

/** Fenêtre de fin de partie : décompte final, puis l'historique complet de la partie (défilant) */
export const EndGameModal = ({ game, historyLog, setActiveTooltip }: { game: Game, historyLog: HistoryEntry[], setActiveTooltip: (tooltip: { content: React.ReactNode, rect: DOMRect } | null) => void }) => {
  const historyRef = useRef<HTMLDivElement>(null);
  const timeline = useMemo(() => historyTimeline(historyLog), [historyLog]);
  // Clic sur un trait de la barre : l'historique défile jusqu'au début du tour (ou de la manche)
  const scrollToEntry = (entryIndex: number) => {
    const container = historyRef.current;
    const target = container?.querySelector<HTMLElement>(`[data-history-index="${entryIndex}"]`);
    if (container && target) container.scrollTo({ top: container.scrollTop + target.getBoundingClientRect().top - container.getBoundingClientRect().top, behavior: 'smooth' });
  };
  // Décompte calculé une fois par le moteur (TurnManager.endRound → ScoreManager.applyFinalScoring).
  // Anciennes sauvegardes sans décompte enregistré : seul le score final est connu.
  const emptyCategories = { missionEndGame: 0, objectiveTiles: 0, speciesBonuses: 0, exertienCards: 0, total: 0 };
  const finalScores: FinalScore[] = game.finalScores ?? game.players.map(p => ({
    playerId: p.id, baseScore: p.score, categories: emptyCategories, revealedExertienCards: [], danger: 0, dangerPenalty: 0, finalScore: p.score,
  }));
  const rows = finalScores
    .map(score => ({ score, player: game.players.find(p => p.id === score.playerId)! }))
    .sort((a, b) => b.score.finalScore - a.score.finalScore);

  const winners = ScoreManager.determineWinner(finalScores).map(id => game.players.find(p => p.id === id)!);
  // « Voir le plateau » : la fenêtre se cache le temps de regarder le plateau, puis « Revoir le résumé » la rouvre
  const [minimized, setMinimized] = useState(false);

  return (
    <>
    <button className={`seti-minimize-modal-btn endgame ${minimized ? 'minimized' : ''}`} onClick={() => setMinimized(!minimized)}>
      {minimized ? 'Revoir le résumé' : 'Voir le plateau'}
    </button>
    {!minimized && (
    <div className="seti-endgame-overlay">
      <div className="seti-endgame-modal">
        <div className="seti-endgame-header">
          <h1>FIN DE PARTIE</h1>
        </div>

        <div className="seti-endgame-scores">
          <div className="seti-endgame-row header">
            <div className="col-rank">#</div>
            <div className="col-player">Joueur</div>
            <div className="col-score"><HoverTooltip tap content="Score avant le décompte final">Base</HoverTooltip></div>
            <div className="col-score"><HoverTooltip tap content="Tuiles Score dorées">Obj.</HoverTooltip></div>
            <div className="col-score"><HoverTooltip tap content="Cartes Fin de partie">Fin</HoverTooltip></div>
            <div className="col-score"><HoverTooltip tap content="Espèces : cartes Exertiens et pénalité de danger">Esp.</HoverTooltip></div>
            <div className="col-total">Total</div>
          </div>

          {rows.map(({ score, player }, index) => (
            <div key={player.id} className="seti-endgame-row">
              <div className="col-rank">{index + 1}</div>
              <div className="col-player" style={{ color: player.color }}><PlayerKindIcon player={player} /> {player.name}
                {winners.some(w => w.id === player.id) && <HoverTooltip tap content={winners.length > 1 ? 'Vainqueur ex aequo' : 'Vainqueur'} className="seti-endgame-trophy"><TrophyIcon /></HoverTooltip>}
              </div>
              <div className="col-score"><HoverTooltip tap content="Score avant le décompte final">{score.baseScore}</HoverTooltip></div>
              <div className="col-score"><HoverTooltip tap content={categoryTooltip('Tuiles objectif', score.details?.objectiveTiles, score.categories.objectiveTiles, objectiveLabel(game))}>{score.categories.objectiveTiles}</HoverTooltip></div>
              <div className="col-score"><HoverTooltip tap content={categoryTooltip('Cartes fin de partie', score.details?.missionEndGame, score.categories.missionEndGame)}>{score.categories.missionEndGame}</HoverTooltip></div>
              <div className="col-score" style={score.dangerPenalty > 0 ? { color: '#ff6b6b' } : undefined}>
                <HoverTooltip tap content={speciesTooltip(score)}>{score.categories.speciesBonuses + score.categories.exertienCards - score.dangerPenalty}</HoverTooltip>
              </div>
              <div className="col-total"><HoverTooltip tap content={totalTooltip(score)}>{score.finalScore}</HoverTooltip></div>
            </div>
          ))}
        </div>

        <div className="seti-endgame-history">
          {/* Titre puis résumé de la partie (barre des tours), au-dessus du séparateur */}
          <div className="seti-endgame-history-title">
            Historique de la partie
            <HistoryProgressBar rounds={timeline} maxRounds={game.maxRounds} players={game.players} onSelect={scrollToEntry} />
          </div>
          <div className="seti-endgame-history-content seti-thin-scroll" ref={historyRef}>
            <HistoryList historyLog={historyLog} game={game} setActiveTooltip={setActiveTooltip} />
          </div>
        </div>

        <button className="seti-endgame-btn" onClick={() => window.location.reload()}>
          Nouvelle Partie
        </button>
      </div>
    </div>
    )}
    </>
  );
};

// --- Cartes de l'extension (main_ext1.csv) ---

const FREE_ACTION_ICON: Record<string, 'media' | 'data' | 'movement'> = { [FreeActionType.MEDIA]: 'media', [FreeActionType.DATA]: 'data', [FreeActionType.MOVEMENT]: 'movement' };
const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;

/** EXT.2 : symbole d'action gratuite choisi ; chaque carte de la main qui le porte est révélée et rapporte son gain */
export const FreeActionSymbolModal = ({ game, playerId, onChoice }: { game: Game, playerId: string, onChoice: (index: number) => void }) => {
  const player = requirePlayer(game, playerId);
  return (
    <ChoiceModal title="Satellites TDRS" subtitle="Choisissez un symbole d'action gratuite : révélez les cartes de votre main qui le portent, et gagnez son gain pour chacune.">
      {EXPANSION_FREE_ACTION_SYMBOLS.map((symbol, index) => {
        const count = cardsWithSymbol(player, symbol).length;
        const gain = freeActionTimes(symbol, count) ?? {};
        return (
          <ChoiceOption key={symbol} icon={<ResourceIcon kind={FREE_ACTION_ICON[symbol]} amount={count} size={28} />} label={symbol}
            detail={count > 0 ? `${plural(count, 'carte')} : ${ResourceSystem.formatBonus(gain).join(', ')}` : 'Aucune carte de votre main : rien'}
            onClick={() => onChoice(index)} />
        );
      })}
    </ChoiceModal>
  );
};

/** EXT.17 : nombre de crédits dépensés (compteur, de 0 à tous ses crédits), chacun pour des PV et des Médias */
export const SpendCreditsModal = ({ game, playerId, interaction, onChoice }: { game: Game, playerId: string, interaction: Extract<InteractionState, { type: 'SPENDING_CREDITS' }>, onChoice: (credits: number) => void }) => {
  const credits = requirePlayer(game, playerId).credits;
  const [count, setCount] = useState(Math.min(1, credits));
  const gain: Bonus = { pv: count * interaction.pv, media: count * interaction.media };
  return (
    <ChoiceModal title="Couverture Médiatique Payante" subtitle={`Pour chaque crédit dépensé, gagnez ${interaction.pv} PV et ${plural(interaction.media, 'Média')}.`}
      status={`${plural(count, 'crédit')} sur ${credits} : ${count > 0 ? ResourceSystem.formatBonus(gain).join(', ') : 'aucun gain'}`}
      footer={count > 0
        ? <ChoiceFooterButton onClick={() => onChoice(count)} icon={<BonusIcons bonus={gain} size={20} empty={null} />}>{`Dépenser ${plural(count, 'crédit')}`}</ChoiceFooterButton>
        : <ChoiceFooterButton onClick={() => onChoice(0)} icon={<RefuseIcon size={20} />}>Ne rien dépenser</ChoiceFooterButton>}>
      <ChoiceOption icon={<ResourceIcon kind="credit" amount={-1} size={28} />} label="Un crédit de moins" onClick={() => setCount(n => n - 1)} disabled={count === 0} disabledReason="Aucun crédit dépensé" />
      <ChoiceOption icon={<ResourceIcon kind="credit" amount={1} size={28} />} label="Un crédit de plus" onClick={() => setCount(n => n + 1)} disabled={count >= credits} disabledReason="Vous n'avez pas plus de crédits" />
      <ChoiceOption icon={<ResourceIcon kind="credit" amount={credits} size={28} />} label="Tous vos crédits" onClick={() => setCount(credits)} disabled={count >= credits} disabledReason="Vous dépensez déjà tous vos crédits" />
    </ChoiceModal>
  );
};

/** EXT.19 : planète dont l'orbiteur redevient une sonde sur la case de la planète */
export const OrbiterToProbeModal = ({ game, playerId, onChoice }: { game: Game, playerId: string, onChoice: (planetId: string) => void }) => (
  <ChoiceModal title="Nouvelle Mission" subtitle="Retirez un de vos orbiteurs : il redevient une sonde sur la case de sa planète (hors limite de sondes).">
    {ownOrbiterPlanets(game, playerId).map(planetId => (
      <ChoiceOption key={planetId} icon={<ActionHexIcon kind="orbit" size={28} />} label={game.board.planets.find(p => p.id === planetId)?.name ?? planetId}
        detail="L'orbiteur redevient une sonde" onClick={() => onChoice(planetId)} />
    ))}
  </ChoiceModal>
);

/** EXT.29 : mission non accomplie reprise en main (ses cercles sont retirés), pour la récompense de la carte */
export const TakeBackMissionModal = ({ game, playerId, interaction, onChoice, onSkip }: { game: Game, playerId: string, interaction: Extract<InteractionState, { type: 'TAKING_BACK_MISSION' }>, onChoice: (missionId: string) => void, onSkip: () => void }) => (
  <ChoiceModal title="Mission Abandonnée" subtitle={`Reprenez en main une de vos missions dont aucun cercle n'est recouvert, et gagnez ${ResourceSystem.formatBonus(interaction.reward).join(', ')}.`}>
    {unaccomplishedMissions(requirePlayer(game, playerId)).map(mission => (
      <ChoiceOption key={mission.id} icon={<BonusIcons bonus={interaction.reward} size={26} empty={null} />} label={mission.name}
        detail="La carte revient en main" onClick={() => onChoice(mission.id)} />
    ))}
    <ChoiceOption icon={<RefuseIcon size={26} />} label="Ne reprendre aucune mission" detail="Aucun gain" onClick={onSkip} />
  </ChoiceModal>
);

/** EXT.28 : cartes de la main défaussées, chacune pour son revenu (aucune acceptée) */
export const DiscardForRevenuesModal = ({ cards, onConfirm }: { cards: Card[], onConfirm: (cardIds: string[]) => void }) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const toggle = (cardId: string) => setSelectedIds(ids => ids.includes(cardId) ? ids.filter(id => id !== cardId) : [...ids, cardId]);
  return (
    <CardPickModal
      title="Restructuration"
      subtitle="Défaussez autant de cartes de votre main que vous voulez : chacune vous rapporte une fois la ressource de son revenu."
      cards={cards}
      selectedIds={selectedIds}
      onToggle={toggle}
      highlightedAttribute="revenue"
      status={`Sélectionnées : ${selectedIds.length} / ${cards.length}`}
      confirmLabel="Défausser"
      refuseLabel="Ne rien défausser"
      canConfirm
      onConfirm={() => onConfirm(selectedIds)}
    />
  );
};
