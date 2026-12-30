import React from 'react';
import { AlienBoard, AlienBoardType, Bonus, Game, InteractionState, LifeTrace, LifeTraceLocation, LifeTraceType, Species } from '../../core/types';
import { padlocksOf, securityCardColor, securityCardOfColor } from '../../core/arkhos';
import { SpeciesSystem } from '../../systems/SpeciesSystem';
import { PadlockIcon } from '../components/ArkhosIcons';
import { HoverTooltip } from '../components/HoverTooltip';
import { SlotTooltip } from '../components/SlotTooltip';
import { ActiveTooltip } from '../hooks/useInteractiveTooltip';
import { SecurityCardSlot } from './SpeciesCardArea';
import { PadlockTooltip } from './speciesTooltips';
import { dangerZones, markerColor, MASCAMITE_BLUE_COLUMN, mascamiteTriangleColumns, TRACK_COLORS } from './tracks';
import { TrackSlot } from './TrackSlot';

interface SpeciesTrackProps {
    game: Game;
    board: AlienBoard;
    species: Species;
    type: LifeTraceType;
    interactionState: InteractionState;
    /** La trace à poser peut aller sur ce plateau */
    isBoardAllowed: boolean;
    onPlace: (type: LifeTraceType, slotIndex: number) => void;
    setActiveTooltip: (tooltip: ActiveTooltip | null) => void;
    /** Infobulle d'une carte : garde le plateau ouvert */
    setCardTooltip: (tooltip: ActiveTooltip | null) => void;
}

/** Ce que chaque case de la piste lit de la partie */
export interface TrackContext extends Omit<SpeciesTrackProps, 'onPlace' | 'setCardTooltip'> {
    /** Nombre d'emplacements fixes : l'emplacement infini vient après */
    slotCount: number;
    onPlace: (slotIndex: number) => void;
}

/** Emplacements d'une piste, dans l'ordre donné */
const Slots: React.FC<{ track: TrackContext; slots: Bonus[]; indices: number[] }> = ({ track, slots, indices }) => (
    <>{indices.map(index => <TrackSlot key={index} track={track} index={index} bonus={slots[index]} />)}</>
);

/**
 * Emplacement infini au-dessus de la piste (pas pour les Mascamites ni les Exertiens) : le cercle est toujours
 * l'emplacement libre suivant, les traces déjà posées s'empilent au-dessus en pastilles (les 3 dernières, « +n » au-delà)
 */
const InfiniteSlot: React.FC<{ track: TrackContext; bonus: Bonus }> = ({ track, bonus }) => {
    const { game, board, type, slotCount, setActiveTooltip } = track;
    const placed = board.lifeTraces
        .filter(t => t.location === LifeTraceLocation.SPECIES && t.type === type && t.slotIndex !== undefined && t.slotIndex >= slotCount)
        .sort((a, b) => a.slotIndex! - b.slotIndex!);
    const taken = new Set(placed.map(t => t.slotIndex));
    let nextIndex = slotCount;
    while (taken.has(nextIndex)) nextIndex++;
    const shown = placed.slice(-3);
    const hidden = placed.length - shown.length;
    const showTraceTooltip = (e: React.MouseEvent, trace: LifeTrace) => {
        const player = game.players.find(p => p.id === trace.playerId);
        setActiveTooltip({ content: <SlotTooltip status={`Occupé par ${player?.name || 'Inconnu'}`} statusColor={player?.color || '#ccc'} />, rect: e.currentTarget.getBoundingClientRect() });
    };
    return (
        <div className="alien-infinite-slot">
            <div className="alien-infinite-corridor-container">
                <div className="alien-infinite-corridor-bg" />
                <TrackSlot key={nextIndex} track={track} index={nextIndex} bonus={bonus} isInfinite />
                {shown.length === 0
                    ? [0.6, 0.35].map((opacity, idx) => <div key={`dot-${idx}`} className="alien-infinite-dot" style={{ background: TRACK_COLORS[type], opacity }} />)
                    : [...shown].reverse().map(trace => (
                        <div
                            key={trace.id}
                            className="alien-infinite-trace"
                            style={{ background: markerColor(game, trace.playerId) }}
                            onMouseEnter={e => showTraceTooltip(e, trace)}
                            onMouseLeave={() => setActiveTooltip(null)}
                        />
                    ))}
                {hidden > 0 && <div className="alien-infinite-more">+{hidden}</div>}
            </div>
        </div>
    );
};

/** Mascamites, piste bleue : les jetons du haut en triangle (base à droite, pointe vers la gauche) pour garder la hauteur des autres plateaux */
const MascamiteBlueTrack: React.FC<{ track: TrackContext; slots: Bonus[] }> = ({ track, slots }) => (
    <>
        <div className="alien-mascamite-triangle">
            {mascamiteTriangleColumns(slots.length).map((column, columnIndex) => (
                <div key={columnIndex} className="alien-mascamite-triangle-column"><Slots track={track} slots={slots} indices={column} /></div>
            ))}
        </div>
        <div className="alien-fixed-slots-container">
            <Slots track={track} slots={slots} indices={slots.slice(0, MASCAMITE_BLUE_COLUMN).map((_, i) => MASCAMITE_BLUE_COLUMN - 1 - i)} />
        </div>
    </>
);

/**
 * Arkhos : niveau 0 en haut, niveau 3 en bas (comme le plateau du jeu) ; rangées séparées par un trait pointillé et, à
 * gauche de la 1re colonne, les cadenas requis empilés (un par niveau)
 */
const ArkhosTrack: React.FC<{ track: TrackContext; slots: Bonus[]; setCardTooltip: (tooltip: ActiveTooltip | null) => void }> = ({ track, slots, setCardTooltip }) => {
    const { game, type } = track;
    // Cartes Sécurité et cadenas ouverts du joueur de cet écran (sinon du joueur qui a la main)
    const viewer = game.players.find(p => p.type === 'human') ?? game.players[game.currentPlayerIndex];
    const padlocks = padlocksOf(viewer);
    return (
        <div className="alien-fixed-slots-container arkhos-levels">
            {viewer.arkhosSecurity && <SecurityCardSlot card={securityCardOfColor(viewer, type)} color={type} setActiveTooltip={setCardTooltip} />}
            {slots.map((bonus, index) => (
                <div key={`level-${index}`} className={`alien-danger-zone arkhos-level ${index > 0 && type === LifeTraceType.RED ? 'with-line' : ''}`}>
                    {type === LifeTraceType.RED && index > 0 && (
                        <HoverTooltip nested className="alien-danger-zone-label arkhos-padlocks help-cursor"
                            content={<PadlockTooltip colors={(viewer.arkhosSecurity ?? []).map(securityCardColor)} />}>
                            {Array.from({ length: index }, (_, i) => <PadlockIcon key={i} size={10} open={i < padlocks} />)}
                        </HoverTooltip>
                    )}
                    <TrackSlot track={track} index={index} bonus={bonus} />
                </div>
            ))}
        </div>
    );
};

/**
 * Piste ordinaire, du haut vers le bas. Exertiens : emplacements regroupés par zone de danger ; la première colonne
 * dessine le trait pointillé au-dessus de la zone (de part et d'autre des slots) et le label de la zone
 */
const StandardTrack: React.FC<{ track: TrackContext; slots: Bonus[] }> = ({ track, slots }) => (
    <div className="alien-fixed-slots-container">
        {dangerZones(slots).map((zone, zoneIndex) => zone.danger === undefined
            ? <Slots key={`zone-${zoneIndex}`} track={track} slots={slots} indices={zone.indices} />
            : (
                <div key={`zone-${zoneIndex}`} className={`alien-danger-zone ${zoneIndex > 0 && track.type === LifeTraceType.RED ? 'with-line' : ''}`}>
                    {track.type === LifeTraceType.RED && <span className="alien-danger-zone-label">☣ {zone.danger}</span>}
                    <Slots track={track} slots={slots} indices={zone.indices} />
                </div>
            ))}
    </div>
);

const TRACK_KEYS = { [LifeTraceType.RED]: 'redlifetrace', [LifeTraceType.YELLOW]: 'yellowlifetrace', [LifeTraceType.BLUE]: 'bluelifetrace' } as const;

/** Piste de traces de vie d'une espèce découverte, pour une couleur */
export const SpeciesTrack: React.FC<SpeciesTrackProps & { type: keyof typeof TRACK_KEYS }> = ({ onPlace, setCardTooltip, ...props }) => {
    const { species, type } = props;
    const slots = species.fixedSlots[TRACK_KEYS[type]];
    const track: TrackContext = { ...props, slotCount: slots.length, onPlace: index => onPlace(type, index) };
    return (
        <div className="alien-track-column">
            {SpeciesSystem.hasInfiniteSlot(species, type) && <InfiniteSlot track={track} bonus={species.infiniteSlots[TRACK_KEYS[type]]} />}
            {species.name === AlienBoardType.MASCAMITES && type === LifeTraceType.BLUE && slots.length > MASCAMITE_BLUE_COLUMN
                ? <MascamiteBlueTrack track={track} slots={slots} />
                : species.name === AlienBoardType.ARKHOS
                    ? <ArkhosTrack track={track} slots={slots} setCardTooltip={setCardTooltip} />
                    : <StandardTrack track={track} slots={slots} />}
        </div>
    );
};
