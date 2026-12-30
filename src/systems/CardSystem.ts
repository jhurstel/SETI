import { handCards, isExertienCard } from '../core/hand';
import { GLYPH_SYMBOLS, parseGlyphSymbol } from '../core/glyphs';
import { parseAmoebaColor } from '../core/amoeba';
import { effectNumber, effectString, effectAmount } from '../core/cardEffects';
import { cloneGame } from '../core/cloneGame';
import { Game, Card, ProbeState, FreeActionType, Bonus, GAME_CONSTANTS, RevenueType, CardType, Mission, HistoryEntry, InteractionState, LifeTraceType, Player, CardEffect, SectorType, TechnologyCategory, CostType, AlienBoardType, LifeTraceLocation, RuleCheck } from '../core/types';
import { createRotationState, getCell, getAdjacentCells, getObjectPosition, getAbsoluteSectorForProbe, calculateReachableCells } from '../core/SolarSystemPosition';
import { ResourceSystem } from './ResourceSystem';
import { ProbeSystem } from './ProbeSystem';
import { ScanSystem } from './ScanSystem';
import { SpeciesSystem } from './SpeciesSystem';
import { AgencySystem } from './AgencySystem';
import { uniqueId } from '../core/ids';
import { addImmediateEffects, applyPassiveEffect, lifeTraceColor, PlayCardContext } from './PlayCardEffects';
import { privateText } from '../core/historyText';
import { requirePlayer } from '../core/players';
import { REVENUE_GAINS } from '../core/agencyRules';

/** Télescopes spatiaux (un déplacement, puis un signal depuis une sonde) et Grands Observatoires (un signal par sonde) */
const CARDS_WITH_ORDERED_GAINS = ['27', '28', '29', '30'];

/** Missions déclenchées en jouant une carte, selon son coût */
/** Orbiteurs ou atterrisseurs demandés par la mission « total » (carte 132, Navette Spatiale) */
const ORBITERS_OR_LANDERS_TOTAL = 5;

const PLAY_COST_TRIGGERS:Record<number, string> = { 1: 'GAIN_ON_PLAY_1_CREDIT', 2: 'GAIN_ON_PLAY_2_CREDITS', 3: 'GAIN_ON_PLAY_3_CREDITS' };

/** Actions gratuites des cartes défaussées : ce qu'il faut pour en profiter et ce qu'elles rapportent */
const FREE_ACTION_DISCARDS: Partial<Record<FreeActionType, { needs: 'probe' | 'data' | 'media' | 'none', gain: string, bonus: Bonus }>> = {
    [FreeActionType.MOVEMENT]: { needs: 'probe', gain: '1 Déplacement', bonus: { movements: 1 } },
    [FreeActionType.DATA]: { needs: 'data', gain: '1 Donnée', bonus: { data: 1 } },
    [FreeActionType.MEDIA]: { needs: 'media', gain: '1 Média', bonus: { media: 1 } },
    [FreeActionType.PV_MOVEMENT]: { needs: 'probe', gain: '1 PV et 1 Déplacement', bonus: { pv: 1, movements: 1 } },
    [FreeActionType.PV_DATA]: { needs: 'data', gain: '1 PV et 1 Donnée', bonus: { pv: 1, data: 1 } },
    [FreeActionType.TWO_MEDIA]: { needs: 'media', gain: '2 Médias', bonus: { media: 2 } },
    // Glyphides : la ressource du symbole s'il est déchiffré (rien sinon : la défausse demande confirmation)
    // Arkhos : cartes Sécurité, une exploration mineure
    [FreeActionType.EXPLORATION_MINOR]: { needs: 'none', gain: '1 Exploration mineure', bonus: { explorationMinor: 1 } },
    ...Object.fromEntries(GLYPH_SYMBOLS.map(symbol => [`1 ${symbol}`, { needs: 'none', gain: `1 ${symbol}`, bonus: { glyph: [{ symbol, amount: 1 }] } }])),
};

/**
 * Système de gestion des cartes et des missions.
 * 
 * DISTINCTION DES MISSIONS :
 * 
 * 1. Missions Déclenchables (TRIGGERED / GAIN_ON_...):
 *    - Réagissent à des événements (actions).
 *    - Sont ajoutées à `player.permanentBuffs` lors de la mise en jeu.
 *    - Sont traitées automatiquement par les systèmes (ProbeSystem, ScanSystem, etc.) au moment de l'événement (buffs GAIN_ON_…).
 * 
 * 2. Missions Conditionnelles (CONDITIONAL / GAIN_IF_...):
 *    - Vérifient un état du jeu.
 *    - Ne sont PAS ajoutées à `player.permanentBuffs`.
 *    - Sont évaluées à la demande (UI, Clic) via `evaluateMission` et validées manuellement.
 */
export class CardSystem {
    /** Carte Exertien (pas en main) : voir core/hand.ts */
    static isExertienCard(card: Card): boolean {
        return isExertienCard(card);
    }

    /** Cartes réellement en main (hors cartes Exertiens) : voir core/hand.ts */
    static getHandCards(player: Player): Card[] {
        return handCards(player);
    }

    /** Cartes à défausser en passant : la main est ramenée à GAME_CONSTANTS.HAND_SIZE_AFTER_PASS cartes */
    static cardsToDiscardAtPass(player: Player): number {
        return Math.max(0, this.getHandCards(player).length - GAME_CONSTANTS.HAND_SIZE_AFTER_PASS);
    }

    /**
     * Pioche des cartes pour un joueur
     */
    static drawCards(game: Game, playerId: string, count: number): Game {
        const updatedGame = cloneGame(game);
        const player = requirePlayer(updatedGame, playerId);

        for (let i = 0; i < count; i++) {
            if (updatedGame.decks.cards.length > 0) {
                const card = updatedGame.decks.cards.shift();
                if (card) {
                    player.cards.push(card);
                }
            }
        }

        return updatedGame;
    }

    /**
     * Réserve une carte
     */
    static reserveCard(game: Game, playerId: string, cardId: string): Game {
        let updatedGame = cloneGame(game);
        const player = requirePlayer(updatedGame, playerId);

        const cardIndex = player.cards.findIndex(c => c.id === cardId);
        if (cardIndex === -1) return game;
        const card = player.cards[cardIndex];
        if (this.isExertienCard(card)) return game;

        // Retirer la carte
        player.cards.splice(cardIndex, 1);

        // Ajouter aux cartes réservées
        player.reservedCards.push(card);


        // Appliquer le revenu et le bonus immédiat
        if (card.revenue === RevenueType.CREDIT) {
            player.revenueCredits += 1;
            player.credits += 1;
        } else if (card.revenue === RevenueType.ENERGY) {
            player.revenueEnergy += 1;
            player.energy += 1;
        } else if (card.revenue === RevenueType.CARD) {
            player.revenueCards += 1;
            updatedGame = this.drawCards(updatedGame, playerId, 1);
        } else if (card.revenue === RevenueType.MEDIA) {
            player.revenueMedia = (player.revenueMedia || 0) + 1;
            player.mediaCoverage = Math.min(player.mediaCoverage + 1, GAME_CONSTANTS.MAX_MEDIA_COVERAGE);
        } else if (card.revenue === RevenueType.DATA) {
            player.revenueData = (player.revenueData || 0) + 1;
            player.data = Math.min(player.data + 1, GAME_CONSTANTS.MAX_DATA);
        }

        return updatedGame
    }

    /**
     * Réserve des cartes de la main (revenu + gain immédiat, pioche comprise) et décrit l'opération.
     * Les cartes sans revenu ou absentes de la main sont ignorées.
     */
    static reserveCards(game: Game, playerId: string, cardIds: string[], sequenceId?: string): { updatedGame: Game; historyEntries: HistoryEntry[]; reservedCount: number } {
        let updatedGame = game;
        const historyEntries: HistoryEntry[] = [];
        let reservedCount = 0;
        for (const cardId of cardIds) {
            const before = updatedGame.players.find(p => p.id === playerId);
            const card = before?.cards.find(c => c.id === cardId);
            if (!before || !card || !card.revenue) continue;
            const handBefore = before.cards.map(c => c.id);
            const next = this.reserveCard(updatedGame, playerId, cardId);
            if (next === updatedGame) continue;
            updatedGame = next;
            reservedCount++;

            let gain = ResourceSystem.formatResource(1, this.revenueResource(card.revenue));
            if (card.revenue === RevenueType.CARD) {
                const drawn = updatedGame.players.find(p => p.id === playerId)!.cards.find(c => !handBefore.includes(c.id));
                if (drawn) gain += ` ${privateText(playerId, `"${drawn.name}"`)}`;
            }
            historyEntries.push({ message: `réserve "${card.name}" et gagne ${gain}`, playerId, sequenceId });
        }
        return { updatedGame, historyEntries, reservedCount };
    }

    /**
     * Gain ou achat (3 Médias) d'une carte de la rangée ou de la pioche (cardId absent).
     * Avec triggerFreeAction (Subventions, carte 11), la carte est révélée et son action gratuite appliquée.
     */
    static acquireCard(game: Game, playerId: string, cardId: string | undefined, options: { isFree?: boolean; triggerFreeAction?: boolean; gainRevenueCorner?: boolean } = {}, sequenceId?: string): {
        updatedGame: Game; historyEntries: HistoryEntry[]; newPendingInteractions: InteractionState[]; error?: string;
    } {
        const handBefore = game.players.find(p => p.id === playerId)?.cards.map(c => c.id) || [];
        const bought = this.buyCard(game, playerId, cardId, !!options.isFree);
        if (bought.error) return { updatedGame: game, historyEntries: [], newPendingInteractions: [], error: bought.error };

        // Partie déjà copiée par buyCard (sans erreur) : modifiée sans nouvelle copie
        let updatedGame = bought.updatedGame;
        const player = updatedGame.players.find(p => p.id === playerId)!;
        // Carte reçue, révélée par son action gratuite (cartes figées et partagées : remplacée, pas modifiée)
        const index = player.cards.findIndex(c => !handBefore.includes(c.id));
        if (options.triggerFreeAction && index >= 0) player.cards[index] = { ...player.cards[index], isRevealed: true };
        const card = index >= 0 ? player.cards[index] : undefined;
        const cardName = card?.name || 'Inconnue';
        const newPendingInteractions: InteractionState[] = [];

        let message = options.isFree
            ? (cardId ? `choisit "${cardName}" de la rangée` : `choisit ${privateText(playerId, `"${cardName}"`, 'une carte')} de la pioche`)
            : `paye 3 médias pour acheter ${cardId ? `"${cardName}" depuis la rangée` : `${privateText(playerId, `"${cardName}"`, 'une carte')} depuis la pioche`}`;

        if (options.triggerFreeAction && card) {
            // Déplacement gratuit : perdu sans sonde (ni capsule) à déplacer, sans choix à faire
            const freeMove = () => {
                if (!ProbeSystem.hasMovablePiece(player)) return ', inutilisé (aucune sonde dans le système solaire)';
                newPendingInteractions.push({ type: 'MOVING_PROBE', count: 1, sequenceId });
                return '';
            };
            switch (card.freeAction) {
                case FreeActionType.MEDIA:
                    player.mediaCoverage = Math.min(player.mediaCoverage + 1, GAME_CONSTANTS.MAX_MEDIA_COVERAGE);
                    message += ' et gagne 1 Média';
                    break;
                case FreeActionType.DATA:
                    player.data = Math.min(player.data + 1, GAME_CONSTANTS.MAX_DATA);
                    message += ' et gagne 1 Donnée';
                    break;
                case FreeActionType.MOVEMENT:
                    message += ' et gagne 1 Déplacement' + freeMove();
                    break;
                case FreeActionType.PV_MOVEMENT:
                    player.score += 1;
                    message += ' et gagne 1 PV et 1 Déplacement' + freeMove();
                    break;
                case FreeActionType.PV_DATA:
                    player.score += 1;
                    player.data = Math.min(player.data + 1, GAME_CONSTANTS.MAX_DATA);
                    message += ' et gagne 1 PV et 1 Donnée';
                    break;
                case FreeActionType.TWO_MEDIA:
                    player.mediaCoverage = Math.min(player.mediaCoverage + 2, GAME_CONSTANTS.MAX_MEDIA_COVERAGE);
                    message += ' et gagne 2 Médias';
                    break;
            }
        }
        // Mission Relay : la ressource du coin Revenus de la carte gagnée
        const extraEntries: HistoryEntry[] = [];
        if (options.gainRevenueCorner && card) {
            const res = ResourceSystem.processBonuses(REVENUE_GAINS[card.revenue] ?? {}, updatedGame, playerId, 'agency', sequenceId ?? '');
            updatedGame = res.updatedGame;
            if (res.logs.length) message += ` et ${res.logs.join(', ')} (coin Revenus)`;
            extraEntries.push(...res.historyEntries);
            newPendingInteractions.push(...res.newPendingInteractions);
        }
        return { updatedGame, historyEntries: [{ message, playerId, sequenceId }, ...extraEntries], newPendingInteractions };
    }

    /**
     * Défausse de cartes de la main pour leurs signaux (cartes 67, 114, Observation III) :
     * une sélection de secteur par carte (la carte est défaussée lors du signal).
     */
    static discardForSignals(game: Game, playerId: string, cardIds: string[], sequenceId?: string): { historyEntries: HistoryEntry[]; newPendingInteractions: InteractionState[] } {
        const player = game.players.find(p => p.id === playerId);
        const cards = player ? this.getHandCards(player).filter(c => cardIds.includes(c.id)) : [];
        if (cards.length === 0) {
            return { historyEntries: [{ message: 'ne défausse aucune carte pour marquer des signaux', playerId, sequenceId }], newPendingInteractions: [] };
        }
        return {
            historyEntries: [],
            newPendingInteractions: cards.map(card => ({ type: 'SELECTING_SCAN_SECTOR' as const, color: card.scanSector, cardId: card.id, sequenceId })),
        };
    }

    /**
     * Gains immédiats annoncés par une carte (sans la jouer), pour avertir le joueur d'un gain perdu
     * (données au maximum, pas de sonde à lancer…) avant confirmation.
     */
    static previewImmediateBonuses(card: Card): Bonus {
        const bonus: Bonus = {};
        card.immediateEffects.forEach(effect => {
            if (effect.type === 'GAIN') {
                if (effect.target === 'PROBE') bonus.probe = (bonus.probe || 0) + effectNumber(effect);
                if (effect.target === 'DATA') bonus.data = (bonus.data || 0) + effectNumber(effect);
                if (effect.target === 'MEDIA') bonus.media = (bonus.media || 0) + effectNumber(effect);
                if (effect.target === 'RESERVATION') bonus.revenue = (bonus.revenue || 0) + effectNumber(effect);
            } else if (effect.type === 'ACTION') {
                if (effect.target === 'ORBIT') bonus.orbit = (bonus.orbit || 0) + effectNumber(effect);
                if (effect.target === 'MOVEMENT') bonus.movements = (bonus.movements || 0) + effectNumber(effect);
                if (effect.target === 'LAND') bonus.landing = (bonus.landing || 0) + effectNumber(effect);
                if (effect.target === 'TECH') {
                    if (!bonus.technologies) bonus.technologies = [];
                    bonus.technologies.push(effectAmount<TechnologyCategory>(effect));
                }
            }
        });
        const passives = card.passiveEffects;
        if (passives.some(e => e.type === 'ATMOSPHERIC_ENTRY')) bonus.atmosphericEntry = true;
        if (passives.some(e => e.type === 'SAMPLE_RETURN')) bonus.sampleReturn = true;
        if (passives.some(e => e.type === 'IGNORE_PROBE_LIMIT')) bonus.ignoreProbeLimit = true;
        return bonus;
    }

    /** Gain de l'action gratuite d'une carte défaussée (absent : carte sans action gratuite) */
    static freeActionGain(freeAction: FreeActionType): Bonus | undefined {
        return FREE_ACTION_DISCARDS[freeAction]?.bonus;
    }

    /**
     * Vérifie si un joueur peut défausser une carte
     */
    static canDiscardFreeAction(game: Game, playerId: string, freeAction: FreeActionType): RuleCheck<'canDiscard'> {
        const player = requirePlayer(game, playerId);

        if (game.players[game.currentPlayerIndex].id !== playerId) {
            return { canDiscard: false, reason: "Ce n'est pas votre tour" };
        }

        const rule = FREE_ACTION_DISCARDS[freeAction];
        if (!rule) return { canDiscard: false, reason: "Cette carte n'a pas d'action gratuite" };
        if (rule.needs === 'probe' && !ProbeSystem.hasMovablePiece(player)) {
            return { canDiscard: false, reason: "Nécessite une sonde ou une capsule dans le système solaire" };
        }
        if (rule.needs === 'data' && player.data >= GAME_CONSTANTS.MAX_DATA) {
            return { canDiscard: false, reason: "Nécessite de transférer des données" };
        }
        if (rule.needs === 'media' && player.mediaCoverage >= GAME_CONSTANTS.MAX_MEDIA_COVERAGE) {
            return { canDiscard: false, reason: "Média au maximum" };
        }
        return { canDiscard: true, reason: `Défausser pour gagner ${rule.gain}` };
    }

    /**
     * Cartes de la main que le joueur peut jouer maintenant (coût et conditions compris)
     */
    static getPlayableCardIds(game: Game, playerId: string): string[] {
        const player = requirePlayer(game, playerId);
        return this.getHandCards(player).filter(card => this.canPlayCard(game, playerId, card).canPlay).map(card => card.id);
    }

    /**
     * Vérifie si un joueur peut jouer au moins une carte de sa main
     */
    static canPlayCards(
        game: Game,
        playerId: string,
    ): { canPlay: boolean, reason: string } {
        const player = requirePlayer(game, playerId);

        const hand = this.getHandCards(player);
        if (hand.length === 0) {
            return { canPlay: false, reason: "Aucune carte en main" };
        }

        return hand.some(card => this.canPlayCard(game, playerId, card).canPlay)
            ? { canPlay: true, reason: "Au moins une carte peut être jouée" }
            : { canPlay: false, reason: "Aucune carte ne peut être jouée" };
    }

    /**
     * Vérifie si un joueur peut jouer une carte
     */
    static canPlayCard(
        game: Game,
        playerId: string,
        card: Card
    ): { canPlay: boolean, reason: string } {
        const player = requirePlayer(game, playerId);

        if (game.players[game.currentPlayerIndex].id !== playerId) {
            return { canPlay: false, reason: "Ce n'est pas votre tour" };
        }

        if (this.isExertienCard(card)) {
            return { canPlay: false, reason: "Une carte Exertien se joue uniquement en atteignant un palier Exertien" };
        }

        if (card.costType === CostType.ENERGY) {
            if (player.energy < card.cost) {
                return { canPlay: false, reason: `Nécessite ${card.cost} énergie${card.cost > 1 ? 's' : ''}` };
            }
        } else {
            if (player.credits < card.cost) {
                return { canPlay: false, reason: `Nécessite ${card.cost} crédit${card.cost > 1 ? 's' : ''}` };
            }
        }

        const costUnit = card.costType === CostType.ENERGY ? 'énergie' : 'crédit';
        return { canPlay: true, reason: `Jouer la carte (coût: ${card.cost} ${costUnit}${card.cost > 1 ? 's' : ''})` };
    }

    /**
     * Joue une carte de la main du joueur
     */
    static playCard(game: Game, playerId: string, cardId: string, free: boolean = false): { updatedGame: Game, historyEntries: HistoryEntry[], newPendingInteractions: InteractionState[] } {
        const updatedGame = cloneGame(game);
        const player = requirePlayer(updatedGame, playerId);

        const cardIndex = player.cards.findIndex(c => c.id === cardId);
        if (cardIndex === -1) return { updatedGame: game, historyEntries: [], newPendingInteractions: [] };

        const card = player.cards[cardIndex];

        // Vérification du coût (carte préparée par Futurespan : jouée gratuitement)
        if (free) {
            // rien à payer
        } else if (card.costType === CostType.ENERGY) {
            if (player.energy < card.cost) {
                return { updatedGame: game, historyEntries: [], newPendingInteractions: [] };
            }
            // Payer le coût en énergie
            player.energy -= card.cost;
        } else {
            if (player.credits < card.cost) {
                return { updatedGame: game, historyEntries: [], newPendingInteractions: [] };
            }
            // Payer le coût en crédits
            player.credits -= card.cost;
        }

        // Missions « jouer une carte de 1, 2 ou 3 crédits »
        const hasFulfillable = CardSystem.processMissionBuffs(player, buff => buff.type === PLAY_COST_TRIGGERS[card.cost]);

        // Retirer la carte de la main
        player.cards.splice(cardIndex, 1);

        // Initialiser les bonus
        const bonuses: Bonus = {};
        // Mission conditionnelle dont la condition est déjà remplie : le joueur la réclame quand il le décide
        let conditionMet = false;

        // Ajouter la carte jouée à la pile de défausse ou aux cartes jouées (Missions Fin de partie)
        if (card.type === CardType.END_GAME || card.type === CardType.CENTAURIEN) {
            player.playedCards.push(card);

            if (card.type === CardType.CENTAURIEN) {
                // Réception différée : palier de message à +15 PV
                SpeciesSystem.addCentaurienMarker(player, card);
            }
        } else if (card.type === CardType.CONDITIONAL_MISSION || card.type === CardType.TRIGGERED_MISSION) {
            const newMission: Mission = {
                id: `mission-${card.id}-${uniqueId()}`,
                cardId: card.id,
                name: card.name,
                description: card.description,
                ownerId: player.id,
                requirements: card.permanentEffects.map((effect, idx) => ({
                    id: `mission-${card.id}-req-${idx}`,
                    ...effect
                })),
                completedRequirementIds: [],
                fulfillableRequirementIds: [],
                completed: false,
                originalCard: card
            };
            player.missions.push(newMission);

            // Mission conditionnelle : jamais accomplie d'office, même si sa condition est déjà remplie ; le joueur clique
            // sur son carré quand il le décide (action gratuite, CLAIM_MISSION), tant que la condition reste remplie
            if (card.type === CardType.CONDITIONAL_MISSION) {
                conditionMet = newMission.requirements.some(req => req.type.startsWith('GAIN_IF_') && req.type !== 'GAIN_IF_SPECIMEN'
                    && !!CardSystem.evaluateMission(updatedGame, player.id, effectString(req)));
            }
        } else {
            updatedGame.decks.discardPile.push(card);
        }

        // Interactions créées directement par un effet (ex: trace de vie limitée à certains plateaux)
        const extraInteractions: InteractionState[] = [];
        const takenRowCards: string[] = [];

        // Effets immédiats (gains) et passifs (buffs, gains conditionnels) : systems/PlayCardEffects
        addImmediateEffects(card.immediateEffects, bonuses);
        const sequenceId = `seq-${uniqueId()}`;
        const effectContext: PlayCardContext = { game: updatedGame, player, card, bonuses, extraInteractions, takenRowCards, sequenceId, notes: [] };
        card.passiveEffects.forEach(effect => applyPassiveEffect(effectContext, effect));
        // Jeton Signal gagné avec un scan (EXT.13 : « Puis gagnez 1 Jeton Signal ») : reçu après le scan, qui ne peut pas s'en servir
        if (bonuses.scan && bonuses.signalToken) {
            extraInteractions.push({ type: 'TRIGGER_CARD_EFFECT', effectType: 'SIGNAL_TOKEN_AFTER_SCAN', value: bonuses.signalToken, cardId: card.id, afterGains: true });
            delete bonuses.signalToken;
        }

        // Traitement des effets permanents (Missions déclenchables)
        card.permanentEffects.forEach((effect, idx) => {
            if (effect.type.startsWith('GAIN_ON_')) {
                const buffId = `mission-${card.id}-req-${idx}`;
                player.permanentBuffs.push({ ...effect, id: buffId, source: card.name });
            }
        });

        const processed = ResourceSystem.processBonuses(bonuses || {}, updatedGame, player.id, cardId, sequenceId);
        const { newPendingInteractions, passiveGains, logs, historyEntries } = processed;
        let gameAfterBonuses = processed.updatedGame;

        // Construction du message d'historique unifié
        let message = `paye ${card.cost} ${card.costType}${card.cost > 1 ? 's' : ''} pour jouer "${card.name}"`;

        // Filtrer les logs pour séparer ce qu'on fusionne de ce qu'on garde séparé
        const isPassiveLog = (log: string) => log.startsWith('gagne ') || log.startsWith('pioche ');
        const isMovementLog = (log: string) => log.includes('déplacement') && log.includes('gratuit');

        const movementLogs = logs.filter(isMovementLog);
        const otherLogs = logs.filter(log => !isPassiveLog(log) && !isMovementLog(log));

        const extras = [];
        if (passiveGains.length > 0) {
            extras.push(`gagne ${passiveGains.join(', ')}`);
        }
        if (movementLogs.length > 0) {
            extras.push(movementLogs.join(', '));
        }
        // Carte Centaurien : son palier de message est posé sur la piste de score (réception à +15 PV)
        if (card.type === CardType.CENTAURIEN) {
            extras.push('émet un message');
        }
        if (extras.length > 0) {
            message += ` et ${extras.join(' et ')}`;
        }

        historyEntries.unshift({ message, playerId, sequenceId });
        if (otherLogs.length > 0) {
            otherLogs.forEach(log => historyEntries.push({ message: log, playerId, sequenceId }));
        }
        // Cartes 91 à 93 : la carte se réserve elle-même, sous-action à part avec son gain (carte piochée : nom privé)
        if (effectContext.reservation) {
            const handBefore = new Set(gameAfterBonuses.players.find(p => p.id === playerId)!.cards.map(c => c.id));
            gameAfterBonuses = ResourceSystem.processBonuses(effectContext.reservation, gameAfterBonuses, playerId, cardId, sequenceId).updatedGame;
            const { reservation } = effectContext;
            let gain = [...ResourceSystem.formatPassiveGains(reservation), ...(reservation.card ? [ResourceSystem.formatResource(reservation.card, 'DRAW')] : [])].join(', ');
            const drawn = gameAfterBonuses.players.find(p => p.id === playerId)!.cards.find(c => !handBefore.has(c.id));
            if (drawn) gain += ` ${privateText(playerId, `"${drawn.name}"`)}`;
            historyEntries.push({ message: `réserve "${card.name}" et gagne ${gain}`, playerId, sequenceId });
        }
        effectContext.notes.forEach(note => historyEntries.push({ message: note, playerId, sequenceId }));
        if (takenRowCards.length > 0) {
            historyEntries.push({ message: `prend en main les cartes de la rangée : ${takenRowCards.map(n => `"${n}"`).join(', ')}`, playerId, sequenceId });
        }
        if (hasFulfillable || conditionMet) {
            historyEntries.push({ message: 'déclenche une mission à recouvrir', playerId, sequenceId});
        }
        if (extraInteractions.length === 0 && card.passiveEffects?.some(e => e.type === 'GAIN_LIFETRACE_IF_ALREADY')) {
            historyEntries.push({ message: "n'a encore marqué aucune trace de cette couleur : pas de trace de vie", playerId, sequenceId });
        }

        // ET.15 : les cartes que la carte vient de faire piocher sont à défausser (action gratuite, puis revenu)
        if (card.passiveEffects?.some(e => e.type === 'DISCARD_DRAWN_FOR_ACTION_AND_REVENUE')) {
            const handBefore = new Set(game.players.find(p => p.id === playerId)!.cards.map(c => c.id));
            const drawn = gameAfterBonuses.players.find(p => p.id === playerId)!.cards.filter(c => !handBefore.has(c.id)).map(c => c.id);
            if (drawn.length > 0) extraInteractions.push({ type: 'DISCARDING_DRAWN_CARD', cardIds: drawn, step: 'FREE_ACTION' });
        }

        return { updatedGame: gameAfterBonuses, historyEntries, newPendingInteractions: [...newPendingInteractions, ...extraInteractions.map(i => ({ ...i, sequenceId }))] };
    }

    /** Ressource gagnée par un revenu (pour formatResource) */
    static revenueResource(revenue: RevenueType): string {
        switch (revenue) {
            case RevenueType.CREDIT: return 'CREDIT';
            case RevenueType.ENERGY: return 'ENERGY';
            case RevenueType.MEDIA: return 'MEDIA';
            case RevenueType.DATA: return 'DATA';
            default: return 'CARD';
        }
    }

    /** Plateaux Alien où le joueur a marqué une trace de chaque couleur */
    static boardsWithAllTraceColors(game: Game, playerId: string): number[] {
        return game.board.alienBoards
            .map((board, index) => {
                const colors = new Set(board.lifeTraces.filter(t => t.playerId === playerId).map(t => t.type));
                return [LifeTraceType.RED, LifeTraceType.YELLOW, LifeTraceType.BLUE].every(c => colors.has(c)) ? index : -1;
            })
            .filter(index => index !== -1);
    }

    /**
     * Récompenses d'une mission qui ne sont pas des ressources (interactions à résoudre) :
     * « specimen:n » (ET.8 à ET.10 : récompense d'un jeton Mascamite de Jupiter ou Saturne) et trace de vie limitée à
     * l'espèce qui remplit la condition (carte 102). Les traces de vie de la récompense sont ajustées dans `interactions`.
     */
    static missionRewardInteractions(game: Game, playerId: string, requirementValue: string, interactions: InteractionState[], sequenceId?: string): InteractionState[] {
        const parts = requirementValue.split(':');
        const result = [...interactions];
        const specimenIndex = parts.indexOf('specimen');
        if (parts[0] !== 'GAIN_IF_SPECIMEN' && specimenIndex > 0) {
            const times = parseInt(parts[specimenIndex + 1], 10) || 1;
            for (let i = 0; i < times; i++) result.push({ type: 'CONSULTING_SPECIMEN', anyPlanet: true, sequenceId });
        }
        if (parts[0] === 'GAIN_IF_3_LIFETRACES' && parts[1] === 'different') {
            const boardIndices = this.boardsWithAllTraceColors(game, playerId);
            return result.map(i => i.type === 'PLACING_LIFE_TRACE' ? { ...i, boardIndices } : i);
        }
        return result;
    }

    static discardToHandSize(game: Game, playerId: string, cardIdsToKeep: string[]): Game {
        const updatedGame = cloneGame(game);
        const player = requirePlayer(updatedGame, playerId);

        // Les cartes Exertiens ne sont pas en main : elles sont toujours conservées
        const keep = (c: Card) => this.isExertienCard(c) || cardIdsToKeep.includes(c.id);
        const cardsToDiscard = player.cards.filter(c => !keep(c));
        player.cards = player.cards.filter(keep);

        if (cardsToDiscard.length > 0) {
            updatedGame.decks.discardPile.push(...cardsToDiscard);
        }

        return updatedGame;
    }

    static discardCard(game: Game, playerId: string, cardId: string): Game {
        const updatedGame = cloneGame(game);
        const player = requirePlayer(updatedGame, playerId);

        const cardIndex = player.cards.findIndex(c => c.id === cardId);
        // Une carte Exertien ne peut être défaussée par aucun moyen (FAQ Q40)
        if (cardIndex !== -1 && !this.isExertienCard(player.cards[cardIndex])) {
            const [card] = player.cards.splice(cardIndex, 1);
            updatedGame.decks.discardPile.push(card);
        }

        return updatedGame;
    }

    /**
     * Action gratuite « défausser une carte de la main » (joueur humain et robots) : la carte doit être dans la main
     * et son action gratuite utilisable (canDiscardFreeAction) ; sinon la partie reçue est renvoyée avec la raison.
     */
    static discardFromHandForFreeAction(game: Game, playerId: string, cardId: string): { updatedGame: Game, historyEntries: HistoryEntry[], newPendingInteractions: InteractionState[], error?: string } {
        const card = this.getHandCards(requirePlayer(game, playerId)).find(c => c.id === cardId);
        if (!card) return { updatedGame: game, historyEntries: [], newPendingInteractions: [], error: 'Carte absente de votre main' };
        const check = this.canDiscardFreeAction(game, playerId, card.freeAction);
        if (!check.canDiscard) return { updatedGame: game, historyEntries: [], newPendingInteractions: [], error: check.reason };
        return this.discardCardForFreeAction(game, playerId, cardId);
    }

    static discardCardForFreeAction(game: Game, playerId: string, cardId: string): { updatedGame: Game, historyEntries: HistoryEntry[], newPendingInteractions: InteractionState[] } {
        let updatedGame = cloneGame(game);
        const player = requirePlayer(updatedGame, playerId);

        const card = player.cards.find(c => c.id === cardId);
        if (!card || !FREE_ACTION_DISCARDS[card.freeAction] || this.isExertienCard(card)) return { updatedGame: game, historyEntries: [], newPendingInteractions: [] };

        const sequenceId = `free-action-discard-${uniqueId()}`;
        // 1. Gain de l'action gratuite de la carte
        const bonuses: Bonus = { ...this.freeActionGain(card.freeAction) };

        // 2. Missions « après avoir défaussé une carte pour gagner 1 Média / Donnée / Déplacement » (138) : déclenchées
        // par toute action gratuite qui donne cette ressource, cartes Alien comprises (2 Médias, 1 PV + 1 Donnée…)
        const hasFulfillable = CardSystem.processMissionBuffs(player, buff => {
            if (bonuses.media && buff.type === 'GAIN_ON_DISCARD_MEDIA') return true;
            if (bonuses.data && buff.type === 'GAIN_ON_DISCARD_DATA') return true;
            if (bonuses.movements && buff.type === 'GAIN_ON_DISCARD_MOVE') return true;
            return false;
        });
    
        // 3. Discard the card
        updatedGame = this.discardCard(updatedGame, playerId, cardId);

        // 4. Process bonuses
        const { updatedGame: gameAfterBonuses, newPendingInteractions, logs, historyEntries } = ResourceSystem.processBonuses(bonuses, updatedGame, playerId, cardId, sequenceId);

        // 5. Create history entry
        let message = `défausse "${card.name}"`;
        if (logs.length > 0) {
            message += ` et ${logs.join(', ')}`;
        }
        historyEntries.unshift({ message, playerId, sequenceId });
        if (hasFulfillable) {
            historyEntries.push({ message: 'déclenche une mission à recouvrir', playerId, sequenceId});
        }

        return { updatedGame: gameAfterBonuses, historyEntries, newPendingInteractions };
    }

    /** ET.15 : défausse une carte de la main et gagne 1 ressource de son revenu (crédit, énergie, Média, donnée ou carte) */
    static discardCardForRevenue(game: Game, playerId: string, cardId: string, sequenceId: string): { updatedGame: Game, historyEntries: HistoryEntry[], newPendingInteractions: InteractionState[] } {
        const card = game.players.find(p => p.id === playerId)?.cards.find(c => c.id === cardId);
        if (!card || this.isExertienCard(card)) return { updatedGame: game, historyEntries: [], newPendingInteractions: [] };
        const bonus: Bonus = {};
        switch (card.revenue) {
            case RevenueType.CREDIT: bonus.credits = 1; break;
            case RevenueType.ENERGY: bonus.energy = 1; break;
            case RevenueType.MEDIA: bonus.media = 1; break;
            case RevenueType.DATA: bonus.data = 1; break;
            default: bonus.card = 1;
        }
        const discarded = this.discardCard(game, playerId, cardId);
        const res = ResourceSystem.processBonuses(bonus, discarded, playerId, cardId, sequenceId);
        res.historyEntries.unshift({ message: `défausse "${card.name}"${res.logs.length > 0 ? ` et ${res.logs.join(', ')}` : ''} (revenu)`, playerId, sequenceId });
        return { updatedGame: res.updatedGame, historyEntries: res.historyEntries, newPendingInteractions: res.newPendingInteractions };
    }

    static discardFromRow(game: Game, cardId: string): { updatedGame: Game, discardedCard: Card | null } {
        const updatedGame = cloneGame(game);
        const row = updatedGame.decks.cardRow;
        const index = row.findIndex(c => c.id === cardId);

        if (index !== -1) {
            const [card] = row.splice(index, 1);
            updatedGame.decks.discardPile.push(card);
            return { updatedGame, discardedCard: card };
        }

        return { updatedGame, discardedCard: null };
    }

    static refillCardRow(game: Game): Game {
        const updatedGame = { ...game };

        // Copie profonde des decks
        updatedGame.decks = {
            ...updatedGame.decks,
            cards: [...updatedGame.decks.cards],
            cardRow: [...updatedGame.decks.cardRow]
        };

        // Remplir jusqu'à 3 cartes
        while (updatedGame.decks.cardRow.length < 3 && updatedGame.decks.cards.length > 0) {
            const newCard = updatedGame.decks.cards.shift();
            if (newCard) {
                updatedGame.decks.cardRow.push(newCard);
            }
        }
        return updatedGame;
    }

    /** Le joueur a-t-il assez de Médias pour acheter une carte (action gratuite) ? */
    static canBuyCard(player: Player): RuleCheck<'canBuy'> {
        return player.mediaCoverage >= GAME_CONSTANTS.BUY_CARD_COST_MEDIA ? { canBuy: true } : { canBuy: false, reason: 'Couverture médiatique insuffisante' };
    }

    /** Les gains de cette carte se résolvent dans l'ordre de son texte (« puis »), sans menu pour choisir l'ordre */
    static gainsInCardOrder(cardId: string): boolean {
        return CARDS_WITH_ORDERED_GAINS.includes(cardId);
    }

    /**
     * Achète une carte (depuis la rangée ou la pioche)
     */
    static buyCard(game: Game, playerId: string, cardIdFromRow?: string, isFree: boolean = false): { updatedGame: Game, error?: string } {
        let updatedGame = cloneGame(game);
        const player = requirePlayer(updatedGame, playerId);

        if (!isFree) {
            const check = this.canBuyCard(player);
            if (!check.canBuy) return { updatedGame: game, error: check.reason };
            player.mediaCoverage -= GAME_CONSTANTS.BUY_CARD_COST_MEDIA;
        }

        if (cardIdFromRow) {
            const cardIndex = updatedGame.decks.cardRow.findIndex(c => c.id === cardIdFromRow);
            if (cardIndex !== -1) {
                const [card] = updatedGame.decks.cardRow.splice(cardIndex, 1);
                player.cards.push(card);
                updatedGame = this.refillCardRow(updatedGame);
            } else {
                return { updatedGame: game, error: "Carte non trouvée dans la rangée" };
            }
        } else {
            if (updatedGame.decks.cards.length === 0) return { updatedGame: game, error: "La pioche est vide" };
            updatedGame = this.drawCards(updatedGame, playerId, 1);
        }

        return { updatedGame };
    }

    /**
     * Traite les buffs de mission permanents d'un joueur.
     * Si la condition `shouldTrigger` est remplie, marque le prérequis comme réalisable.
     */
    static processMissionBuffs(
        player: Player,
        shouldTrigger: (buff: CardEffect) => boolean
    ): boolean {
        let atLeastOneFulfillable = false;
        // Règles et FAQ (Q28) : un même déclencheur ne recouvre qu'un cercle, au choix du joueur et dans l'ordre de son
        // choix. Les cercles qu'il peut recouvrir sont tous proposés (107 : 2 Médias ou 4 PV ; ET.29 : donnée, Média ou
        // 3 PV), un seul par récompense identique sur une carte (129 : 3 fois 1 donnée) ; en recouvrir un vide les autres
        // cercles du même déclencheur (InteractionResolver.claimMissionRequirement), donc il faut un déclenchement par cercle.
        // Chaque appel est un déclencheur : recouvrir un de ses cercles n'efface pas ceux d'un autre déclencheur
        const triggerId = uniqueId();
        const offered = new Set<string>();
        player.permanentBuffs.forEach(buff => {
            if (!shouldTrigger(buff) || !buff.id || !buff.source) return;
            const mission = player.missions.find(m => m.name === buff.source);
            if (!mission || mission.completedRequirementIds.includes(buff.id)) return;
            // Cercle déjà proposé par un autre déclencheur : le suivant de même récompense reste disponible pour celui-ci
            if (mission.fulfillableRequirementIds.includes(buff.id)) return;
            const sameReward = `${buff.source}|${JSON.stringify(buff.value)}`;
            if (offered.has(sameReward)) return;
            offered.add(sameReward);
            mission.fulfillableRequirementIds.push(buff.id);
            mission.fulfillableTriggers = { ...mission.fulfillableTriggers, [buff.id]: triggerId };
            atLeastOneFulfillable = true;
        });
        return atLeastOneFulfillable;
    }

    /**
     * Cercle de mission que le joueur peut recouvrir maintenant : pas encore recouvert, et déclenché (mission
     * déclenchable, `fulfillableRequirementIds`) ou condition remplie (mission conditionnelle `GAIN_IF_…`)
     */
    static isRequirementClaimable(game: Game, playerId: string, mission: Mission, requirementId: string): boolean {
        if (mission.completedRequirementIds.includes(requirementId)) return false;
        if (mission.fulfillableRequirementIds.includes(requirementId)) return true;
        const requirement = mission.requirements.find(r => r.id === requirementId);
        return !!requirement && requirement.type.startsWith('GAIN_IF_') && !!this.evaluateMission(game, playerId, effectString(requirement));
    }

    /** Cercles de mission que le joueur peut recouvrir maintenant (voir isRequirementClaimable) */
    static claimableRequirements(game: Game, playerId: string): { missionId: string; requirementId: string }[] {
        return requirePlayer(game, playerId).missions.flatMap(mission => mission.requirements
            .filter(r => r.id && this.isRequirementClaimable(game, playerId, mission, r.id))
            .map(r => ({ missionId: mission.id, requirementId: r.id! })));
    }

    /**
     * Avertissement avant de finir son tour ou de passer : des cercles de mission pourraient être recouverts maintenant,
     * et le joueur l'a peut-être oublié. Null s'il n'y en a pas.
     */
    static unclaimedMissionWarning(game: Game, playerId: string, ending: 'END_TURN' | 'PASS'): string | null {
        const claimable = this.claimableRequirements(game, playerId);
        // Missions de l'agence (extension) : un emplacement Récompense déclenché compte comme un cercle de mission
        const agencySlots = AgencySystem.claimableSlots(game, playerId);
        const agencyTriggers = new Set(agencySlots.map(slot => requirePlayer(game, playerId).agency!.triggeredSlots!.find(t => t.key === slot.key)!.trigger)).size;
        const count = claimable.length + agencyTriggers;
        if (count === 0) return null;
        const player = requirePlayer(game, playerId);
        const names = [...new Set([
            ...claimable.map(c => player.missions.find(m => m.id === c.missionId)!.name),
            ...(agencyTriggers > 0 ? [AgencySystem.agencyOf(game, player)!.name] : []),
        ])];
        const what = count > 1 ? `${count} objectifs de mission peuvent être validés` : 'Un objectif de mission peut être validé';
        return `${what} (${names.map(n => `"${n}"`).join(', ')}) : cliquez sur le cercle qui clignote pour en recevoir la récompense. ${ending === 'PASS' ? 'Passer' : 'Terminer le tour'} sans le faire ?`;
    }

    /**
     * Récompense d'un objectif de mission (cercle à recouvrir), sans vérifier sa condition : pour avertir le joueur
     * avant de le valider si une partie serait perdue (données au maximum…). Undefined pour un objectif inconnu.
     */
    static missionRequirementBonus(game: Game, playerId: string, missionId: string, requirementId: string): Bonus | undefined {
        const requirement = requirePlayer(game, playerId).missions.find(m => m.id === missionId)?.requirements.find(r => r.id === requirementId);
        if (!requirement) return undefined;
        return this.evaluateMission(game, playerId, effectString(requirement), true) ?? undefined;
    }

    /**
     * Évalue une condition de mission déclenchable et retourne le bonus si la condition est remplie
     * Format attendu: CONDITION:TARGET:BONUS1:VALUE1:BONUS2:VALUE2...
     */
    static evaluateMission(
        game: Game,
        playerId: string,
        missionString: string,
        skipConditionCheck: boolean = false
    ): Bonus | null {
        const mission = this.parseMission(missionString);
        if (!mission) return null;
        return this.checkMissionCondition(game, playerId, mission.conditionType, mission.target, mission.rewards, mission.parts, skipConditionCheck);
    }

    /**
     * Lecture d'une mission (sans la partie) : condition, cible éventuelle et récompense.
     * Format : CONDITION[:CIBLE]:RESSOURCE1:VALEUR1:RESSOURCE2:VALEUR2…
     */
    static parseMission(missionString: string): { conditionType: string; target?: string; rewards: Bonus; parts: string[] } | null {
        if (!missionString) return null;

        const parts = missionString.split(':').map(p => p.trim());
        if (parts.length < 2) return null;

        const conditionType = parts[0];

        // Liste des conditions qui attendent un paramètre cible (target) en 2ème position
        const conditionsWithTarget = [
            'GAIN_IF_ORBITER_OR_LANDER',
            'GAIN_IF_COVERED',
            'GAIN_IF_LIFETRACE_BOTH_SPECIES',
            'GAIN_IF_3_LIFETRACES',
            'GAIN_IF_2_LIFETRACES',
            'GAIN_IF_SPECIMEN',
            'GAIN_IF_LANDER',
            'GAIN_IF_SIGNAL',
            'GAIN_IF_LIFETRACES_ALL_COLORS',
            'GAIN_ON_VISIT',
            'GAIN_ON_TECH',
            'GAIN_ON_SIGNAL',
            'GAIN_ON_LIFETRACE',
            'GAIN_ON_SPECIES_LIFETRACE',
            'GAIN_ON_DISCARD',
            'GAIN_ON_PLAY',
            // Extension : nombre de planètes, ressources à zéro, données au total
            'GAIN_IF_PROBES_ON_PLANETS',
            'GAIN_IF_ZERO',
            'GAIN_IF_DATA_TOTAL'
        ];

        let target: string | undefined;
        let bonusStartIndex = 1;

        // GAIN_ON_… à 4 éléments : <condition>:<cible>:<ressource>:<valeur> (ex: GAIN_ON_LAND:oumuamua:pv:3)
        if (conditionsWithTarget.includes(conditionType) || (conditionType.startsWith('GAIN_ON_') && parts.length === 4)) {
            target = parts[1];
            bonusStartIndex = 2;
        }

        return { conditionType, target, rewards: this.parseRewards(parts.slice(bonusStartIndex)), parts };
    }

    /** Récompenses écrites en paires <ressource>:<valeur> (ex: pv:3:data:1, redlifetrace:1) */
    static parseRewards(parts: string[]): Bonus {
        const rewards: Bonus = {};
        for (let i = 0; i < parts.length; i += 2) {
            if (i + 1 < parts.length) {
                const bonusType = parts[i];
                const bonusValue = parseInt(parts[i + 1], 10);

                if (!isNaN(bonusValue)) {
                    if (bonusType === 'pv') rewards.pv = (rewards.pv || 0) + bonusValue;
                    else if (bonusType === 'media') rewards.media = (rewards.media || 0) + bonusValue;
                    else if (bonusType === 'credit' || bonusType === 'credits') rewards.credits = (rewards.credits || 0) + bonusValue;
                    else if (bonusType === 'energy') rewards.energy = (rewards.energy || 0) + bonusValue;
                    else if (bonusType === 'data') rewards.data = (rewards.data || 0) + bonusValue;
                    else if (bonusType === 'card') rewards.card = (rewards.card || 0) + bonusValue;
                    else if (bonusType === 'anycard') rewards.anycard = (rewards.anycard || 0) + bonusValue;
                    else if (bonusType === 'probe') rewards.probe = (rewards.probe || 0) + bonusValue;
                    else if (bonusType === 'move' || bonusType === 'moves' || bonusType === 'movements') rewards.movements = (rewards.movements || 0) + bonusValue;
                    else if (bonusType === 'reservation') rewards.revenue = (rewards.revenue || 0) + bonusValue;
                    else if (bonusType === 'token' || bonusType === 'tokens') rewards.token = (rewards.token || 0) + bonusValue;
                    else if (bonusType === 'signaltoken') rewards.signalToken = (rewards.signalToken || 0) + bonusValue;
                    else if (parseGlyphSymbol(bonusType)) (rewards.glyph ??= []).push({ symbol: parseGlyphSymbol(bonusType)!, amount: bonusValue });
                    else if (parseAmoebaColor(bonusType)) (rewards.amoeba ??= []).push({ color: parseAmoebaColor(bonusType)!, amount: bonusValue });
                    else if (bonusType === 'exploration_mineure') rewards.explorationMinor = (rewards.explorationMinor || 0) + bonusValue;
                    else if (bonusType === 'exploration_majeure') rewards.explorationMajor = (rewards.explorationMajor || 0) + bonusValue;
                    else if (bonusType === 'pv_par_case_vide') rewards.emptySlotPv = (rewards.emptySlotPv || 0) + bonusValue;
                    else if (bonusType === 'yellowlifetrace') {
                        if (!rewards.lifetraces) rewards.lifetraces = [];
                        rewards.lifetraces.push({ amount: bonusValue, scope: LifeTraceType.YELLOW });
                    }
                    else if (bonusType === 'redlifetrace') {
                        if (!rewards.lifetraces) rewards.lifetraces = [];
                        rewards.lifetraces.push({ amount: bonusValue, scope: LifeTraceType.RED });
                    }
                    else if (bonusType === 'bluelifetrace') {
                        if (!rewards.lifetraces) rewards.lifetraces = [];
                        rewards.lifetraces.push({ amount: bonusValue, scope: LifeTraceType.BLUE });
                    }
                    else if (bonusType === 'lifetrace') {
                        if (!rewards.lifetraces) rewards.lifetraces = [];
                        rewards.lifetraces.push({ amount: bonusValue, scope: LifeTraceType.ANY });
                    }
                    else if (bonusType === 'yellowsignal') {
                        (rewards.signals ??= []).push({ amount: bonusValue, scope: SectorType.YELLOW });
                    }
                    else if (bonusType === 'redsignal') {
                        (rewards.signals ??= []).push({ amount: bonusValue, scope: SectorType.RED });
                    }
                    else if (bonusType === 'bluesignal') {
                        (rewards.signals ??= []).push({ amount: bonusValue, scope: SectorType.BLUE });
                    }
                }
            }
        }
        return rewards;
    }

    /** Cases du système solaire où sont les sondes du joueur (dans l'espace, pas en orbite ni posées) */
    static probeCells(game: Game, player: Player): { disk: string; sector: number; planetId?: string; hasAsteroid?: boolean; hasComet?: boolean }[] {
        const solar = game.board.solarSystem;
        const rotationState = createRotationState(solar.rotationAngleLevel1, solar.rotationAngleLevel2, solar.rotationAngleLevel3);
        return player.probes.flatMap(p => {
            if (p.state !== ProbeState.IN_SOLAR_SYSTEM || !p.solarPosition) return [];
            const absSector = getAbsoluteSectorForProbe(p.solarPosition, rotationState);
            const cell = getCell(p.solarPosition.disk, absSector, rotationState, solar.extraCelestialObjects);
            return [{ disk: p.solarPosition.disk, sector: absSector, planetId: cell?.planetId, hasAsteroid: cell?.hasAsteroid, hasComet: cell?.hasComet }];
        });
    }

    /** Données posées dans l'ordinateur du joueur */
    static computerData(player: Player): number {
        return Object.values(player.dataComputer.slots).filter(slot => slot.filled).length;
    }

    private static checkMissionCondition(game: Game, playerId: string, conditionType: string, target: string | undefined, rewards: Bonus, parts: string[], skipConditionCheck: boolean): Bonus | null {

        // Vérification des conditions
        if (conditionType === 'GAIN_IF_ORBITER_OR_LANDER') {
            const targets = (target || '').split('&');

            // Si on saute la vérification (car l'événement a déjà été validé par le système)
            if (skipConditionCheck) return rewards;

            // « total » (carte 132) : 5 orbiteurs ou atterrisseurs en tout, lunes comprises
            if (target === 'total') {
                const placed = requirePlayer(game, playerId).probes.filter(p => p.state === ProbeState.IN_ORBIT || p.state === ProbeState.LANDED).length;
                return placed >= ORBITERS_OR_LANDERS_TOTAL ? rewards : null;
            }

            const hasPresence = targets.every(t => ProbeSystem.hasPresenceOnPlanet(game, playerId, t));
            if (hasPresence) return rewards;
        }

        const player = requirePlayer(game, playerId);

        // Si on saute la vérification, on retourne les récompenses directement
        // Cela s'applique aux missions GAIN_ON_... qui ont été marquées comme fulfillable
        if (skipConditionCheck) return rewards;

        if (conditionType === 'GAIN_IF_3_LANDERS') {
            const mainPlanets = ['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'];
            const landerCount = player.probes.filter(p => p.state === ProbeState.LANDED && p.planetId && mainPlanets.includes(p.planetId)).length;
            if (landerCount >= 3) return rewards;
        }

        if (conditionType === 'GAIN_IF_2_ORBITERS') {
            const orbiterCount = player.probes.filter(p => p.state === ProbeState.IN_ORBIT).length;
            if (orbiterCount >= 2) return rewards;
        }

        if (conditionType === 'GAIN_IF_COVERED') {
            if (target === 'same') {
                const doubleCovered = game.board.sectors.some(s => s.coveredBy.filter(id => id === playerId).length >= 2);
                if (doubleCovered) return rewards;
            } else {
                let required = 1;
                let color: SectorType | undefined;
                if (target === 'red') { color = SectorType.RED; required = 2; }
                else if (target === 'blue') { color = SectorType.BLUE; required = 2; }
                else if (target === 'yellow') { color = SectorType.YELLOW; required = 2; }
                else if (target === 'black') { color = SectorType.BLACK; required = 1; }
                else if (target === 'any3') {
                    // EXT.9 : 3 couvertures du joueur, tous secteurs confondus
                    const covers = game.board.sectors.reduce((n, s) => n + s.coveredBy.filter(id => id === playerId).length, 0);
                    if (covers >= 3) return rewards;
                }

                if (color) {
                    let count = 0;
                    game.board.sectors.forEach(s => {
                        if (s.color === color) {
                            count += s.coveredBy.filter(id => id === playerId).length;
                        }
                    });
                    if (count >= required) return rewards;
                }
            }
        }

        if (conditionType === 'GAIN_IF_4_SIGNALS') {
            const sectorsWithSignal = game.board.sectors.filter(s => s.signals.some(sig => sig.markedBy === playerId)).length;
            if (sectorsWithSignal >= 4) return rewards;
        }

        if (conditionType === 'GAIN_IF_8_MEDIA') {
            if (player.mediaCoverage >= 8) return rewards;
        }

        if (conditionType === 'GAIN_IF_50_PV') {
            if (player.score >= 50) return rewards;
        }

        if (conditionType === 'GAIN_IF_LIFETRACE_BOTH_SPECIES') {
            let type: LifeTraceType | undefined;
            if (target === 'red') type = LifeTraceType.RED;
            else if (target === 'blue') type = LifeTraceType.BLUE;
            else if (target === 'yellow') type = LifeTraceType.YELLOW;

            if (type) {
                const hasOnBoard0 = game.board.alienBoards[0].lifeTraces.some(t => t.type === type && t.playerId === playerId);
                const hasOnBoard1 = game.board.alienBoards[1].lifeTraces.some(t => t.type === type && t.playerId === playerId);
                if (hasOnBoard0 && hasOnBoard1) return rewards;
            }
        }

        if (conditionType === 'GAIN_IF_3_LIFETRACES') {
            if (target === 'different') {
                // Carte 102 : 3 traces de couleurs différentes pour une même espèce
                if (this.boardsWithAllTraceColors(game, playerId).length > 0) return rewards;
            } else {
                let type: LifeTraceType | undefined;
                if (target === 'red') type = LifeTraceType.RED;
                else if (target === 'blue') type = LifeTraceType.BLUE;
                else if (target === 'yellow') type = LifeTraceType.YELLOW;

                if (type) {
                    const count = player.lifeTraces.filter(t => t.type === type).length;
                    if (count >= 3) return rewards;
                }
            }
        }

        if (conditionType === 'GAIN_IF_2_LIFETRACES') {
            // ET.8 à ET.10 (cartes Mascamites) : 2 traces de la couleur « pour cette espèce »
            const type = lifeTraceColor(target);
            const count = SpeciesSystem.playerTracesForSpecies(game, playerId, AlienBoardType.MASCAMITES).filter(t => t.type === type).length;
            if (count >= 2) return rewards;
        }

        if (conditionType === 'GAIN_IF_PROBE_IN_DEEP_SPACE') {
            const rotationState = createRotationState(
                game.board.solarSystem.rotationAngleLevel1,
                game.board.solarSystem.rotationAngleLevel2,
                game.board.solarSystem.rotationAngleLevel3
            );
            const earthPos = getObjectPosition('earth', rotationState.level1Angle, rotationState.level2Angle, rotationState.level3Angle, game.board.solarSystem.extraCelestialObjects);
            if (earthPos) {
                const reachable = calculateReachableCells(earthPos.disk, earthPos.absoluteSector, 100, rotationState, true);
                const hasDeepProbe = player.probes.some(p => {
                    if (p.state !== ProbeState.IN_SOLAR_SYSTEM || !p.solarPosition) return false;
                    const absSector = getAbsoluteSectorForProbe(p.solarPosition, rotationState);
                    const key = `${p.solarPosition.disk}${absSector}`;
                    const dist = reachable.get(key)?.movements;
                    return dist !== undefined && dist >= 5;
                });
                if (hasDeepProbe) return rewards;
            }
        }

        if (conditionType === 'GAIN_IF_PROBE_ON_COMET') {
            const rotationState = createRotationState(
                game.board.solarSystem.rotationAngleLevel1,
                game.board.solarSystem.rotationAngleLevel2,
                game.board.solarSystem.rotationAngleLevel3
            );
            const hasProbeOnComet = player.probes.some(p => {
                if (p.state !== ProbeState.IN_SOLAR_SYSTEM || !p.solarPosition) return false;
                const absSector = getAbsoluteSectorForProbe(p.solarPosition, rotationState);
                const cell = getCell(p.solarPosition.disk, absSector, rotationState, game.board.solarSystem.extraCelestialObjects);
                return cell?.hasComet;
            });
            if (hasProbeOnComet) return rewards;
        }

        if (conditionType === 'GAIN_IF_PROBE_ON_ASTEROID') {
            const rotationState = createRotationState(
                game.board.solarSystem.rotationAngleLevel1,
                game.board.solarSystem.rotationAngleLevel2,
                game.board.solarSystem.rotationAngleLevel3
            );
            const earthPos = getObjectPosition('earth', rotationState.level1Angle, rotationState.level2Angle, rotationState.level3Angle, game.board.solarSystem.extraCelestialObjects);
            if (earthPos) {
                const adjacentCells = getAdjacentCells(earthPos.disk, earthPos.absoluteSector);
                const hasProbe = player.probes.some(p => {
                    if (p.state !== ProbeState.IN_SOLAR_SYSTEM || !p.solarPosition) return false;
                    const absSector = getAbsoluteSectorForProbe(p.solarPosition, rotationState);
                    const cell = getCell(p.solarPosition.disk, absSector, rotationState, game.board.solarSystem.extraCelestialObjects);
                    if (!cell?.hasAsteroid) return false;

                    // Check adjacency to Earth
                    return adjacentCells.some(adj => adj.disk === p.solarPosition!.disk && adj.sector === absSector);
                });
                if (hasProbe) return rewards;
            }
        }

        // --- Conditions des cartes de l'extension ---

        if (conditionType === 'GAIN_IF_PROBES_ON_PLANETS') {
            // EXT.7 : des sondes dans l'espace sur <cible> planètes différentes, Terre exclue
            const planets = new Set(this.probeCells(game, player).map(cell => cell.planetId).filter(id => id && id !== 'earth'));
            if (planets.size >= Number(target)) return rewards;
        }

        if (conditionType === 'GAIN_IF_PROBE_ON_ANY_ASTEROID') {
            // EXT.11 : une sonde sur un champ d'astéroïdes, où qu'il soit
            if (this.probeCells(game, player).some(cell => cell.hasAsteroid)) return rewards;
        }

        if (conditionType === 'GAIN_IF_ZERO') {
            // EXT.16 (media), EXT.28 (credits&energy&hand) : chaque ressource citée à zéro
            const amounts: Record<string, number> = {
                media: player.mediaCoverage, credits: player.credits, energy: player.energy, hand: this.getHandCards(player).length,
            };
            if ((target || '').split('&').every(key => amounts[key] === 0)) return rewards;
        }

        if (conditionType === 'GAIN_IF_DATA_TOTAL') {
            // EXT.35 : données de la réserve et de l'ordinateur
            if (player.data + this.computerData(player) >= Number(target)) return rewards;
        }

        if (conditionType === 'GAIN_IF_SIGNAL_COLORS') {
            // EXT.41 : un signal du joueur dans un secteur jaune, un rouge, un bleu et un noir
            const colors = new Set(game.board.sectors.filter(s => s.signals.some(sig => sig.markedBy === playerId)).map(s => s.color));
            if ([SectorType.YELLOW, SectorType.RED, SectorType.BLUE, SectorType.BLACK].every(c => colors.has(c))) return rewards;
        }

        if (conditionType === 'GAIN_IF_EVERY_SECTOR') {
            // EXT.42 : dans chaque secteur, un signal du joueur ou une couverture par le joueur
            if (game.board.sectors.every(s => s.coveredBy.includes(playerId) || s.signals.some(sig => sig.markedBy === playerId))) return rewards;
        }

        if (conditionType === 'GAIN_IF_EMPTY_HAND') {
            if (this.getHandCards(player).length === 0) return rewards;
        }

        if (conditionType === 'GAIN_IF_ORBITER_AND_LANDER') {
            // Vérifier si une planète a à la fois un orbiteur et un atterrisseur du joueur
            const hasBoth = game.board.planets.some(p => {
                const hasOrbiter = p.orbiters.some(o => o.ownerId === playerId);
                const hasLander = p.landers.some(l => l.ownerId === playerId);
                return hasOrbiter && hasLander;
            });
            if (hasBoth) return rewards;
        }

        if (conditionType === 'GAIN_IF_3_TECH_OBS') {
            const obsTechCount = player.technologies.filter(t => t.type === TechnologyCategory.OBSERVATION).length;
            if (obsTechCount >= 3) return rewards;
        }

        if (conditionType === 'GAIN_IF_LANDER') {
            // ET.22 : un atterrisseur du joueur sur la planète (Oumuamua compris)
            const planet = target === 'oumuamua'
                ? game.species.find(s => s.name === AlienBoardType.OUMUAMUA)?.planet
                : game.board.planets.find(p => p.id === target);
            if (planet?.landers.some(l => l.ownerId === playerId)) return rewards;
        }

        if (conditionType === 'GAIN_IF_SIGNAL') {
            // ET.27 : au moins un signal du joueur marqué dans ce secteur (ex: Oumuamua)
            const sector = target ? ScanSystem.getSectorById(game, target) : undefined;
            if (sector?.signals.some(s => s.marked && s.markedBy === playerId)) return rewards;
        }

        if (conditionType === 'GAIN_IF_3_TOKEN') {
            // ET.23 : au moins 3 Tokens (la récompense en dépense 2)
            if ((player.tokens || 0) >= 3) return rewards;
        }

        if (conditionType === 'GAIN_IF_PAY_FOR_LIFETRACE') {
            // ET.21 : une trace de vie Oumuamua posée sur un emplacement payé en Tokens
            const board = game.board.alienBoards.find(b => b.speciesId === AlienBoardType.OUMUAMUA);
            const species = game.species.find(s => s.name === AlienBoardType.OUMUAMUA);
            const paid = board && species && board.lifeTraces.some(t => {
                if (t.playerId !== playerId || t.location !== LifeTraceLocation.SPECIES || t.slotIndex === undefined) return false;
                const slots = t.type === LifeTraceType.RED ? species.fixedSlots.redlifetrace : t.type === LifeTraceType.YELLOW ? species.fixedSlots.yellowlifetrace : species.fixedSlots.bluelifetrace;
                return (slots[t.slotIndex]?.token ?? 0) < 0;
            });
            if (paid) return rewards;
        }

        if (conditionType === 'GAIN_IF_LIFETRACES_ALL_COLORS') {
            // ET.30 : une trace de chaque couleur pour cette espèce
            const board = game.board.alienBoards.find(b => b.speciesId.toLowerCase() === target);
            const colors = new Set(board?.lifeTraces.filter(t => t.playerId === playerId).map(t => t.type));
            if ([LifeTraceType.RED, LifeTraceType.YELLOW, LifeTraceType.BLUE].every(c => colors.has(c))) {
                // ET.69 : PV par case vide des pistes de l'espèce (hors emplacements Découverte), comptés maintenant
                if (!rewards.emptySlotPv || !board) return rewards;
                const boardIndex = game.board.alienBoards.indexOf(board);
                const empty = [LifeTraceType.RED, LifeTraceType.YELLOW, LifeTraceType.BLUE]
                    .reduce((n, color) => n + SpeciesSystem.freeSpeciesSlotIndices(game, boardIndex, color).length, 0);
                const { emptySlotPv, ...rest } = rewards;
                return { ...rest, pv: (rest.pv ?? 0) + empty * emptySlotPv };
            }
        }

        if (conditionType === 'GAIN_IF_SPECIMEN') {
            // Une capsule du joueur est sur la destination (Terre ou Mars) : récompense de la mission
            // plus celle du spécimen (« specimen:2 » : deux fois, carte Prélèvement de Reproducteurs)
            const capsule = target ? ProbeSystem.findCapsuleOnPlanet(game, playerId, target) : undefined;
            if (capsule?.specimen) {
                const specimenIndex = parts.indexOf('specimen');
                const times = specimenIndex !== -1 ? parseInt(parts[specimenIndex + 1], 10) || 1 : 1;
                for (let i = 0; i < times; i++) ResourceSystem.accumulateBonus(capsule.specimen.bonus, rewards);
                return rewards;
            }
        }

        return null;
    }
}