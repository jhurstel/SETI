import React, { useState, useRef, useCallback } from 'react';
import { GlyphIcon } from './components/GlyphIcon';
import { GLYPH_SYMBOLS, glyphSetPoints } from '../core/glyphs';
import { TranslationBoard } from './components/TranslationBoard';
import { AmoebaBoard } from './components/AmoebaBoard';
import { sectionOrganelles } from '../core/amoeba';
import { levelRefusal, padlocksOf, SECURITY_CARD_COUNT, securityCardColor, securityCardOfColor } from '../core/arkhos';
import { ArkhosBoard } from './components/ArkhosBoard';
import { ExplorationSymbol, PadlockIcon } from './components/ArkhosIcons';
import { useFoldablePanel } from './hooks/useFoldablePanel';
import { useMobileFitZoom } from './hooks/useMobileFitZoom';
import { Game, GamePhase, InteractionState, LifeTraceType, Species, Card, AlienBoardType, Bonus, LifeTraceLocation, CardType, LifeTrace, Player, GlyphSymbol } from '../core/types';
import { ResourceSystem } from '../systems/ResourceSystem';
import { BonusIcons } from './components/BonusIcons';
import { SpeciesSystem, MASCAMITE_BOARD_SPECIMEN_SLOT } from '../systems/SpeciesSystem';
import { CardTooltip } from './components/CardTooltip';
import { CardContent } from './components/HandCard';
import { DeckPile } from './components/CardBack';
import { ScoreManager } from '../engine/ScoreManager';
import { Tooltip } from './Tooltip';
import { LifeTraceIcon, LifeTraceShape, LIFE_TRACE_VIEWBOX, VictoryPointsIcon, ResourceIcon, CentaurienMessageIcon, MascamiteIcon, DocumentationIcon } from './components/GameIcons';
import { LIFE_TRACE_COLORS, LifeTraceColor } from './styles/lifeTraceColors';
import './AlienBoardUI.css';
import { useCloseTooltipOnClick } from './hooks/useCloseTooltipOnClick';
import { HoverTooltip } from './components/HoverTooltip';
import { SlotTooltip } from './components/SlotTooltip';
import { useSpeciesMask } from './speciesMask';
import { SLOT_COLORS } from './styles/slotColors';
import { atAngle, hasExtraGains, isEmptyBonus } from './components/bonusLayout';
import { CentaurienMessageTile } from './components/CentaurienMessageTile';
import { useInteractiveTooltip, ActiveTooltip } from './hooks/useInteractiveTooltip';

/** Couleur de chaque piste de traces de vie */
const TRACK_COLORS: Record<LifeTraceType, string> = {
    [LifeTraceType.RED]: '#ff6b6b',
    [LifeTraceType.YELLOW]: '#ffd700',
    [LifeTraceType.BLUE]: '#4a9eff',
    [LifeTraceType.ANY]: '#cccccc',
};

interface AlienBoardUIProps {
    game: Game;
    boardIndex: number;
    interactionState: InteractionState;
    onPlaceLifeTrace: (boardIndex: number, color: LifeTraceType, slotType: LifeTraceLocation, slotIndex?: number) => void;
    onSpeciesCardClick: (speciesId: string, cardId: string) => void;
    setActiveTooltip: (tooltip: ActiveTooltip | null) => void;
    forceOpen?: boolean;
    /** Ouvre la documentation à une section (identifiant d'un titre de public/docs/documentation.md) */
    onOpenDocumentation?: (section: string) => void;
    /** Glyphides (extension) : déchiffrer un jeton sur le plateau Traduction */
    onDecipher?: (symbol: GlyphSymbol, slotIndex: number) => void;
}

/** Section de la documentation de chaque espèce (titres « 3.x Nom » de public/docs/documentation.md) */
const SPECIES_DOC_SECTIONS: Record<AlienBoardType, string> = {
    [AlienBoardType.MASCAMITES]: 'mascamites',
    [AlienBoardType.ANOMALIES]: 'anomalies',
    [AlienBoardType.OUMUAMUA]: 'oumuamua',
    [AlienBoardType.CENTAURIENS]: 'centauriens',
    [AlienBoardType.EXERTIENS]: 'exertiens',
    [AlienBoardType.GLYPHIDES]: 'glyphides',
    [AlienBoardType.AMIBE]: 'amibe',
    [AlienBoardType.ARKHOS]: 'arkhos',
};

const AlienTriangleSlot = ({ color, traces, game, onClick, isClickable, onMouseEnter, onMouseLeave }: { color: LifeTraceColor, traces: LifeTrace[], game: Game, onClick?: () => void, isClickable?: boolean, onMouseEnter?: (e: React.MouseEvent) => void, onMouseLeave?: () => void }) => (
  <div
    className={`alien-triangle-slot ${isClickable ? 'clickable' : 'help'} pointer-auto`}
   
    onMouseEnter={onMouseEnter}
    onMouseLeave={onMouseLeave}
    onClick={(e) => { e.stopPropagation(); if (isClickable && onClick) { onClick(); } }}
  >
    <svg width="60" height="50" viewBox={LIFE_TRACE_VIEWBOX} preserveAspectRatio="xMidYMid meet" className="alien-triangle-svg"
      style={{ opacity: isClickable ? 0.75 : 0.4, transition: 'all 0.3s ease', filter: isClickable ? `drop-shadow(0 0 4px ${LIFE_TRACE_COLORS[color]})` : 'none' }}>
      <LifeTraceShape color={color} />
      {isClickable && (
        <animate attributeName="opacity" values="1;0.6;1" dur="1.5s" repeatCount="indefinite" />
      )}
    </svg>
    <div className="alien-triangle-content">
      {traces.length > 0 && (
          <div className="alien-triangle-marker-main" style={{
            backgroundColor: traces[0].playerId === 'neutral' ? '#888' : (game.players.find(p => p.id === traces[0].playerId)?.color || '#fff'),
          }} />
      )}
      <div className="alien-triangle-markers-container">
        {traces.slice(1).map((trace, idx) => {
            const player = game.players.find(p => p.id === trace.playerId);
            const isNeutral = trace.playerId === 'neutral';
            return (
            <div key={idx} className="alien-triangle-marker-small" style={{
                backgroundColor: isNeutral ? '#888' : (player?.color || '#fff'),
            }} />
            );
        })}
      </div>
    </div>
  </div>
);

/** Couleur d'une trace de vie dans les messages (« Nécessite une trace de vie rouge ») */
const TRACE_WORDS: Record<LifeTraceType, string> = {
    [LifeTraceType.RED]: 'rouge', [LifeTraceType.YELLOW]: 'jaune', [LifeTraceType.BLUE]: 'bleue', [LifeTraceType.ANY]: 'quelconque',
};
/** Quantité en toutes lettres (« 2 données ») */
const amount = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;

/** Emplacements fixes d'une piste, du haut vers le bas, regroupés par niveau de danger consécutif (Exertiens) */
const dangerZones = (fixedSlots: Bonus[]): { danger?: number, indices: number[] }[] => {
    const zones: { danger?: number, indices: number[] }[] = [];
    for (let index = fixedSlots.length - 1; index >= 0; index--) {
        const danger = fixedSlots[index].danger;
        const last = zones[zones.length - 1];
        if (last && last.danger === danger) last.indices.push(index);
        else zones.push({ danger, indices: [index] });
    }
    return zones;
};

// Species Card Area component
/** Couleur d'icône de chaque couleur de trace */
const TRACE_ICON_COLORS: Record<string, LifeTraceColor> = { [LifeTraceType.RED]: 'red', [LifeTraceType.YELLOW]: 'yellow', [LifeTraceType.BLUE]: 'blue' };

/**
 * Arkhos : infobulle d'un cadenas (carte Sécurité, rangée du vaisseau) : les traces à poser dans l'emplacement excédentaire
 * pour désactiver les cartes Sécurité encore actives, en bleu italique
 */
const PadlockTooltip: React.FC<{ colors: LifeTraceType[] }> = ({ colors }) => (
    <div className="arkhos-padlock-tooltip">
        {colors.length === 0 ? 'Toutes vos cartes Sécurité sont désactivées' : <>
            Placer {colors.map((color, i) => (
                <React.Fragment key={color}>
                    {i > 0 && (i === colors.length - 1 ? ' ou ' : ', ')}
                    <LifeTraceIcon color={TRACE_ICON_COLORS[color]} size={14} />
                </React.Fragment>
            ))} dans l'emplacement excédentaire pour désactiver la sécurité
        </>}
    </div>
);

/**
 * Arkhos : carte Sécurité du joueur de cet écran pour une colonne du vaisseau, face visible (les adversaires ne la voient
 * pas ici). Active : grisée sous un gros cadenas ; désactivée (elle est dans sa main) : emplacement vide.
 */
const SecurityCardSlot: React.FC<{ card?: Card; color: LifeTraceType; setActiveTooltip: (tooltip: ActiveTooltip | null) => void }> = ({ card, color, setActiveTooltip }) => {
    const { show, scheduleClose } = useInteractiveTooltip(setActiveTooltip);
    if (!card) {
        return (
            <div className="arkhos-security-slot empty"
                onMouseEnter={e => setActiveTooltip({ content: <SlotTooltip status="Carte Sécurité désactivée" statusColor={SLOT_COLORS.neutral} note={`La carte Sécurité ${TRACE_WORDS[color]} est dans votre main`} />, rect: e.currentTarget.getBoundingClientRect() })}
                onMouseLeave={() => setActiveTooltip(null)}>
                {/* Carte désactivée : cadenas ouvert en filigrane */}
                <span className="arkhos-security-watermark"><PadlockIcon size={30} open /></span>
            </div>
        );
    }
    return (
        <div className="arkhos-security-slot active">
            <div className="arkhos-security-card" data-tap-tooltip onMouseEnter={e => show(e, <CardTooltip card={card} />)} onMouseLeave={scheduleClose}><CardContent card={card} highlightedAttribute="freeAction" /></div>
            <div className="arkhos-security-lock">
                <span className="arkhos-security-lock-icon" onMouseEnter={e => show(e, <PadlockTooltip colors={[color]} />)} onMouseLeave={scheduleClose}>
                    <PadlockIcon size={30} />
                </span>
            </div>
        </div>
    );
};

const SpeciesCardArea: React.FC<{
    species: Species;
    interactionState: InteractionState;
    onCardClick: (speciesId: string, cardId: string) => void;
    setActiveTooltip: (tooltip: ActiveTooltip | null) => void;
}> = ({ species, interactionState, onCardClick, setActiveTooltip }) => {
    
    const deck = species.cards;
    const row = species.cardRow || [];
    
    const isAcquiring = interactionState.type === 'ACQUIRING_ALIEN_CARD' && interactionState.speciesId === species.id;

    // Infobulle d'une carte : on peut y entrer pour survoler ses symboles
    const { show, scheduleClose } = useInteractiveTooltip(setActiveTooltip);
    const handleCardHover = (e: React.MouseEvent, card: Card) => show(e, <CardTooltip card={card} />);

    return (
        <div className="seti-card-row-content alien-species-card-area">
            {/* Deck */}
            <DeckPile count={deck.length} species={species.name}
                className={`seti-deck-card alien-small-card ${isAcquiring ? 'acquiring active' : 'default'}`}
                onClick={(e) => { e.stopPropagation(); onCardClick(species.id, 'deck'); }}
                onMouseEnter={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    setActiveTooltip({ content: <div>{deck.length} cartes restantes</div>, rect });
                }}
                onMouseLeave={() => setActiveTooltip(null)}
            />
            {/* Row */}
            {row.map(card => (
                <div key={card.id}
                    onClick={(e) => { e.stopPropagation(); onCardClick(species.id, card.id); }}
                    data-tap-tooltip
                    onMouseEnter={(e) => handleCardHover(e, card)}
                    onMouseLeave={scheduleClose}
                    className={`seti-common-card seti-row-card alien-small-card ${isAcquiring ? 'acquiring' : 'default'}`}
                >
                    {/* Même contenu que les cartes des joueurs, réduit à la taille des petites cartes */}
                    <div className="alien-card-content"><CardContent card={card} highlightedAttribute="freeAction" /></div>
                </div>
            ))}
        </div>
    );
};

// Contenu de l'infobulle du danger Exertien : cartes de chaque joueur sur une ligne ; le détail de la carte survolée
// s'affiche dans sa propre infobulle, qui peut recouvrir celle-ci. Les cartes Exertiens des adversaires restent cachées
// (jouées face cachée jusqu'au décompte final) : dos des cartes jouées, et seul le danger de la piste (+ ? s'ils en ont joué)
/** Planètes où les Mascamites déposent leurs spécimens, dans l'ordre affiché */
const SPECIMEN_PLANETS = [{ id: 'jupiter', name: 'Jupiter' }, { id: 'saturn', name: 'Saturne' }];

/**
 * Infobulle du symbole Mascamites : les spécimens encore sur Jupiter et Saturne, une ligne par planète. Un spécimen
 * se lit (gains en symboles, chacun avec son infobulle) seulement si le joueur de cet écran a le droit de le voir
 * (SpeciesSystem.canSeeSpecimens : il a déjà prélevé ou étudié un spécimen de la planète), sinon « ? ».
 */
const MascamiteSpecimensTooltip: React.FC<{ game: Game; onEnter: () => void; onLeave: () => void }> = ({ game, onEnter, onLeave }) => {
    const viewerId = game.players.find(player => player.type === 'human')?.id;
    return (
        <div className="alien-specimens-tooltip" onMouseEnter={onEnter} onMouseLeave={onLeave}>
            <div className="alien-tooltip-title">Spécimens Mascamites</div>
            {SPECIMEN_PLANETS.map(({ id, name }) => {
                const tokens = game.board.planets.find(p => p.id === id)?.mascamiteTokens ?? [];
                const visible = !!viewerId && SpeciesSystem.canSeeSpecimens(game, viewerId, id);
                return (
                    <div key={id} className="alien-specimens-row">
                        <span className="alien-specimens-planet">{name}</span>
                        {tokens.length === 0 && <span className="alien-empty-note">aucun</span>}
                        {tokens.map((token, index) => (
                            <span key={index} className="alien-specimen-token">
                                {visible ? <BonusIcons bonus={token.bonus} size={16} tooltips /> : <HoverTooltip nested content="Spécimen inconnu (face cachée)"><span className="alien-specimen-unknown">?</span></HoverTooltip>}
                            </span>
                        ))}
                    </div>
                );
            })}
        </div>
    );
};

/** Infobulle du symbole d'Arkhos : cadenas ouverts de chaque joueur (cartes Sécurité désactivées), sur 3 */
const ArkhosPadlocksTooltip: React.FC<{ game: Game }> = ({ game }) => (
    <div className="alien-specimens-tooltip">
        <div className="alien-tooltip-title">Cadenas ouverts</div>
        {game.players.map(p => {
            const open = padlocksOf(p);
            return (
                <div key={p.id} className="alien-specimens-row">
                    <span className="alien-specimens-planet" style={{ color: p.color }}>{p.name}</span>
                    {Array.from({ length: SECURITY_CARD_COUNT }, (_, i) => <PadlockIcon key={i} size={16} open={i < open} />)}
                    <span className="count-badge">{open} / {SECURITY_CARD_COUNT}</span>
                </div>
            );
        })}
    </div>
);

const ExertienDangerTooltip: React.FC<{
    game: Game;
    onEnter: () => void;
    onLeave: () => void;
}> = ({ game, onEnter, onLeave }) => {
    const [hoveredCard, setHoveredCard] = useState<{ card: Card, rect: DOMRect } | null>(null);
    useCloseTooltipOnClick(() => setHoveredCard(null));

    return (
        <div
            className="seti-tooltip-wide alien-danger-tooltip"
           
            onMouseEnter={onEnter}
            onMouseLeave={onLeave}
        >
            <div className="alien-tooltip-title">Niveau de danger</div>
            {(() => {
                // Joueur de cet écran : le seul humain de la partie affichée (en ligne, les autres humains y sont des robots)
                const viewerId = game.players.find(player => player.type === 'human')?.id;
                const isHidden = (p: Player) => p.id !== viewerId && game.phase !== GamePhase.FINAL_SCORING;
                const header = (p: Player) => {
                    const visible = ScoreManager.visibleExertienDanger(game, p, viewerId);
                    return (
                        <div className="alien-danger-player-header">
                            <span style={{ color: p.color, fontWeight: 'bold' }}>{p.name}</span>
                            <span className="count-badge">{visible.danger}{visible.hidden ? ' + ?' : ''}</span>
                        </div>
                    );
                };
                // Adversaires (robots, autres joueurs en ligne) : cartes face cachée, en deux piles comptées (à jouer, jouées),
                // tous sur une même ligne
                const opponents = game.players.filter(isHidden);
                return (
                    <>
                        {game.players.filter(p => !isHidden(p)).map(p => {
                            const exertienCards = [...p.cards, ...p.playedCards].filter(c => c.type === CardType.EXERTIEN);
                            // Vos propres cartes : celles encore en main d'abord (à jouer aux prochains paliers), puis les jouées
                            const heldCount = p.cards.filter(c => c.type === CardType.EXERTIEN).length;
                            const playedCount = p.playedCards.filter(c => c.type === CardType.EXERTIEN).length;
                            return (
                                <div key={p.id} className="alien-danger-player">
                                    {header(p)}
                                    {exertienCards.length > 0 ? (
                                        <>
                                            <div className="alien-exertien-count">
                                                {heldCount > 0 ? `${heldCount} carte${heldCount > 1 ? 's' : ''} Exertien à jouer` : 'Aucune carte Exertien à jouer'}
                                                {' · '}
                                                {playedCount > 0 ? `${playedCount} jouée${playedCount > 1 ? 's' : ''} (danger compté)` : 'aucune jouée'}
                                            </div>
                                            <div className="alien-danger-cards">
                                                {exertienCards.map(card => {
                                                    // Carte encore en main : estompée et marquée « À jouer » ; carte jouée : son danger compte
                                                    const held = p.cards.some(c => c.id === card.id);
                                                    return (
                                                        <div key={card.id} className={`seti-common-card alien-danger-card ${held ? 'held' : 'played'}`}
                                                            data-tap-tooltip
                                                            onMouseEnter={(e) => setHoveredCard({ card, rect: e.currentTarget.getBoundingClientRect() })}
                                                            onMouseLeave={() => setHoveredCard(null)}
                                                        >
                                                            <CardContent card={card} highlightedAttribute="freeAction" />
                                                            <span className={`alien-danger-card-state ${held ? 'held' : 'played'}`}>{held ? 'À jouer' : 'Jouée'}</span>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </>
                                    ) : (
                                        <div className="alien-empty-note">Aucune carte Exertien</div>
                                    )}
                                </div>
                            );
                        })}
                        {opponents.length > 0 && (
                            <div className="alien-danger-opponents">
                                {opponents.map(p => {
                                    const held = p.cards.filter(c => c.type === CardType.EXERTIEN).length;
                                    const played = p.playedCards.filter(c => c.type === CardType.EXERTIEN).length;
                                    return (
                                        <div key={p.id} className="alien-danger-player alien-danger-opponent">
                                            {header(p)}
                                            <div className="alien-danger-piles">
                                                <div className="alien-danger-pile">
                                                    <DeckPile count={held} species={AlienBoardType.EXERTIENS} className="alien-danger-card held" />
                                                    <span className="alien-danger-pile-label">à jouer</span>
                                                </div>
                                                <div className="alien-danger-pile">
                                                    <DeckPile count={played} species={AlienBoardType.EXERTIENS} className="alien-danger-card played-pile" />
                                                    <span className="alien-danger-pile-label">jouée{played > 1 ? 's' : ''}</span>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </>
                );
            })()}
            {hoveredCard && <Tooltip content={<CardTooltip card={hoveredCard.card} />} targetRect={hoveredCard.rect} disableCollision />}
        </div>
    );
};

// Contenu de l'infobulle des Centauriens, en symboles : paliers de chaque joueur (PV à atteindre, message ou réception d'une carte,
// coche une fois pris), puis les 4 tuiles Message sur une ligne (une tuile prise est grisée, au bord de la couleur du joueur).
// La souris peut y entrer (onEnter / onLeave) : chaque tuile a sa propre infobulle (état, récompense)
const CentaurienMilestonesTooltip: React.FC<{ game: Game; species?: Species; onEnter: () => void; onLeave: () => void }> = ({ game, species, onEnter, onLeave }) => (
    <div className="alien-centaurien-tooltip" onMouseEnter={onEnter} onMouseLeave={onLeave}>
        <div className="alien-centaurien-tooltip-title">Paliers Centauriens</div>
        {game.players.map(p => {
            const milestones = [...p.centaurienMilestones].sort((a, b) => a.score - b.score);
            return (
                <div key={p.id} className="alien-centaurien-tooltip-player">
                    <span className="alien-centaurien-tooltip-name" style={{ color: p.color }}>{p.name}</span>
                    {milestones.length === 0 ? <span className="alien-centaurien-tooltip-empty">—</span> : milestones.map(m => (
                        <span key={m.id} className={`alien-centaurien-milestone ${m.resolved ? 'taken' : ''}`}>
                            <VictoryPointsIcon amount={m.score} size={20} />
                            {m.cardId ? <ResourceIcon kind="card" size={16} /> : <CentaurienMessageIcon size={16} />}
                            {m.resolved && <span className="alien-centaurien-milestone-check">✓</span>}
                        </span>
                    ))}
                </div>
            );
        })}
        {species?.message && species.message.length > 0 && (
            <div className="alien-centaurien-tiles">
                {species.message.map((tile, index) => {
                    const owner = tile.claimedBy ? game.players.find(p => p.id === tile.claimedBy) : undefined;
                    const status = tile.isAvailable ? 'Disponible' : owner ? `Prise par ${owner.name}` : 'Prise';
                    return (
                        <HoverTooltip key={index} nested content={
                            <SlotTooltip status={`Tuile Message ${index + 1} : ${status}`} statusColor={tile.isAvailable ? SLOT_COLORS.available : owner?.color ?? SLOT_COLORS.neutral}
                                label="Récompense" value={<BonusIcons bonus={tile.bonus} size={16} />} />
                        }>
                            <CentaurienMessageTile bonus={tile.bonus} taken={!tile.isAvailable} takenColor={owner?.color} />
                        </HoverTooltip>
                    );
                })}
            </div>
        )}
    </div>
);

/** Mascamites : nombre d'emplacements bleus du bas affichés en colonne (les suivants forment le triangle) */
const MASCAMITE_BLUE_COLUMN = 3;

/**
 * Colonnes du triangle des emplacements bleus Mascamites, de gauche (pointe) à droite (base),
 * chaque colonne de haut en bas. Le remplissage commence en bas de la base : 3 jetons → 2 → 1.
 */
const mascamiteTriangleColumns = (slotCount: number): number[][] => {
    const columns: number[][] = [];
    let index = MASCAMITE_BLUE_COLUMN;
    for (let height = 3; height >= 1 && index < slotCount; height--) {
        const column: number[] = [];
        for (let i = 0; i < height && index < slotCount; i++) column.unshift(index++);
        columns.unshift(column);
    }
    return columns;
};

const AlienBoardUIView: React.FC<AlienBoardUIProps> = ({ game, boardIndex, interactionState, onPlaceLifeTrace, onSpeciesCardClick, setActiveTooltip, forceOpen, onOpenDocumentation, onDecipher }) => {
    const board = game.board.alienBoards[boardIndex];
    // Espèce masquée (chapitre « Traces de vie et espèces », pas encore rencontrée) : plateau découvert mais anonyme
    const mask = useSpeciesMask();
    const masked = board.isDiscovered && mask.species.includes(board.speciesId);
    const revealed = board.isDiscovered && !masked;
    const species = game.species.find(s => s.name === board.speciesId);
    const side = boardIndex === 0 ? 'left' : 'right';
    const isMascamites = species?.name === AlienBoardType.MASCAMITES;
    const isPlacingTrace = interactionState.type === 'PLACING_LIFE_TRACE';
    // Trace limitée à certains plateaux (ex: espèce où le joueur a déjà une trace de cette couleur)
    const isBoardAllowed = interactionState.type !== 'PLACING_LIFE_TRACE' || !interactionState.boardIndices || interactionState.boardIndices.includes(boardIndex);
    const hoverTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    // Infobulles où la souris peut entrer (danger Exertien, paliers Centauriens) : le plateau reste ouvert tant qu'elles sont affichées
    const [isPinnedTooltipOpen, setIsPinnedTooltipOpen] = useState(false);
    const panelRef = useRef<HTMLDivElement>(null);
    // Ouvert par une trace à placer (ou forcé), il reste ouvert après le choix : le joueur le replie
    const panel = useFoldablePanel(panelRef, { tutorialTarget: 'species', forcedOpen: isPlacingTrace || !!forceOpen, closeWhenReleased: false });
    // Mobile : le plateau ouvert tient dans la hauteur du système solaire
    const containerRef = useRef<HTMLDivElement>(null);
    const contentRef = useRef<HTMLDivElement>(null);
    useMobileFitZoom(containerRef, contentRef, 0.6);

    const handleMouseLeaveWithDelay = () => {
        hoverTimeoutRef.current = setTimeout(() => {
            setActiveTooltip(null);
            setIsPinnedTooltipOpen(false);
        }, 200);
    };

    const handleMouseEnterClearDelay = () => {
        if (hoverTimeoutRef.current) {
            clearTimeout(hoverTimeoutRef.current);
        }
    };

    // Cartes de la rangée de l'espèce : leur infobulle, où la souris peut entrer (pointerEvents 'auto'), garde le plateau
    // ouvert tant qu'elle est affichée ; elle sort du plateau, qui se replierait sinon en quittant le survol
    const setCardTooltip = useCallback((tooltip: ActiveTooltip | null) => {
        setIsPinnedTooltipOpen(tooltip?.pointerEvents === 'auto');
        setActiveTooltip(tooltip);
    }, [setActiveTooltip]);

    if (!board) return null;

    /** Le joueur doit poser une trace de cette couleur sur ce plateau (triangle de découverte cliquable) */
    const isPlacingColor = (colorType: LifeTraceType) => interactionState.type === 'PLACING_LIFE_TRACE'
        && (interactionState.color === colorType || interactionState.color === LifeTraceType.ANY) && isBoardAllowed;

    const renderAlienSlotTooltip = (colorType: LifeTraceType) => {
        const traces = board.lifeTraces.filter(t => t.type === colorType);
        let colorName = "";
        let colorHex = "";

        if (colorType === LifeTraceType.RED) {
            colorName = "Rouge";
            colorHex = "#ff6b6b";
        } else if (colorType === LifeTraceType.BLUE) {
            colorName = "Bleue";
            colorHex = "#4a9eff";
        } else if (colorType === LifeTraceType.YELLOW) {
            colorName = "Jaune";
            colorHex = "#ffd700";
        }

        return (
            <div className="alien-tooltip-container">
                <div className="alien-tooltip-header" style={{ color: colorHex }}>
                    Trace de vie {colorName}
                </div>

                {traces.length > 0 ? (
                    <div className="alien-tooltip-players">
                        <div className="tooltip-caption">Découvert par :</div>
                        {traces.map((trace, idx) => {
                            const player = game.players.find(p => p.id === trace.playerId);
                            return (
                                <div key={idx} className="alien-tooltip-player-row" style={{ color: player?.color || '#fff' }}>
                                    {player?.name || 'Inconnu'}
                                    {idx === 0 && <span className="alien-tooltip-bonus-label">(Bonus carte alien)</span>}
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    <div className="alien-tooltip-empty">Aucune trace découverte</div>
                )}

                <div className="alien-tooltip-bonuses">
                    <div className="alien-tooltip-bonus-row mb">
                        <span>Bonus découverte :</span>
                        <span className="alien-tooltip-bonus-value"><BonusIcons bonus={board.firstBonus} /></span>
                    </div>
                    <div className="alien-tooltip-bonus-row">
                        <span>Bonus suivants :</span>
                        <span className="alien-tooltip-bonus-value"><BonusIcons bonus={board.nextBonus} /></span>
                    </div>
                </div>
            </div>
        );
    };

    const getPlayerColor = (playerId: string) => {
        if (playerId === 'neutral') return '#888';
        return game.players.find(p => p.id === playerId)?.color || '#fff';
    };

    const renderBoardSlot = (type: LifeTraceType, index: number, bonus: Bonus, isInfinite: boolean, fixedSlotsLength: number) => {
        const color = TRACK_COLORS[type];
        // Joueur qui pose la trace (il peut ne pas être le joueur actif : secteur couvert par un robot)
        const currentPlayer = game.players.find(p => p.id === interactionState.playerId) ?? game.players[game.currentPlayerIndex];
        const isPlacing = interactionState.type === 'PLACING_LIFE_TRACE' && (interactionState.color === type || interactionState.color === LifeTraceType.ANY) && isBoardAllowed;

        const trace = board.lifeTraces.find(t => t.location === LifeTraceLocation.SPECIES && t.type === type && t.slotIndex === index);
        const isFilled = !!trace;
        // Spécimens Mascamites posés sur la piste bleue (le 7e à la découverte, puis ceux ramenés à destination),
        // face visible tant que la case est libre : leur récompense est celle de la case
        const specimenSlot = !isFilled && !isInfinite && type === LifeTraceType.BLUE && species?.name === AlienBoardType.MASCAMITES
          && index >= MASCAMITE_BOARD_SPECIMEN_SLOT && Object.keys(bonus).length > 0;
        // Case vide qui recevra un spécimen ramené à destination (SpeciesSystem.placeSpecimenOnTrack) : symbole estompé
        const awaitingSpecimen = !isFilled && !isInfinite && type === LifeTraceType.BLUE && species?.name === AlienBoardType.MASCAMITES
          && index >= MASCAMITE_BOARD_SPECIMEN_SLOT && Object.keys(bonus).length === 0;
        // Coûts de l'emplacement (valeurs négatives : tokens, données), payés en y posant la trace (SpeciesSystem.placeLifeTrace)
        const tokenCost = bonus.token && bonus.token < 0 ? -bonus.token : 0;
        const dataCost = bonus.data && bonus.data < 0 ? -bonus.data : 0;
        const canAfford = (currentPlayer.tokens || 0) >= tokenCost && currentPlayer.data >= dataCost;
        const isNext = index === 0 || (isInfinite && index === fixedSlotsLength) || !!board.lifeTraces.find(t => t.location === LifeTraceLocation.SPECIES && t.type === type && t.slotIndex === index - 1);
        // Case de la piste bleue des Mascamites sans spécimen : indisponible
        const available = !species || SpeciesSystem.isSpeciesSlotAvailable(species, type, index);
        // Arkhos : case du vaisseau de niveau N, N cadenas requis (cartes Sécurité désactivées du joueur qui pose la trace)
        const isArkhos = species?.name === AlienBoardType.ARKHOS;
        const locked = isArkhos && !isFilled ? levelRefusal(currentPlayer, index) : undefined;
        const isClickable = isPlacing && !isFilled && canAfford && available && !locked && (!isInfinite || isNext);

        // Dessin de la case : PV au centre ; autres gains et coûts (barrés d'une croix rouge) contre la case à 135°
        const hasCost = tokenCost > 0 || dataCost > 0;
        // Glyphides : jeton Glyphide de l'emplacement (bas, ou infini réapprovisionné), gagné avec la trace : dessiné comme un gain
        const glyphSymbol = bonus.glyphToken && species?.glyphs && (!isFilled || isInfinite)
            ? (isInfinite ? species.glyphs.onBoard.infinite : species.glyphs.onBoard.bottom)[type]
            : undefined;
        const slotBonus: Bonus = { ...bonus, glyphToken: undefined };
        const extraGains: Bonus = { ...slotBonus, pv: undefined, danger: undefined, token: tokenCost ? undefined : bonus.token, data: dataCost ? undefined : bonus.data };
        const slotSize = 28;

        const handleMouseEnter = (e: React.MouseEvent) => {
            // Case sans gain (emplacement infini sans jeton) : pas de ligne Bonus
            const gains: Bonus = { ...slotBonus, token: tokenCost ? undefined : bonus.token, data: dataCost ? undefined : bonus.data };
            // Amibe : à la place du symbole de section, les ressources des organites qu'il rapporterait à cet instant
            const sectionBonus = bonus.amoebaSection && species?.amoeba
                ? ResourceSystem.mergeBonuses(...sectionOrganelles(species.amoeba, bonus.amoebaSection).map(o => o.organelle.bonus))
                : undefined;
            // Amibe : gains de la case et ressources des organites de la section additionnés (PV sommés)
            const sectionEmpty = !!sectionBonus && isEmptyBonus(sectionBonus);
            const shownGains: Bonus = sectionBonus ? ResourceSystem.mergeBonuses({ ...gains, amoebaSection: undefined }, sectionBonus) : gains;
            const bonusText = isEmptyBonus(shownGains) && !glyphSymbol && !sectionEmpty ? undefined : <>
                {!isEmptyBonus(shownGains) && <BonusIcons bonus={shownGains} />}
                {glyphSymbol && <GlyphIcon symbol={glyphSymbol} size={16} />}
                {sectionEmpty && <span className="alien-slot-organelles">(aucun organite)</span>}
            </>;
            const costSymbols = tokenCost || dataCost
                ? <BonusIcons bonus={{ token: tokenCost || undefined, data: dataCost || undefined }} />
                : null;
            
            // Même infobulle que les autres emplacements : état, coût et bonus sur une ligne, puis l'action ou la raison
            // (dans la couleur de l'état : rouge si indisponible)
            // Case libre : disponible pendant la pose d'une trace de sa couleur ; sinon indisponible (coût trop élevé,
            // case à spécimen, ou en attente d'une trace de vie de sa couleur)
            let status = 'Indisponible';
            let statusColor = SLOT_COLORS.unavailable;
            let note: string;
            if (isFilled) {
                const player = game.players.find(p => p.id === trace?.playerId);
                status = `Occupé par ${player?.name || 'Inconnu'}`;
                statusColor = player?.color || '#ccc';
                note = '';
            } else if (isClickable) {
                status = 'Disponible';
                statusColor = SLOT_COLORS.available;
                note = 'Cliquez pour poser la trace de vie';
            } else if (locked) {
                note = 'Nécessite de désactiver les cartes Sécurité ci-dessus';
            } else if (!canAfford) {
                note = tokenCost && (currentPlayer.tokens || 0) < tokenCost ? `Nécessite ${amount(tokenCost, 'token')}` : `Nécessite ${amount(dataCost, 'donnée')}`;
            } else if (!available || ResourceSystem.formatBonus(bonus).length <= 0) {
                note = awaitingSpecimen ? 'Recevra le prochain spécimen Mascamite ramené à destination' : 'Nécessite un jeton';
            } else {
                note = `Nécessite une trace de vie ${TRACE_WORDS[type]}`;
            }

            setActiveTooltip({
                content: <SlotTooltip status={status} statusColor={statusColor} cost={costSymbols} value={bonusText} note={note} />,
                rect: e.currentTarget.getBoundingClientRect(),
            });
        };

        const style: React.CSSProperties & { '--slot-glow'?: string } = {
            borderColor: color,
            cursor: isClickable ? 'pointer' : 'help',
            transition: 'box-shadow 0.15s',
            pointerEvents: 'auto',
            // Case à cliquer : halo de sa couleur qui pulse, comme les autres emplacements (.seti-slot-highlight)
            '--slot-glow': color,
        };
        // Case libre dont le joueur ne peut pas payer le coût, ou case d'Arkhos encore sécurisée (cadenas fermés) : grisée
        const isDimmed = !isFilled && (!canAfford || !!locked);

        if (isInfinite) {
            style.zIndex = 1;
            style.width = '28px';
            style.height = '28px';
            style.borderRadius = '50%';
            style.border = `2px solid ${color}`;
            style.background = isClickable ? '#32373c' : '#14171a';
        } else {
            style.backgroundColor = isFilled ? getPlayerColor(trace!.playerId) : (isClickable ? '#32373c' : '#14171a');
        }

        const costBonus: Bonus = { token: tokenCost || undefined, data: dataCost || undefined };
        const showGains = !isFilled && !specimenSlot && (hasCost || hasExtraGains(extraGains) || !!glyphSymbol);

        // Le badge des gains est à côté de la case (et non dedans) : son infobulle ne se mêle pas à celle de la case
        return (
            <div key={`${isInfinite ? 'inf' : 'fixed'}-${index}`} className="alien-slot-wrap">
            <div
                className={`alien-slot ${isInfinite ? 'infinite' : 'fixed'} ${isFilled ? 'filled' : ''} ${isClickable ? 'clickable seti-slot-highlight' : ''} ${isDimmed ? 'seti-slot-dimmed' : ''}`}
                style={style}
                onClick={(e) => {
                    e.stopPropagation();
                    if (isClickable) onPlaceLifeTrace(boardIndex, type, LifeTraceLocation.SPECIES, index);
                }}
                onMouseEnter={handleMouseEnter}
                onMouseLeave={() => setActiveTooltip(null)}
            >
                {awaitingSpecimen && <div className="alien-specimen-placeholder"><MascamiteIcon size={18} /></div>}
                {specimenSlot && <div className="alien-board-specimen"><BonusIcons bonus={bonus} size={ResourceSystem.formatBonus(bonus).length > 1 ? 9 : 14} /></div>}
                {!isFilled && !specimenSlot && !!bonus.pv && <VictoryPointsIcon amount={bonus.pv} size={22} />}
            </div>
            {showGains && (
                // Gains autres que les PV et coûts barrés, à 135° (en bas à droite) comme les cases du système solaire
                <div className="alien-slot-gains" style={{ left: `${slotSize / 2 + atAngle(slotSize / 2, 135).x - 4}px`, top: `${slotSize / 2 + atAngle(slotSize / 2, 135).y - 4}px` }}>
                    {hasCost && (
                        <HoverTooltip content={`Coût : ${ResourceSystem.formatBonus(costBonus).join(', ')} (payé en posant la trace)`} className="alien-slot-cost">
                            <BonusIcons bonus={costBonus} size={12} empty={null} />
                            <svg className="alien-slot-cost-cross" viewBox="0 0 10 10" preserveAspectRatio="none" aria-hidden="true">
                                <path d="M1 1 L9 9 M9 1 L1 9" />
                            </svg>
                        </HoverTooltip>
                    )}
                    {hasExtraGains(extraGains) && <BonusIcons bonus={extraGains} size={12} empty={null} tooltips />}
                    {glyphSymbol && <HoverTooltip content={`Jeton Glyphide ${glyphSymbol}`} nested className="symbol-help"><GlyphIcon symbol={glyphSymbol} size={14} /></HoverTooltip>}
                </div>
            )}
            </div>
        );
    };

    const renderSpeciesTrack = (type: LifeTraceType) => {
        if (!species) return null;
        // Arkhos : cartes Sécurité et cadenas ouverts du joueur de cet écran (sinon du joueur qui a la main)
        const arkhosViewer = game.players.find(p => p.type === 'human') ?? game.players[game.currentPlayerIndex];
        const arkhosPadlocks = padlocksOf(arkhosViewer);
        
        let fixedSlots: Bonus[] = [];
        let infiniteSlot: Bonus = {};
        
        if (type === LifeTraceType.RED) {
            fixedSlots = species.fixedSlots.redlifetrace;
            infiniteSlot = species.infiniteSlots.redlifetrace;
        } else if (type === LifeTraceType.YELLOW) {
            fixedSlots = species.fixedSlots.yellowlifetrace;
            infiniteSlot = species.infiniteSlots.yellowlifetrace;
        } else if (type === LifeTraceType.BLUE) {
            fixedSlots = species.fixedSlots.bluelifetrace;
            infiniteSlot = species.infiniteSlots.bluelifetrace;
        }

        // Emplacement infini au-dessus de la piste (pas pour les Mascamites ni les Exertiens) : le cercle est toujours
        // l'emplacement libre suivant, les traces déjà posées s'empilent au-dessus en pastilles (les 3 dernières, « +n » au-delà)
        const renderInfiniteSlots = () => {
            const placed = board.lifeTraces
                .filter(t => t.location === LifeTraceLocation.SPECIES && t.type === type && t.slotIndex !== undefined && t.slotIndex >= fixedSlots.length)
                .sort((a, b) => a.slotIndex! - b.slotIndex!);
            const taken = new Set(placed.map(t => t.slotIndex));
            let nextIndex = fixedSlots.length;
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
                        {renderBoardSlot(type, nextIndex, infiniteSlot, true, fixedSlots.length)}
                        {shown.length === 0
                            ? [0.6, 0.35].map((opacity, idx) => <div key={`dot-${idx}`} className="alien-infinite-dot" style={{ background: TRACK_COLORS[type], opacity }} />)
                            : [...shown].reverse().map(trace => (
                                <div
                                    key={trace.id}
                                    className="alien-infinite-trace"
                                    style={{ background: getPlayerColor(trace.playerId) }}
                                    onMouseEnter={e => showTraceTooltip(e, trace)}
                                    onMouseLeave={() => setActiveTooltip(null)}
                                />
                            ))}
                        {hidden > 0 && <div className="alien-infinite-more">+{hidden}</div>}
                    </div>
                </div>
            );
        };
        const infiniteSlots = SpeciesSystem.hasInfiniteSlot(species, type) && renderInfiniteSlots();

        return (
            <div className="alien-track-column">
                {infiniteSlots}
                {isMascamites && type === LifeTraceType.BLUE && fixedSlots.length > MASCAMITE_BLUE_COLUMN ? (
                    <>
                        {/* Les jetons du haut en triangle (base à droite, pointe vers la gauche) pour garder la hauteur des autres plateaux */}
                        <div className="alien-mascamite-triangle">
                            {mascamiteTriangleColumns(fixedSlots.length).map((column, columnIndex) => (
                                <div key={columnIndex} className="alien-mascamite-triangle-column">
                                    {column.map(index => renderBoardSlot(type, index, fixedSlots[index], false, fixedSlots.length))}
                                </div>
                            ))}
                        </div>
                        <div className="alien-fixed-slots-container">
                            {fixedSlots.slice(0, MASCAMITE_BLUE_COLUMN).map((_, i) => MASCAMITE_BLUE_COLUMN - 1 - i)
                                .map(index => renderBoardSlot(type, index, fixedSlots[index], false, fixedSlots.length))}
                        </div>
                    </>
                ) : species?.name === AlienBoardType.ARKHOS ? (
                    // Arkhos : niveau 0 en haut, niveau 3 en bas (comme le plateau du jeu) ; rangées séparées par un trait
                    // pointillé et, à gauche de la 1re colonne, les cadenas requis empilés (un par niveau)
                    <div className="alien-fixed-slots-container arkhos-levels">
                        {arkhosViewer?.arkhosSecurity && (
                            <SecurityCardSlot card={securityCardOfColor(arkhosViewer, type)} color={type} setActiveTooltip={setCardTooltip} />
                        )}
                        {fixedSlots.map((_, index) => (
                            <div key={`level-${index}`} className={`alien-danger-zone arkhos-level ${index > 0 && type === LifeTraceType.RED ? 'with-line' : ''}`}>
                                {type === LifeTraceType.RED && index > 0 && (
                                    <HoverTooltip nested className="alien-danger-zone-label arkhos-padlocks help-cursor"
                                        content={<PadlockTooltip colors={(arkhosViewer.arkhosSecurity ?? []).map(securityCardColor)} />}>
                                        {Array.from({ length: index }, (_, i) => <PadlockIcon key={i} size={10} open={i < arkhosPadlocks} />)}
                                    </HoverTooltip>
                                )}
                                {renderBoardSlot(type, index, fixedSlots[index], false, fixedSlots.length)}
                            </div>
                        ))}
                    </div>
                ) : (
                <div className="alien-fixed-slots-container">
                    {dangerZones(fixedSlots).map((zone, zoneIndex) => zone.danger === undefined
                        ? zone.indices.map(index => renderBoardSlot(type, index, fixedSlots[index], false, fixedSlots.length))
                        : (
                            // Exertiens : emplacements regroupés par zone de danger ; la première colonne dessine le trait
                            // pointillé au-dessus de la zone (de part et d'autre des slots) et le label de la zone
                            <div key={`zone-${zoneIndex}`} className={`alien-danger-zone ${zoneIndex > 0 && type === LifeTraceType.RED ? 'with-line' : ''}`}>
                                {type === LifeTraceType.RED && <span className="alien-danger-zone-label">☣ {zone.danger}</span>}
                                {zone.indices.map(index => renderBoardSlot(type, index, fixedSlots[index], false, fixedSlots.length))}
                            </div>
                        ))}
                </div>
                )}
            </div>
        );
    };

    return (
        <div ref={containerRef} className={`alien-board-container ${side}`} data-tutorial="species">
            <div ref={panelRef} onMouseLeave={panel.onMouseLeave}
                className={`seti-foldable-container seti-icon-panel alien-foldable-container ${panel.isOpen || isPinnedTooltipOpen ? 'open' : 'collapsed'}${panel.noHover ? ' no-hover' : ''}`}>
                <div ref={contentRef} className="seti-foldable-content alien-foldable-content">
                    {masked && (
                        <>
                            <div className="alien-species-header">
                                <div className="alien-species-title-row"><div className="alien-species-id">Espèce découverte</div></div>
                            </div>
                            <div className="alien-masked-note">Découvrez cette espèce en partie pour voir ses règles, ses pistes et ses cartes.</div>
                        </>
                    )}
                    {revealed && (
                        <div className="alien-species-header">
                            <div className="alien-species-title-row">
                                {/* Écran tactile : un appui ouvre l'infobulle (description, icônes de l'espèce) et la laisse ouverte */}
                                <div data-tap-tooltip
                                    className="alien-species-id help-cursor"
                                    onMouseEnter={(e) => {
                                        if (species && species.description) {
                                            const rect = e.currentTarget.getBoundingClientRect();
                                            setActiveTooltip({
                                                content: (
                                                    <div className="alien-species-tooltip">
                                                        <div className="alien-species-name">{species.name}</div>
                                                        <div className="alien-species-description">{species.description}</div>
                                                    </div>
                                                ),
                                                rect
                                            });
                                        }
                                    }}
                                    onMouseLeave={() => setActiveTooltip(null)}
                                >
                                    {board.speciesId}
                                    {/* Documentation de l'espèce, en exposant de son nom */}
                                    {onOpenDocumentation && board.speciesId && (
                                        <button type="button" className="alien-species-doc-btn" aria-label={`Documentation : ${board.speciesId}`} data-long-press-tooltip
                                            onClick={(e) => { e.stopPropagation(); setActiveTooltip(null); onOpenDocumentation(SPECIES_DOC_SECTIONS[board.speciesId]); }}
                                            onMouseEnter={(e) => { e.stopPropagation(); setActiveTooltip({ content: `Règles des ${board.speciesId} dans la documentation`, rect: e.currentTarget.getBoundingClientRect() }); }}>
                                            <DocumentationIcon size={13} />
                                        </button>
                                    )}
                                </div>
                                {board.speciesId === AlienBoardType.OUMUAMUA && (
                                    <div data-tap-tooltip
                                        className="alien-oumuamua-token"
                                        onMouseEnter={(e) => {
                                            const rect = e.currentTarget.getBoundingClientRect();
                                            const content = (
                                                <div className="alien-tokens-tooltip">
                                                    <div className="alien-tokens-title">Tokens</div>
                                                    {game.players.map(p => (
                                                        <div key={p.id} className="alien-tokens-row">
                                                            <span style={{ color: p.color, fontWeight: 'bold' }}>{p.name}</span>
                                                            <span className="count-badge">{p.tokens || 0}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            );
                                            setActiveTooltip({ content, rect });
                                        }}
                                        onMouseLeave={() => setActiveTooltip(null)}
                                    >
                                        <ResourceIcon kind="token" size={22} />
                                    </div>
                                )}
                                {board.speciesId === AlienBoardType.CENTAURIENS && (
                                    <div data-tap-tooltip className="alien-centaurien-milestones"
                                        onMouseEnter={(e) => {
                                            // Infobulle où la souris peut entrer (tuiles Message) ; le plateau reste ouvert tant qu'elle est affichée
                                            handleMouseEnterClearDelay();
                                            setIsPinnedTooltipOpen(true);
                                            const content = <CentaurienMilestonesTooltip game={game} species={species} onEnter={handleMouseEnterClearDelay} onLeave={handleMouseLeaveWithDelay} />;
                                            setActiveTooltip({ content, rect: e.currentTarget.getBoundingClientRect(), pointerEvents: 'auto' });
                                        }}
                                        onMouseLeave={handleMouseLeaveWithDelay}
                                    >
                                        <CentaurienMessageIcon size={22} />
                                    </div>
                                )}
                                {board.speciesId === AlienBoardType.MASCAMITES && (
                                    <div data-tap-tooltip className="alien-mascamite-specimens"
                                        onMouseEnter={(e) => {
                                            // Infobulle où la souris peut entrer (symboles des gains) ; le plateau reste ouvert tant qu'elle est affichée
                                            handleMouseEnterClearDelay();
                                            setIsPinnedTooltipOpen(true);
                                            const content = <MascamiteSpecimensTooltip game={game} onEnter={handleMouseEnterClearDelay} onLeave={handleMouseLeaveWithDelay} />;
                                            setActiveTooltip({ content, rect: e.currentTarget.getBoundingClientRect(), pointerEvents: 'auto' });
                                        }}
                                        onMouseLeave={handleMouseLeaveWithDelay}
                                    >
                                        <MascamiteIcon size={22} />
                                    </div>
                                )}
                                {board.speciesId === AlienBoardType.ARKHOS && (
                                    <div className="alien-mascamite-specimens"
                                        onMouseEnter={(e) => setActiveTooltip({ content: <ArkhosPadlocksTooltip game={game} />, rect: e.currentTarget.getBoundingClientRect() })}
                                        onMouseLeave={() => setActiveTooltip(null)}
                                    >
                                        <ExplorationSymbol kind="minor" size={22} muted />
                                    </div>
                                )}
                                {board.speciesId === AlienBoardType.GLYPHIDES && species?.glyphs && (
                                    <div className="alien-glyph-pile"
                                        onMouseEnter={(e) => setActiveTooltip({
                                            rect: e.currentTarget.getBoundingClientRect(),
                                            content: (
                                                <div className="alien-tokens-tooltip">
                                                    <div className="alien-tokens-title">Jetons Glyphide ({species.glyphs!.pile.length} en pile)</div>
                                                    {/* Jetons de chaque joueur pour les 7 symboles, en colonnes alignées, et PV de leurs séries en fin de partie */}
                                                    <div className="alien-glyph-table">
                                                        <span />
                                                        {GLYPH_SYMBOLS.map(symbol => <span key={symbol} className="alien-glyph-head"><GlyphIcon symbol={symbol} size={16} /></span>)}
                                                        <span className="alien-glyph-head">Séries</span>
                                                        {game.players.map(p => (
                                                            <React.Fragment key={p.id}>
                                                                <span style={{ color: p.color, fontWeight: 'bold' }}>{p.name}</span>
                                                                {GLYPH_SYMBOLS.map(symbol => {
                                                                    const count = p.glyphs.filter(g => g === symbol).length;
                                                                    return <span key={symbol} className={`alien-glyph-cell ${count ? '' : 'none'}`}>{count}</span>;
                                                                })}
                                                                <span className="alien-glyph-sets">{glyphSetPoints(p.glyphs)} PV</span>
                                                            </React.Fragment>
                                                        ))}
                                                    </div>
                                                </div>
                                            ),
                                        })}
                                        onMouseLeave={() => setActiveTooltip(null)}
                                    >
                                        <GlyphIcon size={22} />
                                    </div>
                                )}
                                {board.speciesId === AlienBoardType.EXERTIENS && (
                                    <div data-tap-tooltip className="alien-exertien-danger"
                                        onMouseEnter={(e) => {
                                            handleMouseEnterClearDelay();
                                            setIsPinnedTooltipOpen(true);
                                            const rect = e.currentTarget.getBoundingClientRect();
                                            const content = (
                                                <ExertienDangerTooltip
                                                    game={game}
                                                    onEnter={handleMouseEnterClearDelay}
                                                    onLeave={handleMouseLeaveWithDelay}
                                                />
                                            );
                                            setActiveTooltip({ content, rect, pointerEvents: 'auto' });
                                        }}
                                        onMouseLeave={handleMouseLeaveWithDelay}
                                    >
                                        ☣️
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                    {/* Arkhos : pas de pioche Alien (ses cartes Sécurité sont distribuées devant les joueurs) */}
                    {revealed && species && species.name !== AlienBoardType.ARKHOS && (
                        <SpeciesCardArea 
                            species={species}
                            interactionState={interactionState}
                            onCardClick={onSpeciesCardClick}
                            setActiveTooltip={setCardTooltip}
                        />
                    )}
                    {revealed && species?.amoeba && <AmoebaBoard state={species.amoeba} />}
                    {revealed && board.isDiscovered && species?.arkhos && <ArkhosBoard state={species.arkhos} />}
                    {revealed && species?.glyphs && (
                        <TranslationBoard state={species.glyphs}
                            player={onDecipher && game.players[game.currentPlayerIndex].type === 'human' && interactionState.type === 'IDLE' ? game.players[game.currentPlayerIndex] : undefined}
                            onDecipher={onDecipher}
                            showTooltip={(e, content) => {
                                // Infobulle où la souris peut entrer (jetons à déchiffrer) : le plateau reste ouvert tant qu'elle est affichée
                                handleMouseEnterClearDelay();
                                setIsPinnedTooltipOpen(true);
                                setActiveTooltip({ content, rect: e.currentTarget.getBoundingClientRect(), pointerEvents: 'auto', onMouseEnter: handleMouseEnterClearDelay, onMouseLeave: handleMouseLeaveWithDelay });
                            }}
                            hideTooltip={handleMouseLeaveWithDelay} />
                    )}
                    {revealed && (
                        <div className="alien-tracks-container">
                            <div className="alien-track-column-wrapper">
                                {board.isDiscovered && species && renderSpeciesTrack(LifeTraceType.RED)}
                            </div>
                            <div className="alien-track-column-wrapper">
                                {board.isDiscovered && species && renderSpeciesTrack(LifeTraceType.YELLOW)}
                            </div>
                            <div className="alien-track-column-wrapper">
                                {board.isDiscovered && species && renderSpeciesTrack(LifeTraceType.BLUE)}
                            </div>
                        </div>
                    )}
                    <div className="alien-triangles-container">
                        <div className="alien-track-column-wrapper">
                            <AlienTriangleSlot color="red"
                                traces={board.lifeTraces.filter(t => t.type === LifeTraceType.RED && (t.location === LifeTraceLocation.TRIANGLE || t.location === undefined))}
                                game={game}
                                isClickable={isPlacingColor(LifeTraceType.RED)}
                                onClick={() => onPlaceLifeTrace(boardIndex, LifeTraceType.RED, LifeTraceLocation.TRIANGLE)}
                                onMouseEnter={(e) => {
                                    const rect = e.currentTarget.getBoundingClientRect();
                                    setActiveTooltip({ content: renderAlienSlotTooltip(LifeTraceType.RED), rect });
                                }}
                                onMouseLeave={() => setActiveTooltip(null)}
                            />
                        </div>
                        <div className="alien-track-column-wrapper">
                            <AlienTriangleSlot color="yellow"
                                traces={board.lifeTraces.filter(t => t.type === LifeTraceType.YELLOW && (t.location === LifeTraceLocation.TRIANGLE || t.location === undefined))}
                                game={game}
                                isClickable={isPlacingColor(LifeTraceType.YELLOW)}
                                onClick={() => onPlaceLifeTrace(boardIndex, LifeTraceType.YELLOW, LifeTraceLocation.TRIANGLE)}
                                onMouseEnter={(e) => {
                                    const rect = e.currentTarget.getBoundingClientRect();
                                    setActiveTooltip({ content: renderAlienSlotTooltip(LifeTraceType.YELLOW), rect });
                                }}
                                onMouseLeave={() => setActiveTooltip(null)}
                            />
                        </div>
                        <div className="alien-track-column-wrapper">
                            <AlienTriangleSlot color="blue"
                                traces={board.lifeTraces.filter(t => t.type === LifeTraceType.BLUE && (t.location === LifeTraceLocation.TRIANGLE || t.location === undefined))}
                                game={game}
                                isClickable={isPlacingColor(LifeTraceType.BLUE)}
                                onClick={() => onPlaceLifeTrace(boardIndex, LifeTraceType.BLUE, LifeTraceLocation.TRIANGLE)}
                                onMouseEnter={(e) => {
                                    const rect = e.currentTarget.getBoundingClientRect();
                                    setActiveTooltip({ content: renderAlienSlotTooltip(LifeTraceType.BLUE), rect });
                                }}
                                onMouseLeave={() => setActiveTooltip(null)}
                            />
                        </div>
                     </div>
                </div>
                <div className="seti-foldable-header" onClick={() => { setIsPinnedTooltipOpen(false); panel.toggle(); }}>
                    {/* Icône grisée tant que l'espèce n'est pas découverte, verte ensuite */}
                    <span className={`panel-icon alien-panel-icon${board.isDiscovered ? ' discovered' : ''}`}>👽</span>
                    <span className="panel-title">Alien</span>
                </div>
            </div>
        </div>
    );
};

/** Mémoïsé : redessiné seulement quand ses props changent (partie, interaction…), pas à chaque rendu de BoardUI */
export const AlienBoardUI = React.memo(AlienBoardUIView);
