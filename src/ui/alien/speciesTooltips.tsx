import React, { useState } from 'react';
import { AlienBoard, AlienBoardType, Card, CardType, Game, GamePhase, LifeTraceType, Player, Species } from '../../core/types';
import { GLYPH_SYMBOLS, glyphSetPoints } from '../../core/glyphs';
import { padlocksOf, SECURITY_CARD_COUNT } from '../../core/arkhos';
import { ScoreManager } from '../../engine/ScoreManager';
import { SpeciesSystem } from '../../systems/SpeciesSystem';
import { PadlockIcon } from '../components/ArkhosIcons';
import { BonusIcons } from '../components/BonusIcons';
import { DeckPile } from '../components/CardBack';
import { CardTooltip } from '../components/CardTooltip';
import { CentaurienMessageTile } from '../components/CentaurienMessageTile';
import { CentaurienMessageIcon, LifeTraceIcon, ResourceIcon, VictoryPointsIcon } from '../components/GameIcons';
import { GlyphIcon } from '../components/GlyphIcon';
import { CardContent } from '../components/HandCard';
import { HoverTooltip } from '../components/HoverTooltip';
import { SlotTooltip } from '../components/SlotTooltip';
import { useCloseTooltipOnClick } from '../hooks/useCloseTooltipOnClick';
import { SLOT_COLORS } from '../styles/slotColors';
import { Tooltip } from '../Tooltip';
import { TRACE_ICON_COLORS, TRACK_COLORS } from './tracks';

/* Contenu des infobulles du plateau Alien (AlienBoardUI) */

/**
 * Arkhos : infobulle d'un cadenas (carte Sécurité, rangée du vaisseau) : les traces à poser dans l'emplacement excédentaire
 * pour désactiver les cartes Sécurité encore actives, en bleu italique
 */
export const PadlockTooltip: React.FC<{ colors: LifeTraceType[] }> = ({ colors }) => (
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

/** Planètes où les Mascamites déposent leurs spécimens, dans l'ordre affiché */
const SPECIMEN_PLANETS = [{ id: 'jupiter', name: 'Jupiter' }, { id: 'saturn', name: 'Saturne' }];

/**
 * Infobulle du symbole Mascamites : les spécimens encore sur Jupiter et Saturne, une ligne par planète. Un spécimen
 * se lit (gains en symboles, chacun avec son infobulle) seulement si le joueur de cet écran a le droit de le voir
 * (SpeciesSystem.canSeeSpecimens : il a déjà prélevé ou étudié un spécimen de la planète), sinon « ? ».
 */
export const MascamiteSpecimensTooltip: React.FC<{ game: Game; onEnter: () => void; onLeave: () => void }> = ({ game, onEnter, onLeave }) => {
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
export const ArkhosPadlocksTooltip: React.FC<{ game: Game }> = ({ game }) => (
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

/** Oumuamua : tokens de chaque joueur */
export const TokensTooltip: React.FC<{ game: Game }> = ({ game }) => (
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

/** Glyphides : jetons de chaque joueur pour les 7 symboles, en colonnes alignées, et PV de leurs séries en fin de partie */
export const GlyphTokensTooltip: React.FC<{ game: Game; pileCount: number }> = ({ game, pileCount }) => (
    <div className="alien-tokens-tooltip">
        <div className="alien-tokens-title">Jetons Glyphide ({pileCount} en pile)</div>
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
);

/** Dangers et cartes Exertiens d'un joueur : son nom et le danger que le joueur de cet écran a le droit de voir */
const DangerHeader: React.FC<{ game: Game; player: Player; viewerId?: string }> = ({ game, player, viewerId }) => {
    const visible = ScoreManager.visibleExertienDanger(game, player, viewerId);
    return (
        <div className="alien-danger-player-header">
            <span style={{ color: player.color, fontWeight: 'bold' }}>{player.name}</span>
            <span className="count-badge">{visible.danger}{visible.hidden ? ' + ?' : ''}</span>
        </div>
    );
};

const exertienCards = (cards: Card[]) => cards.filter(c => c.type === CardType.EXERTIEN);

/** Vos propres cartes : celles encore en main d'abord (à jouer aux prochains paliers), puis les jouées */
const OwnExertienCards: React.FC<{ player: Player; onHover: (hovered: { card: Card, rect: DOMRect } | null) => void }> = ({ player, onHover }) => {
    const held = exertienCards(player.cards);
    const played = exertienCards(player.playedCards);
    if (held.length + played.length === 0) return <div className="alien-empty-note">Aucune carte Exertien</div>;
    // Carte encore en main : estompée et marquée « À jouer » ; carte jouée : son danger compte
    const tile = (card: Card, state: 'held' | 'played') => (
        <div key={card.id} className={`seti-common-card alien-danger-card ${state}`}
            data-tap-tooltip
            onMouseEnter={(e) => onHover({ card, rect: e.currentTarget.getBoundingClientRect() })}
            onMouseLeave={() => onHover(null)}
        >
            <CardContent card={card} highlightedAttribute="freeAction" />
            <span className={`alien-danger-card-state ${state}`}>{state === 'held' ? 'À jouer' : 'Jouée'}</span>
        </div>
    );
    return (
        <>
            <div className="alien-exertien-count">
                {held.length > 0 ? `${held.length} carte${held.length > 1 ? 's' : ''} Exertien à jouer` : 'Aucune carte Exertien à jouer'}
                {' · '}
                {played.length > 0 ? `${played.length} jouée${played.length > 1 ? 's' : ''} (danger compté)` : 'aucune jouée'}
            </div>
            <div className="alien-danger-cards">
                {held.map(card => tile(card, 'held'))}
                {played.map(card => tile(card, 'played'))}
            </div>
        </>
    );
};

/** Cartes d'un adversaire (robot, autre joueur en ligne) : face cachée, en deux piles comptées (à jouer, jouées) */
const OpponentExertienPiles: React.FC<{ player: Player }> = ({ player }) => {
    const held = exertienCards(player.cards).length;
    const played = exertienCards(player.playedCards).length;
    return (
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
    );
};

/**
 * Danger Exertien : cartes de chaque joueur sur une ligne ; le détail de la carte survolée s'affiche dans sa propre
 * infobulle, qui peut recouvrir celle-ci. Les cartes Exertiens des adversaires restent cachées (jouées face cachée
 * jusqu'au décompte final) : dos des cartes jouées, et seul le danger de la piste (+ ? s'ils en ont joué)
 */
export const ExertienDangerTooltip: React.FC<{ game: Game; onEnter: () => void; onLeave: () => void }> = ({ game, onEnter, onLeave }) => {
    const [hoveredCard, setHoveredCard] = useState<{ card: Card, rect: DOMRect } | null>(null);
    useCloseTooltipOnClick(() => setHoveredCard(null));
    // Joueur de cet écran : le seul humain de la partie affichée (en ligne, les autres humains y sont des robots)
    const viewerId = game.players.find(player => player.type === 'human')?.id;
    const isHidden = (p: Player) => p.id !== viewerId && game.phase !== GamePhase.FINAL_SCORING;
    const opponents = game.players.filter(isHidden);

    return (
        <div className="seti-tooltip-wide alien-danger-tooltip" onMouseEnter={onEnter} onMouseLeave={onLeave}>
            <div className="alien-tooltip-title">Niveau de danger</div>
            {game.players.filter(p => !isHidden(p)).map(p => (
                <div key={p.id} className="alien-danger-player">
                    <DangerHeader game={game} player={p} viewerId={viewerId} />
                    <OwnExertienCards player={p} onHover={setHoveredCard} />
                </div>
            ))}
            {/* Adversaires : tous sur une même ligne */}
            {opponents.length > 0 && (
                <div className="alien-danger-opponents">
                    {opponents.map(p => (
                        <div key={p.id} className="alien-danger-player alien-danger-opponent">
                            <DangerHeader game={game} player={p} viewerId={viewerId} />
                            <OpponentExertienPiles player={p} />
                        </div>
                    ))}
                </div>
            )}
            {hoveredCard && <Tooltip content={<CardTooltip card={hoveredCard.card} />} targetRect={hoveredCard.rect} disableCollision />}
        </div>
    );
};

/**
 * Centauriens, en symboles : paliers de chaque joueur (PV à atteindre, message ou réception d'une carte, coche une fois
 * pris), puis les 4 tuiles Message sur une ligne (une tuile prise est grisée, au bord de la couleur du joueur).
 * La souris peut y entrer (onEnter / onLeave) : chaque tuile a sa propre infobulle (état, récompense)
 */
export const CentaurienMilestonesTooltip: React.FC<{ game: Game; species?: Species; onEnter: () => void; onLeave: () => void }> = ({ game, species, onEnter, onLeave }) => (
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

const TRACE_NAMES: Partial<Record<LifeTraceType, string>> = { [LifeTraceType.RED]: 'Rouge', [LifeTraceType.BLUE]: 'Bleue', [LifeTraceType.YELLOW]: 'Jaune' };

/** Triangle de découverte : traces déjà posées, bonus de la première et des suivantes */
export const DiscoveryTooltip: React.FC<{ game: Game; board: AlienBoard; color: LifeTraceType }> = ({ game, board, color }) => {
    const traces = board.lifeTraces.filter(t => t.type === color);
    return (
        <div className="alien-tooltip-container">
            <div className="alien-tooltip-header" style={{ color: TRACK_COLORS[color] }}>
                Trace de vie {TRACE_NAMES[color]}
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
