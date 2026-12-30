import React from 'react';
import { AlienBoardType, Bonus, GlyphSymbol, LifeTrace, LifeTraceLocation, LifeTraceType, Player } from '../../core/types';
import { sectionOrganelles } from '../../core/amoeba';
import { levelRefusal } from '../../core/arkhos';
import { ResourceSystem } from '../../systems/ResourceSystem';
import { MASCAMITE_BOARD_SPECIMEN_SLOT, SpeciesSystem } from '../../systems/SpeciesSystem';
import { atAngle, hasExtraGains, isEmptyBonus } from '../components/bonusLayout';
import { BonusIcons } from '../components/BonusIcons';
import { MascamiteIcon, VictoryPointsIcon } from '../components/GameIcons';
import { GlyphIcon } from '../components/GlyphIcon';
import { HoverTooltip } from '../components/HoverTooltip';
import { SlotTooltip } from '../components/SlotTooltip';
import { SLOT_COLORS } from '../styles/slotColors';
import type { TrackContext } from './SpeciesTrack';
import { markerColor, TRACE_WORDS, TRACK_COLORS } from './tracks';

/** Quantité en toutes lettres (« 2 données ») */
const amount = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;

const SLOT_SIZE = 28;

interface TrackSlotProps {
    track: TrackContext;
    index: number;
    bonus: Bonus;
    /** Emplacement infini : `index` est l'emplacement libre suivant */
    isInfinite?: boolean;
}

/** Ce qu'une case montre et permet, d'après la partie */
interface SlotState {
    /** Joueur qui pose la trace */
    placer: Player;
    trace?: LifeTrace;
    /** Spécimen Mascamite posé sur la case, face visible */
    hasSpecimen: boolean;
    /** Case vide qui recevra un spécimen ramené à destination */
    awaitingSpecimen: boolean;
    /** Coûts de l'emplacement, payés en y posant la trace */
    tokenCost: number;
    dataCost: number;
    canAfford: boolean;
    available: boolean;
    /** Arkhos : case encore sécurisée */
    locked: boolean;
    isClickable: boolean;
}

function slotState({ game, board, species, type, slotCount, interactionState, isBoardAllowed }: TrackContext, index: number, bonus: Bonus, isInfinite: boolean): SlotState {
    // Il peut ne pas être le joueur actif : secteur couvert par un robot
    const placer = game.players.find(p => p.id === interactionState.playerId) ?? game.players[game.currentPlayerIndex];
    const isPlacing = interactionState.type === 'PLACING_LIFE_TRACE' && (interactionState.color === type || interactionState.color === LifeTraceType.ANY) && isBoardAllowed;
    const traceAt = (slotIndex: number) => board.lifeTraces.find(t => t.location === LifeTraceLocation.SPECIES && t.type === type && t.slotIndex === slotIndex);
    const trace = traceAt(index);
    // Spécimens Mascamites posés sur la piste bleue (le 7e à la découverte, puis ceux ramenés à destination,
    // SpeciesSystem.placeSpecimenOnTrack), face visible tant que la case est libre : leur récompense est celle de la case
    const specimenSlot = !trace && !isInfinite && type === LifeTraceType.BLUE && species.name === AlienBoardType.MASCAMITES && index >= MASCAMITE_BOARD_SPECIMEN_SLOT;
    const hasSpecimen = specimenSlot && Object.keys(bonus).length > 0;
    // Coûts : valeurs négatives du bonus (SpeciesSystem.placeLifeTrace)
    const tokenCost = bonus.token && bonus.token < 0 ? -bonus.token : 0;
    const dataCost = bonus.data && bonus.data < 0 ? -bonus.data : 0;
    const canAfford = (placer.tokens || 0) >= tokenCost && placer.data >= dataCost;
    const isNext = index === slotCount || !!traceAt(index - 1);
    // Case de la piste bleue des Mascamites sans spécimen : indisponible
    const available = SpeciesSystem.isSpeciesSlotAvailable(species, type, index);
    // Arkhos : case du vaisseau de niveau N, N cadenas requis (cartes Sécurité désactivées du joueur qui pose la trace)
    const locked = species.name === AlienBoardType.ARKHOS && !trace && !!levelRefusal(placer, index);
    return {
        placer, trace, hasSpecimen, awaitingSpecimen: specimenSlot && !hasSpecimen, tokenCost, dataCost, canAfford, available, locked,
        isClickable: isPlacing && !trace && canAfford && available && !locked && (!isInfinite || isNext),
    };
}

/** État de la case, puis l'action ou la raison qui la rend indisponible */
function slotStatus({ game, type }: TrackContext, bonus: Bonus, state: SlotState): { status: string; statusColor: string; note: string } {
    if (state.trace) {
        const owner = game.players.find(p => p.id === state.trace!.playerId);
        return { status: `Occupé par ${owner?.name || 'Inconnu'}`, statusColor: owner?.color || '#ccc', note: '' };
    }
    if (state.isClickable) return { status: 'Disponible', statusColor: SLOT_COLORS.available, note: 'Cliquez pour poser la trace de vie' };
    const { placer, tokenCost, dataCost } = state;
    let note = `Nécessite une trace de vie ${TRACE_WORDS[type]}`;
    if (state.locked) note = 'Nécessite de désactiver les cartes Sécurité ci-dessus';
    else if (!state.canAfford) note = tokenCost && (placer.tokens || 0) < tokenCost ? `Nécessite ${amount(tokenCost, 'token')}` : `Nécessite ${amount(dataCost, 'donnée')}`;
    else if (!state.available || ResourceSystem.formatBonus(bonus).length <= 0) note = state.awaitingSpecimen ? 'Recevra le prochain spécimen Mascamite ramené à destination' : 'Nécessite un jeton';
    return { status: 'Indisponible', statusColor: SLOT_COLORS.unavailable, note };
}

/** Infobulle d'une case, comme les autres emplacements : état, coût et bonus sur une ligne, puis l'action ou la raison */
const TrackSlotTooltip: React.FC<{ track: TrackContext; bonus: Bonus; gains: Bonus; glyph?: GlyphSymbol; state: SlotState }> = ({ track, bonus, gains, glyph, state }) => {
    const { species } = track;
    // Amibe : à la place du symbole de section, les ressources des organites qu'il rapporterait à cet instant, additionnées
    // aux gains de la case (PV sommés)
    const sectionBonus = bonus.amoebaSection && species.amoeba
        ? ResourceSystem.mergeBonuses(...sectionOrganelles(species.amoeba, bonus.amoebaSection).map(o => o.organelle.bonus))
        : undefined;
    const sectionEmpty = !!sectionBonus && isEmptyBonus(sectionBonus);
    const shownGains: Bonus = sectionBonus ? ResourceSystem.mergeBonuses({ ...gains, amoebaSection: undefined }, sectionBonus) : gains;
    // Case sans gain (emplacement infini sans jeton) : pas de ligne Bonus
    const hasGains = !isEmptyBonus(shownGains) || !!glyph || sectionEmpty;
    const { tokenCost, dataCost } = state;
    return (
        <SlotTooltip {...slotStatus(track, bonus, state)}
            cost={tokenCost || dataCost ? <BonusIcons bonus={{ token: tokenCost || undefined, data: dataCost || undefined }} /> : null}
            value={hasGains ? <>
                {!isEmptyBonus(shownGains) && <BonusIcons bonus={shownGains} />}
                {glyph && <GlyphIcon symbol={glyph} size={16} />}
                {sectionEmpty && <span className="alien-slot-organelles">(aucun organite)</span>}
            </> : undefined} />
    );
};

/** Case d'une piste d'espèce : PV au centre ; autres gains et coûts (barrés d'une croix rouge) contre la case à 135° */
export const TrackSlot: React.FC<TrackSlotProps> = ({ track, index, bonus, isInfinite = false }) => {
    const { game, species, type, onPlace, setActiveTooltip } = track;
    const color = TRACK_COLORS[type];
    const state = slotState(track, index, bonus, isInfinite);
    const { trace, isClickable, hasSpecimen, tokenCost, dataCost } = state;
    const isFilled = !!trace;

    const hasCost = tokenCost > 0 || dataCost > 0;
    // Glyphides : jeton Glyphide de l'emplacement (bas, ou infini réapprovisionné), gagné avec la trace : dessiné comme un gain
    const glyph = bonus.glyphToken && species.glyphs && (!isFilled || isInfinite)
        ? (isInfinite ? species.glyphs.onBoard.infinite : species.glyphs.onBoard.bottom)[type]
        : undefined;
    const gains: Bonus = { ...bonus, glyphToken: undefined, token: tokenCost ? undefined : bonus.token, data: dataCost ? undefined : bonus.data };
    const extraGains: Bonus = { ...gains, pv: undefined, danger: undefined };
    const costBonus: Bonus = { token: tokenCost || undefined, data: dataCost || undefined };
    const showGains = !isFilled && !hasSpecimen && (hasCost || hasExtraGains(extraGains) || !!glyph);
    // Case libre dont le joueur ne peut pas payer le coût, ou case d'Arkhos encore sécurisée (cadenas fermés) : grisée
    const isDimmed = !isFilled && (!state.canAfford || state.locked);

    const background = isClickable ? '#32373c' : '#14171a';
    const style: React.CSSProperties & { '--slot-glow'?: string } = {
        borderColor: color,
        cursor: isClickable ? 'pointer' : 'help',
        transition: 'box-shadow 0.15s',
        pointerEvents: 'auto',
        // Case à cliquer : halo de sa couleur qui pulse, comme les autres emplacements (.seti-slot-highlight)
        '--slot-glow': color,
        ...(isInfinite
            ? { zIndex: 1, width: '28px', height: '28px', borderRadius: '50%', border: `2px solid ${color}`, background }
            : { backgroundColor: trace ? markerColor(game, trace.playerId) : background }),
    };
    const gainsPosition = atAngle(SLOT_SIZE / 2, 135);

    // Le badge des gains est à côté de la case (et non dedans) : son infobulle ne se mêle pas à celle de la case
    return (
        <div className="alien-slot-wrap">
            <div
                className={`alien-slot ${isInfinite ? 'infinite' : 'fixed'} ${isFilled ? 'filled' : ''} ${isClickable ? 'clickable seti-slot-highlight' : ''} ${isDimmed ? 'seti-slot-dimmed' : ''}`}
                style={style}
                onClick={(e) => {
                    e.stopPropagation();
                    if (isClickable) onPlace(index);
                }}
                onMouseEnter={e => setActiveTooltip({
                    content: <TrackSlotTooltip track={track} bonus={bonus} gains={gains} glyph={glyph} state={state} />,
                    rect: e.currentTarget.getBoundingClientRect(),
                })}
                onMouseLeave={() => setActiveTooltip(null)}
            >
                {state.awaitingSpecimen && <div className="alien-specimen-placeholder"><MascamiteIcon size={18} /></div>}
                {hasSpecimen && <div className="alien-board-specimen"><BonusIcons bonus={bonus} size={ResourceSystem.formatBonus(bonus).length > 1 ? 9 : 14} /></div>}
                {!isFilled && !hasSpecimen && !!bonus.pv && <VictoryPointsIcon amount={bonus.pv} size={22} />}
            </div>
            {showGains && (
                // Gains autres que les PV et coûts barrés, à 135° (en bas à droite) comme les cases du système solaire
                <div className="alien-slot-gains" style={{ left: `${SLOT_SIZE / 2 + gainsPosition.x - 4}px`, top: `${SLOT_SIZE / 2 + gainsPosition.y - 4}px` }}>
                    {hasCost && (
                        <HoverTooltip content={`Coût : ${ResourceSystem.formatBonus(costBonus).join(', ')} (payé en posant la trace)`} className="alien-slot-cost">
                            <BonusIcons bonus={costBonus} size={12} empty={null} />
                            <svg className="alien-slot-cost-cross" viewBox="0 0 10 10" preserveAspectRatio="none" aria-hidden="true">
                                <path d="M1 1 L9 9 M9 1 L1 9" />
                            </svg>
                        </HoverTooltip>
                    )}
                    {hasExtraGains(extraGains) && <BonusIcons bonus={extraGains} size={12} empty={null} tooltips />}
                    {glyph && <HoverTooltip content={`Jeton Glyphide ${glyph}`} nested className="symbol-help"><GlyphIcon symbol={glyph} size={14} /></HoverTooltip>}
                </div>
            )}
        </div>
    );
};
