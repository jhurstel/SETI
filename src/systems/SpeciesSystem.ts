import { effectNumber } from '../core/cardEffects';
import { GLYPH_COPIES, GLYPH_SYMBOLS, TRANSLATION_BOTTOM, TRANSLATION_TOP, decipherRefusal, glyphState, glyphidesOf } from '../core/glyphs';
import { EXPLORATION_DECK_SIZE, arkhosState, explorationName, isSecurityCard, levelRefusal, securityCardColor, securityCardOfColor } from '../core/arkhos';
import { AMOEBA_SLOT_COUNT, AMOEBA_START_SLOTS, ORGANELLE_BONUSES, amoebaOf, amoebaSectionName, mutateOrganelles, sectionOrganelles } from '../core/amoeba';
import { AgencySystem } from './AgencySystem';
import { cloneGame } from '../core/cloneGame';
import { Game, LifeTraceType, HistoryEntry, InteractionState, AlienBoardType, Bonus, Card, SectorNumber, SpeciesDiscoveryCode, LifeTraceLocation, Player, CentaurienMarker, Species, MascamitesToken, GlyphSymbol, Organelle } from '../core/types';
import { ResourceSystem } from './ResourceSystem';
import { getObjectPosition } from '../core/SolarSystemPosition';
import { CardSystem } from './CardSystem';
import { ProbeSystem } from './ProbeSystem';
import { uniqueId } from '../core/ids';
import { random } from '../core/random';
import { playerText, privateText } from '../core/historyText';
import { requirePlayer } from '../core/players';

/** Mascamites : case de la piste bleue où est posé le 7e spécimen, face cachée */
/** Case de la piste bleue des Mascamites qui porte le 7e spécimen (face visible, sa récompense est celle de la case) */
export const MASCAMITE_BOARD_SPECIMEN_SLOT = 2;

/** Annonce d'une découverte d'espèce (fenêtre « Découverte » de l'interface) */
export const DISCOVERY_NOTICE = "Découverte d'une nouvelle espèce Alien !";
/** Entrée d'historique d'une découverte (le joueur « découvre une nouvelle espèce Alien ! ») : la session en tire l'annonce */
export const DISCOVERY_MESSAGE = 'découvre une nouvelle espèce Alien !';
/** Annonce de la découverte d'une espèce nommée (fenêtre « Découverte » de l'interface) */
/** Historique : la découverte notée pendant le tour sera résolue à sa fin */
export const DISCOVERY_PENDING_LOG = "L'espèce sera révélée à la fin du tour.";
export const discoveryNotice = (speciesName: string): string => `Découverte d'une nouvelle espèce Alien : ${speciesName} !`;
/** Espèce annoncée par une annonce de découverte (`DISCOVERY_NOTICE` seule : chaîne vide), sinon undefined */
export const noticedSpecies = (message: string): string | undefined =>
  message === DISCOVERY_NOTICE ? '' : message.match(/^Découverte d'une nouvelle espèce Alien : (.+) !$/)?.[1];

/** Missions déclenchées par une trace de vie, selon sa couleur */
const LIFE_TRACE_TRIGGERS: Partial<Record<LifeTraceType, string>> = {
    [LifeTraceType.YELLOW]: 'GAIN_ON_YELLOW_LIFETRACE',
    [LifeTraceType.RED]: 'GAIN_ON_RED_LIFETRACE',
    [LifeTraceType.BLUE]: 'GAIN_ON_BLUE_LIFETRACE',
};

export class SpeciesSystem {
    /**
     * Palier Exertien atteint : le joueur joue face cachée l'une de ses cartes Exertiens
     * (son DANGER s'ajoute au sien), ou y renonce si cardId est absent.
     * Dans les deux cas, le palier est consommé pour ce joueur.
     */
    /** Coût d'une carte Exertien jouée à un palier : 1 crédit au 2e palier, rien au 1er ni à la découverte (palier 0) */
    static exertienCardCost(game: Game, milestone: number): number {
        return milestone > 0 && milestone === game.exertienMilestones?.[1] ? 1 : 0;
    }

    /**
     * Avertissement avant de finir son tour : le joueur a atteint un palier Exertien payant (2e palier) avec une carte
     * Exertien à jouer, mais pas de quoi payer. Le palier serait consommé sans rien jouer (ScoreManager.checkMilestones).
     * Null s'il n'y a rien à signaler.
     */
    static exertienMilestoneWarning(game: Game, playerId: string): string | null {
        const player = requirePlayer(game, playerId);
        const milestone = game.exertienMilestones?.find(m => player.score >= m && !(player.claimedExertienMilestones || []).includes(m));
        if (milestone === undefined || !player.cards.some(c => CardSystem.isExertienCard(c))) return null;
        const cost = this.exertienCardCost(game, milestone);
        if (player.credits >= cost) return null;
        return `Vous atteignez le palier Exertien de ${milestone} PV, mais y jouer une carte Exertien coûte ${cost} crédit et vous n'en avez pas : le palier sera perdu. Terminer le tour quand même ?`;
    }

    /** Libellé d'un palier Exertien pour l'historique et les fenêtres */
    static exertienMilestoneLabel(milestone: number): string {
        return milestone === 0 ? 'découverte des Exertiens' : `palier ${milestone} PV`;
    }

    static playExertienCard(game: Game, playerId: string, milestone: number, cardId?: string): { updatedGame: Game; historyEntries: HistoryEntry[]; error?: string } {
        const updatedGame = cloneGame(game);
        const player = requirePlayer(updatedGame, playerId);
        const cost = this.exertienCardCost(game, milestone);
        const label = this.exertienMilestoneLabel(milestone);

        let card: Card | undefined;
        if (cardId) {
            card = player.cards.find(c => c.id === cardId);
            if (!card || !CardSystem.isExertienCard(card)) {
                return { updatedGame: game, historyEntries: [], error: "Cette carte n'est pas une de vos cartes Exertiens" };
            }
        }

        if (!(player.claimedExertienMilestones || []).includes(milestone)) {
            player.claimedExertienMilestones = [...(player.claimedExertienMilestones || []), milestone];
        }

        if (!card) {
            return { updatedGame, historyEntries: [{ message: `renonce à jouer une carte Exertien (${label})`, playerId }] };
        }
        if (player.credits < cost) {
            return { updatedGame: game, historyEntries: [], error: `Il faut ${ResourceSystem.formatResource(cost, 'CREDIT')} pour jouer une carte Exertien à ce palier` };
        }

        player.credits -= cost;
        player.cards = player.cards.filter(c => c.id !== card!.id);
        player.playedCards = [...player.playedCards, card];
        player.danger = player.danger + (card.danger || 0);
        const paid = cost > 0 ? `paye ${ResourceSystem.formatResource(cost, 'CREDIT')} et ` : '';
        return {
            updatedGame,
            historyEntries: [{ message: `${paid}joue une carte Exertien face cachée (${label})`, playerId }],
        };
    }

    /**
     * Spécimen Mascamite. « collect » retire le jeton de la planète et le place dans une capsule du joueur
     * sur la case de la planète (sa récompense sera gagnée en le ramenant à destination) ;
     * « consult » applique la récompense du jeton sans le retirer. Renvoie null s'il n'y a pas de jeton à cet index.
     */
    static takeMascamiteSpecimen(game: Game, playerId: string, planetId: string, tokenIndex: number, mode: 'collect' | 'consult', sequenceId: string): {
        updatedGame: Game;
        historyEntries: HistoryEntry[];
        newPendingInteractions: InteractionState[];
    } | null {
        const updatedGame = cloneGame(game);
        const planet = updatedGame.board.planets.find(p => p.id === planetId);
        const tokens = planet?.mascamiteTokens;
        if (!planet || !tokens || !tokens[tokenIndex]) return null;
        // Le joueur a regardé les spécimens de la planète : il voit désormais ceux qui restent
        if (!planet.mascamiteSeenBy?.includes(playerId)) planet.mascamiteSeenBy = [...(planet.mascamiteSeenBy || []), playerId];

        if (mode === 'collect') {
            const token = tokens.splice(tokenIndex, 1)[0];
            ProbeSystem.createCapsule(updatedGame, playerId, planetId, token);
            return {
                updatedGame,
                historyEntries: [{ message: `prélève un spécimen Mascamite sur ${planet.name} et le place dans une capsule`, playerId, sequenceId }],
                newPendingInteractions: [],
            };
        }

        const token = tokens[tokenIndex];
        const res = ResourceSystem.processBonuses(token.bonus, updatedGame, playerId, 'mascamite_specimen', sequenceId);
        return {
            updatedGame: res.updatedGame,
            historyEntries: [
                { message: `étudie un spécimen Mascamite sur ${planet.name}`, playerId, sequenceId },
                ...res.historyEntries,
            ],
            newPendingInteractions: res.newPendingInteractions,
        };
    }

    /**
     * Spécimen ramené à destination : son jeton devient le bonus de la première case libre de la piste bleue des
     * Mascamites (sans bonus ni trace de vie). Modifie la partie reçue (déjà copiée par l'appelant) ; renvoie la case,
     * ou -1 s'il n'y en a plus.
     */
    static placeSpecimenOnTrack(game: Game, specimen: MascamitesToken): number {
        const species = game.species.find(s => s.name === AlienBoardType.MASCAMITES);
        if (!species) return -1;
        const board = game.board.alienBoards.find(b => b.speciesId === AlienBoardType.MASCAMITES);
        const slots = species.fixedSlots.bluelifetrace;
        const index = slots.findIndex((bonus, i) => Object.keys(bonus).length === 0
            && !board?.lifeTraces.some(t => t.type === LifeTraceType.BLUE && t.location === LifeTraceLocation.SPECIES && t.slotIndex === i));
        if (index === -1) return -1;
        species.fixedSlots = { ...species.fixedSlots, bluelifetrace: slots.map((bonus, i) => (i === index ? specimen.bonus : bonus)) };
        return index;
    }

    /**
     * Le joueur voit les spécimens (face cachée) de la planète : il les a déjà regardés en en prélevant ou en en
     * étudiant un, ou il est en train d'en choisir un sur cette planète
     */
    static canSeeSpecimens(game: Game, viewerId: string, planetId: string): boolean {
        if (game.board.planets.find(p => p.id === planetId)?.mascamiteSeenBy?.includes(viewerId)) return true;
        const interaction = game.interaction;
        if (interaction?.type !== 'COLLECTING_SPECIMEN' && interaction?.type !== 'CONSULTING_SPECIMEN') return false;
        // Un spécimen se prélève ou s'étudie pendant son tour
        if (game.players[game.currentPlayerIndex].id !== viewerId) return false;
        return interaction.type === 'COLLECTING_SPECIMEN' ? interaction.planetId === planetId : this.consultablePlanets(game, viewerId, interaction).includes(planetId);
    }

    /**
     * Planètes dont le joueur peut consulter un spécimen : celle indiquée, Jupiter ou Saturne au choix (ET.8 à ET.10),
     * ou celles où il a une sonde (Étude de l'Écosystème) ; seulement s'il y reste des spécimens.
     */
    static consultablePlanets(game: Game, playerId: string, interaction: { planetId?: string; anyPlanet?: boolean }): string[] {
        const candidates = interaction.planetId ? [interaction.planetId] : ['jupiter', 'saturn'];
        return candidates.filter(id =>
            !!game.board.planets.find(p => p.id === id)?.mascamiteTokens?.length &&
            (interaction.planetId !== undefined || interaction.anyPlanet || !!ProbeSystem.findProbeAtPlanet(game, playerId, id))
        );
    }

    /** Traces de vie d'un joueur pour une espèce (piste, emplacements Découverte et excédentaires, FAQ Q38) */
    static playerTracesForSpecies(game: Game, playerId: string, speciesName: string) {
        const board = game.board.alienBoards.find(b => b.speciesId.toLowerCase() === speciesName.toLowerCase());
        return board ? board.lifeTraces.filter(t => t.playerId === playerId) : [];
    }

    /**
     * Placement automatique d'une trace de vie (robots) : la piste d'espèce n'est utilisée
     * qu'une fois l'espèce découverte, sinon la trace serait refusée et perdue.
     */
    static placeLifeTraceAuto(game: Game, requestedColor: LifeTraceType, playerId: string, sequenceId: string = '', boardIndices?: number[]) {
        // Premier emplacement accepté par le moteur, dans l'ordre de préférence de lifeTraceOptions
        for (const option of this.lifeTraceOptions(game, requestedColor, playerId)) {
            if (boardIndices && !boardIndices.includes(option.boardIndex)) continue;
            const res = this.placeLifeTrace(game, option.boardIndex, option.color, playerId, sequenceId, option.location, option.slotIndex);
            if (res.updatedGame !== game) return res;
        }
        return { updatedGame: game, historyEntries: [], newPendingInteractions: [] };
    }

    /**
     * Avertissement à l'ouverture du placement d'une trace de vie : aucun emplacement de la piste des espèces
     * découvertes (plateaux autorisés) ne peut la recevoir, parce qu'ils sont occupés ou que le joueur ne peut pas
     * payer leur coût (tokens, données). La trace n'est jamais perdue : les emplacements de découverte et
     * excédentaires (triangles) l'acceptent toujours. Rien à signaler sans espèce découverte.
     */
    static speciesTrackWarning(game: Game, playerId: string, interaction: { color: LifeTraceType; boardIndices?: number[] }): string | undefined {
        const allowed = (index: number) => !interaction.boardIndices || interaction.boardIndices.includes(index);
        const discovered = game.board.alienBoards.map((board, index) => ({ board, index })).filter(d => d.board.isDiscovered && allowed(d.index));
        if (discovered.length === 0) return undefined;
        const trackAccepts = this.lifeTraceOptions(game, interaction.color, playerId).some(option =>
            option.location === LifeTraceLocation.SPECIES && allowed(option.boardIndex)
            && this.placeLifeTrace(game, option.boardIndex, option.color, playerId, '', option.location, option.slotIndex).updatedGame !== game);
        if (trackAccepts) return undefined;
        const trace = interaction.color === LifeTraceType.ANY ? 'cette trace de vie' : `cette trace de vie ${amoebaSectionName(interaction.color)}`;
        const tracks = discovered.length > 1
            ? `Les pistes des espèces ${discovered.map(d => d.board.speciesId).join(' et ')} ne peuvent pas recevoir`
            : `La piste de l'espèce ${discovered[0].board.speciesId} ne peut pas recevoir`;
        return `${tracks} ${trace} : emplacements occupés ou coût impayable. Placez-la sur un emplacement de découverte ou excédentaire (triangle) d'un plateau Alien.`;
    }

    /**
     * Emplacements possibles pour une trace de vie, du plus intéressant au moins intéressant :
     * emplacement Découverte (triangle) d'une espèce non découverte où la couleur manque (rapproche la découverte,
     * et la 1re trace d'une couleur rapporte une carte Alien à la découverte), puis tous les emplacements libres
     * de la piste d'une espèce découverte (dans n'importe quel ordre : un emplacement trop cher en tokens
     * n'empêche pas d'en prendre un autre), puis les emplacements excédentaires (autres triangles).
     * Une trace « de n'importe quelle couleur » envisage les trois couleurs. Avec `playerId`, les cases du vaisseau
     * d'Arkhos d'un niveau supérieur à ses cadenas sont écartées.
     */
    static lifeTraceOptions(game: Game, requestedColor: LifeTraceType, playerId?: string): { boardIndex: number; color: LifeTraceType; location: LifeTraceLocation; slotIndex?: number }[] {
        const colors = requestedColor === LifeTraceType.ANY ? [LifeTraceType.RED, LifeTraceType.YELLOW, LifeTraceType.BLUE] : [requestedColor];
        const speciesSlots: ReturnType<typeof this.lifeTraceOptions> = [];
        const missingColorTriangles: ReturnType<typeof this.lifeTraceOptions> = [];
        const otherTriangles: ReturnType<typeof this.lifeTraceOptions> = [];

        game.board.alienBoards.forEach((board, boardIndex) => {
            for (const color of colors) {
                if (board.isDiscovered) {
                    const player = playerId && board.speciesId === AlienBoardType.ARKHOS ? requirePlayer(game, playerId) : undefined;
                    this.freeSpeciesSlotIndices(game, boardIndex, color)
                        .filter(slotIndex => !player || !levelRefusal(player, slotIndex))
                        .forEach(slotIndex => speciesSlots.push({ boardIndex, color, location: LifeTraceLocation.SPECIES, slotIndex }));
                }
                const hasColor = board.lifeTraces.some(t => t.type === color);
                (hasColor || board.isDiscovered ? otherTriangles : missingColorTriangles).push({ boardIndex, color, location: LifeTraceLocation.TRIANGLE });
            }
        });
        return [...missingColorTriangles, ...speciesSlots, ...otherTriangles];
    }

    /**
     * Emplacements libres d'une couleur sur la piste d'une espèce découverte : chaque emplacement fixe libre,
     * puis le prochain de l'emplacement infini (qui s'empile).
     */
    /**
     * L'espèce a-t-elle des emplacements infinis (au-delà des emplacements fixes) pour cette couleur ?
     * Mascamites et Exertiens n'en ont pas (emplacement infini défini vide) : une fois la piste pleine,
     * les traces vont sur les emplacements excédentaires du plateau.
     */
    static hasInfiniteSlot(species: Species, color: LifeTraceType): boolean {
        const slot = color === LifeTraceType.RED ? species.infiniteSlots.redlifetrace
            : color === LifeTraceType.YELLOW ? species.infiniteSlots.yellowlifetrace : species.infiniteSlots.bluelifetrace;
        return Object.keys(slot).length > 0;
    }

    /**
     * Un emplacement de la piste d'espèce peut-il recevoir une trace ? Non pour les cases de la piste bleue des Mascamites
     * qui attendent encore leur spécimen (sans jeton, donc sans récompense : SpeciesSystem.placeSpecimenOnTrack).
     */
    static isSpeciesSlotAvailable(species: Species, color: LifeTraceType, slotIndex: number): boolean {
        if (species.name !== AlienBoardType.MASCAMITES || color !== LifeTraceType.BLUE) return true;
        const slot = species.fixedSlots.bluelifetrace[slotIndex];
        return slotIndex < MASCAMITE_BOARD_SPECIMEN_SLOT || slot === undefined || Object.keys(slot).length > 0;
    }

    static freeSpeciesSlotIndices(game: Game, boardIndex: number, color: LifeTraceType): number[] {
        const board = game.board.alienBoards[boardIndex];
        const species = game.species.find(s => s.name === board.speciesId);
        if (!species) return [];
        const fixed = color === LifeTraceType.RED ? species.fixedSlots.redlifetrace
            : color === LifeTraceType.YELLOW ? species.fixedSlots.yellowlifetrace : species.fixedSlots.bluelifetrace;
        const taken = new Set(board.lifeTraces.filter(t => t.type === color && t.location === LifeTraceLocation.SPECIES).map(t => t.slotIndex));
        const free = fixed.map((_, i) => i).filter(i => !taken.has(i) && this.isSpeciesSlotAvailable(species, color, i));
        if (!this.hasInfiniteSlot(species, color)) return free;
        let infiniteIndex = fixed.length;
        while (taken.has(infiniteIndex)) infiniteIndex++;
        return [...free, infiniteIndex];
    }

    /**
     * Tente de placer un marqueur neutre sur le plateau Alien pour un palier donné.
     * Gère la décrémentation du stock de marqueurs, le placement sur le premier emplacement libre,
     * et la découverte potentielle d'une espèce.
     */
    static placeNeutralMilestone(game: Game, milestone: number): {
        updatedGame: Game;
        code: SpeciesDiscoveryCode;
        data?: { color: LifeTraceType; speciesId?: string; boardIndex: number };
    } {
        const updatedGame = cloneGame(game);

        // Vérifier s'il reste des marqueurs neutres pour ce palier
        if (!updatedGame.neutralMilestonesAvailable || updatedGame.neutralMilestonesAvailable[milestone] <= 0) {
            return { updatedGame, code: 'NO_MARKERS' };
        }

        updatedGame.neutralMilestonesAvailable[milestone]--;

        const boards = updatedGame.board.alienBoards;
        const colors = [LifeTraceType.RED, LifeTraceType.YELLOW, LifeTraceType.BLUE];

        for (let i = 0; i < boards.length; i++) {
            const board = boards[i];
            for (const color of colors) {
                // Vérifier si l'emplacement est libre (aucune trace de cette couleur sur ce plateau)
                const isOccupied = board.lifeTraces.some(t => t.type === color);
                if (!isOccupied) {
                    board.lifeTraces.push({
                        id: `trace-neutral-${uniqueId()}`,
                        type: color,
                        playerId: 'neutral',
                        location: LifeTraceLocation.TRIANGLE
                    });

                    // Vérifier si une espèce Alien est découverte (1 marqueur de chaque couleur sur ce plateau)
                    const traces = board.lifeTraces;
                    const hasRed = traces.some(t => t.type === LifeTraceType.RED);
                    const hasYellow = traces.some(t => t.type === LifeTraceType.YELLOW);
                    const hasBlue = traces.some(t => t.type === LifeTraceType.BLUE);

                    if (hasRed && hasYellow && hasBlue && !board.isDiscovered && !this.isDiscoveryPending(updatedGame, i)) {
                        // Découverte notée : elle se résout à la fin du tour, après les paliers (resolvePendingDiscoveries)
                        this.queueDiscovery(updatedGame, i);
                        return { updatedGame, code: 'DISCOVERED', data: { color, speciesId: board.speciesId, boardIndex: i } };
                    }

                    return { updatedGame, code: 'PLACED', data: { color, boardIndex: i } };
                }
            }
        }

        return { updatedGame, code: 'NO_SPACE' };
    }

    /**
     * Bonus de l'emplacement d'une trace de vie : triangle (bonus de découverte pour la première trace de la couleur,
     * bonus suivant ensuite) ou piste d'espèce (case fixe, puis case infinie ; sans emplacement précisé, après les
     * traces de la couleur déjà posées). Undefined si la piste n'est pas encore là (espèce non découverte).
     */
    static lifeTraceSlotBonus(game: Game, boardIndex: number, color: LifeTraceType, slotType: LifeTraceLocation, slotIndex?: number): Bonus | undefined {
        const board = game.board.alienBoards[boardIndex];
        if (!board) return undefined;
        if (slotType === LifeTraceLocation.TRIANGLE) {
            // Traces de cette couleur déjà sur le triangle, marqueur neutre compris. Hors de la piste d'espèce = sur le
            // triangle (les marqueurs neutres des anciennes sauvegardes n'ont pas d'emplacement noté)
            const tracesOnTriangle = board.lifeTraces.filter(t => t.type === color && t.location !== LifeTraceLocation.SPECIES).length;
            return tracesOnTriangle === 0 ? board.firstBonus : board.nextBonus;
        }
        const species = game.species.find(s => s.name === board.speciesId);
        if (!board.isDiscovered || !species) return undefined;
        const trackIndex = slotIndex ?? board.lifeTraces.filter(t => t.type === color && t.location === LifeTraceLocation.SPECIES).length;
        const { fixedSlots, infiniteSlots } = species;
        const trackSlots = (color === LifeTraceType.RED) ? fixedSlots.redlifetrace : (color === LifeTraceType.YELLOW) ? fixedSlots.yellowlifetrace : fixedSlots.bluelifetrace;
        const infiniteSlot = (color === LifeTraceType.RED) ? infiniteSlots.redlifetrace : (color === LifeTraceType.YELLOW) ? infiniteSlots.yellowlifetrace : infiniteSlots.bluelifetrace;
        return trackIndex < trackSlots.length ? trackSlots[trackIndex] : infiniteSlot;
    }

    /** Récompense d'une tuile Message des Centauriens encore disponible (undefined sinon) */
    static centaurienRewardBonus(game: Game, tokenIndex: number): Bonus | undefined {
        const token = game.species.find(s => s.name === AlienBoardType.CENTAURIENS)?.message?.[tokenIndex];
        return token?.isAvailable ? token.bonus : undefined;
    }

    /**
    * Place une trace de vie sur un plateau Alien et gère la découverte d'espèce
    */
    static placeLifeTrace(game: Game, boardIndex: number, color: LifeTraceType, playerId: string, sequenceId: string = '', slotType: LifeTraceLocation, slotIndex?: number): {
        updatedGame: Game;
        historyEntries: HistoryEntry[];
        newPendingInteractions: InteractionState[];
    } {
        let updatedGame = cloneGame(game);
        const board = updatedGame.board.alienBoards[boardIndex];

        const player = updatedGame.players.find(p => p.id === playerId);

        if (!board || !player) {
            // Should not happen if called correctly
            return { updatedGame: game, historyEntries: [], newPendingInteractions: [] };
        }

        const species = updatedGame.species.find(s => s.name === board.speciesId);

        let bonusToApply: Bonus = {};
        let costText = '';
        // Emplacement de la piste d'espèce effectivement occupé (sans objet pour le triangle)
        let speciesSlotIndex: number | undefined;

        if (slotType === LifeTraceLocation.TRIANGLE) {
            bonusToApply = this.lifeTraceSlotBonus(updatedGame, boardIndex, color, slotType)!;
        } else { // slotType === LifeTraceLocation.SPECIES
            if (!board.isDiscovered || !species) {
                return { updatedGame: game, historyEntries: [{ message: "Impossible de placer sur la piste d'espèce avant sa découverte.", playerId, sequenceId }], newPendingInteractions: [] };
            }

            // Sans emplacement précisé : après les traces de cette couleur déjà posées sur la piste
            const trackIndex = slotIndex ?? board.lifeTraces.filter(t => t.type === color && t.location === LifeTraceLocation.SPECIES).length;
            speciesSlotIndex = trackIndex;

            const isOccupied = board.lifeTraces.some(t => t.type === color && t.location === LifeTraceLocation.SPECIES && t.slotIndex === trackIndex);
            if (isOccupied) {
                return { updatedGame: game, historyEntries: [{ message: "Emplacement déjà occupé.", playerId, sequenceId }], newPendingInteractions: [] };
            }
            if (!this.isSpeciesSlotAvailable(species, color, trackIndex)) {
                return { updatedGame: game, historyEntries: [{ message: "Emplacement indisponible : il attend un spécimen Mascamite.", playerId, sequenceId }], newPendingInteractions: [] };
            }
            // Arkhos : une case de niveau N demande N cadenas (cartes Sécurité désactivées)
            const locked = species.name === AlienBoardType.ARKHOS ? levelRefusal(player, trackIndex) : undefined;
            if (locked) {
                return { updatedGame: game, historyEntries: [{ message: `Case verrouillée : ${locked}.`, playerId, sequenceId }], newPendingInteractions: [] };
            }

            // Bonus selon l'index sur la piste
            bonusToApply = this.lifeTraceSlotBonus(updatedGame, boardIndex, color, slotType, trackIndex)!;
        }

        // Handle costs
        if (typeof bonusToApply.token === 'number' && bonusToApply.token < 0) {
            const cost = Math.abs(bonusToApply.token);
            if ((player.tokens || 0) < cost) {
                return {
                    updatedGame: game,
                    historyEntries: [{ message: `Pas assez de tokens pour placer la trace.`, playerId, sequenceId }],
                    newPendingInteractions: []
                };
            }
            player.tokens = (player.tokens || 0) - cost;
            costText = ` et paye ${cost} token${cost > 1 ? 's' : ''}`;
        }
        // Coût en données (Centauriens : 15 PV pour 3 données) : vérifié et payé ici, retiré du bonus appliqué
        if (typeof bonusToApply.data === 'number' && bonusToApply.data < 0) {
            const cost = -bonusToApply.data;
            if (player.data < cost) {
                return {
                    updatedGame: game,
                    historyEntries: [{ message: `Pas assez de données pour placer la trace.`, playerId, sequenceId }],
                    newPendingInteractions: []
                };
            }
            player.data -= cost;
            costText = ` et paye ${ResourceSystem.formatResource(cost, 'DATA')}`;
            bonusToApply = { ...bonusToApply, data: undefined };
        }

        // Add the trace to the board and the player
        board.lifeTraces.push({
            id: `trace-${uniqueId()}`,
            type: color,
            playerId: playerId,
            location: slotType,
            slotIndex: speciesSlotIndex
        });
        player.lifeTraces.push({
            id: `player-trace-${uniqueId()}`,
            type: color,
            playerId: playerId,
            location: slotType,
            slotIndex: speciesSlotIndex
        });
  
        // Check for species discovery
        const traces = board.lifeTraces;
        const hasRed = traces.some(t => t.type === LifeTraceType.RED);
        const hasYellow = traces.some(t => t.type === LifeTraceType.YELLOW);
        const hasBlue = traces.some(t => t.type === LifeTraceType.BLUE);

        // Dernier emplacement Découverte occupé : l'espèce reste face cachée, découverte à la fin du tour (règles, p. 20)
        const discoveredNow = hasRed && hasYellow && hasBlue && !board.isDiscovered && !this.isDiscoveryPending(updatedGame, boardIndex);
        if (discoveredNow) this.queueDiscovery(updatedGame, boardIndex);

        // Traitement des missions conditionnelles (GAIN_ON_TECH)
        const hasFulfillable = CardSystem.processMissionBuffs(player, buff => {
            // ET.29 : trace de vie de n'importe quelle couleur
            // Une trace « quelconque » prend la couleur de l'emplacement choisi : elle n'arrive jamais ici en ANY
            return buff.type === 'GAIN_ON_ANY_LIFETRACE' || buff.type === LIFE_TRACE_TRIGGERS[color]
                // ET.73 : trace marquée pour une espèce donnée (plateau de cette espèce, triangle compris)
                || (buff.type === 'GAIN_ON_SPECIES_LIFETRACE' && !!buff.target && buff.target === board.speciesId.toLowerCase());
        });

        // Glyphides (extension) : jeton Glyphe de l'emplacement de la piste (bas, ou infini réapprovisionné)
        const glyphLog = bonusToApply.glyphToken && species
            ? this.takeBoardGlyph(updatedGame, playerId, color, (speciesSlotIndex ?? 0) >= this.trackSlots(species, color).length)
            : undefined;

        // Amibe (extension) : symbole de la case, les bonus de tous les organites de la section de sa couleur, qui mutent ensuite
        let amoebaLog: string | undefined;
        if (bonusToApply.amoebaSection) {
            const taken = this.takeSectionOrganelles(updatedGame, bonusToApply.amoebaSection);
            const { amoebaSection: _section, ...rest } = bonusToApply;
            bonusToApply = ResourceSystem.mergeBonuses(rest, ...taken.bonuses);
            amoebaLog = taken.log;
        }

        // Process bonuses
        const res = ResourceSystem.processBonuses(bonusToApply, updatedGame, playerId, 'lifetrace', sequenceId, species?.id);
        updatedGame = res.updatedGame;

        const boardSideText = (boardIndex === 0) ? "gauche" : "droit";
        let mainLog = `place une trace de vie ${color} sur le plateau Alien ${boardSideText}${costText}${glyphLog ? `, ${glyphLog}` : ''}`;
        if (res.logs.length > 0) {
            mainLog += ` et ${res.logs.join(' et ')}`;
        }
        // Trace placée, puis découverte annoncée (l'espèce sera révélée à la fin du tour)
        const discoveryEntries = discoveredNow
            ? [{ message: DISCOVERY_MESSAGE, kind: 'discovery' as const, playerId, sequenceId }, { message: DISCOVERY_PENDING_LOG, playerId, sequenceId }]
            : [];
        res.historyEntries.unshift({ message: mainLog, playerId, sequenceId }, ...discoveryEntries);
        if (amoebaLog) res.historyEntries.push({ message: amoebaLog, playerId, sequenceId });

        if (hasFulfillable) {
            res.historyEntries.push({ message: 'déclenche une mission à recouvrir', playerId, sequenceId });
        }

        // Arkhos découverte : un emplacement excédentaire marqué permet de désactiver la carte Sécurité de sa couleur
        if (slotType === LifeTraceLocation.TRIANGLE && board.isDiscovered && board.speciesId === AlienBoardType.ARKHOS
            && securityCardOfColor(requirePlayer(updatedGame, playerId), color)) {
            res.newPendingInteractions.push({ type: 'DEACTIVATING_SECURITY', color, playerId, sequenceId });
        }

        const scoringPlayer = updatedGame.players.find(p => p.id === playerId)!;

        // Xenolab (extension) : la tuile de la couleur de la trace repasse sur sa face active
        if (AgencySystem.onLifeTrace(scoringPlayer, color)) {
            res.historyEntries.push({ message: `réactive sa tuile Xenolab (trace ${color})`, playerId, sequenceId });
        }

        // Piste Exertiens : le danger de l'emplacement s'ajoute à celui du joueur (affichage ; le décompte final le recalcule).
        // Valeur absolue : les anciennes sauvegardes stockaient ces dangers en négatif
        if (bonusToApply.danger) {
            scoringPlayer.danger = scoringPlayer.danger + Math.abs(bonusToApply.danger);
        }

        // Carte 75 (Étude sur les Extrêmophiles) : 1 PV par trace de vie marquée de la couleur qui vient d'être gagnée
        const scorePerTraceBuffs = scoringPlayer.activeBuffs.filter(b => b.type === 'SCORE_PER_TRACE');
        if (scorePerTraceBuffs.length > 0) {
            const tracesOfColor = scoringPlayer.lifeTraces.filter(t => t.type === color).length;
            scorePerTraceBuffs.forEach(buff => {
                const points = tracesOfColor * (effectNumber(buff) || 1);
                scoringPlayer.score += points;
                res.historyEntries.push({ message: `gagne ${ResourceSystem.formatResource(points, 'PV')} (${tracesOfColor} trace${tracesOfColor > 1 ? 's' : ''} de vie ${color}, "${buff.source}")`, playerId, sequenceId });
            });
            scoringPlayer.activeBuffs = scoringPlayer.activeBuffs.filter(b => b.type !== 'SCORE_PER_TRACE');
        }

        return {
            updatedGame,
            historyEntries: res.historyEntries,
            newPendingInteractions: res.newPendingInteractions
        };
    }

    /**
     * Découverte de l'espèce du plateau `boardIndex` (partie déjà copiée, modifiée sur place) : cartes Alien des
     * premiers marqueurs de chaque couleur, rangée de l'espèce, mise en jeu propre à l'espèce. Renvoie l'historique
     * et les choix qu'elle ouvre : Exertiens, chaque joueur qui a un marqueur de découverte peut jouer tout de suite
     * une carte Exertien (palier 0).
     */
    /** Plateau complété pendant ce tour, en attente de sa découverte */
    static isDiscoveryPending(game: Game, boardIndex: number): boolean {
        return (game.pendingDiscoveries || []).includes(boardIndex);
    }

    /** Note une découverte pour la fin du tour (partie déjà copiée, modifiée sur place) */
    private static queueDiscovery(updatedGame: Game, boardIndex: number): void {
        updatedGame.pendingDiscoveries = [...(updatedGame.pendingDiscoveries || []), boardIndex];
    }

    /**
     * Fin du tour, après les paliers (règles, p. 20) : découvre chaque espèce en attente, dans l'ordre où ses emplacements
     * Découverte se sont remplis. Renvoie l'historique (au nom de `playerId`), les choix ouverts (cartes Exertiens) et les
     * espèces révélées ; la liste d'attente est vidée. La partie reçue n'est pas modifiée.
     */
    static resolvePendingDiscoveries(game: Game, playerId: string): { updatedGame: Game; historyEntries: HistoryEntry[]; interactions: InteractionState[]; revealed: string[] } {
        const pending = game.pendingDiscoveries || [];
        if (pending.length === 0) return { updatedGame: game, historyEntries: [], interactions: [], revealed: [] };
        const updatedGame = cloneGame(game);
        updatedGame.pendingDiscoveries = [];
        const historyEntries: HistoryEntry[] = [];
        const interactions: InteractionState[] = [];
        const revealed: string[] = [];
        for (const boardIndex of pending) {
            const sequenceId = `discovery-${uniqueId()}`;
            const discovery = this.discoverSpecies(updatedGame, boardIndex, playerId);
            const speciesId = updatedGame.board.alienBoards[boardIndex].speciesId;
            revealed.push(speciesId);
            historyEntries.push({ message: `révèle l'espèce découverte : ${speciesId} !`, playerId, sequenceId }, ...discovery.logs.map(message => ({ message, playerId, sequenceId })));
            interactions.push(...discovery.interactions);
        }
        return { updatedGame, historyEntries, interactions, revealed };
    }

    private static discoverSpecies(updatedGame: Game, boardIndex: number, discovererId = ''): { logs: string[]; interactions: InteractionState[] } {
        const board = updatedGame.board.alienBoards[boardIndex];
        board.isDiscovered = true;
        updatedGame.isSpeciesDiscovered = true;
        // Arkhos : ni carte Alien de découverte ni rangée (ses cartes Sécurité sont distribuées devant les joueurs)
        if (board.speciesId === AlienBoardType.ARKHOS) {
            const species = updatedGame.species.find(s => s.name === board.speciesId)!;
            species.discovered = true;
            return this.setupArkhos(updatedGame, boardIndex, discovererId);
        }
        // Cartes distribuées d'abord (les choix des Exertiens en dépendent), annoncées après la mise en jeu de l'espèce
        const { logs: cardLogs } = this.distributeDiscoveryCards(updatedGame, boardIndex);
        const logs: string[] = [];
        const interactions: InteractionState[] = [];

        // Rangée de cartes de l'espèce
        const species = updatedGame.species.find(s => s.name === board.speciesId);
        if (species) {
            species.discovered = true;
            if (species.cards.length > 0 && species.cardRow.length < 1) {
                const card = species.cards.shift();
                if (card) species.cardRow.push(card);
            }
        }

        if (board.speciesId === AlienBoardType.MASCAMITES) {
            logs.push(...this.spawnMascamites(updatedGame));
        }

        if (board.speciesId === AlienBoardType.OUMUAMUA) {
            if (!updatedGame.board.solarSystem.extraCelestialObjects) {
                updatedGame.board.solarSystem.extraCelestialObjects = [];
            }
            // Disque 1 (Level 1), 2 crans avant Jupiter (C5) -> C3 ; C3 est un creux, l'objet flotte au-dessus
            updatedGame.board.solarSystem.extraCelestialObjects.push({ id: 'oumuamua', type: 'planet', name: 'Oumuamua', position: { disk: 'C', sector: 3, x: 0, y: 0 }, level: 1 });
            logs.push("L'astéroïde Oumuamua apparaît dans le système solaire !");
        }

        if (board.speciesId === AlienBoardType.ANOMALIES) {
            logs.push(...this.spawnAnomalies(updatedGame));
        }

        if (board.speciesId === AlienBoardType.GLYPHIDES) {
            logs.push(...this.setupGlyphides(updatedGame));
        }

        if (board.speciesId === AlienBoardType.AMIBE) {
            logs.push(this.setupAmoeba(updatedGame));
        }

        if (board.speciesId === AlienBoardType.CENTAURIENS) {
            updatedGame.players.forEach(p => this.addCentaurienMarker(p));
            logs.push("Les Centauriens envoient un message ! Chaque joueur place un palier à +15 PV.");
        }

        if (board.speciesId === AlienBoardType.EXERTIENS) {
            const score = Math.max(...updatedGame.players.map(p => p.score));
            if (!updatedGame.exertienMilestones) updatedGame.exertienMilestones = [];
            updatedGame.exertienMilestones.push(score + 20);
            updatedGame.exertienMilestones.push(score + 40);
            logs.push("Deux nouveaux paliers à +20 PV et +40 PV apparaissent permettant d'utiliser la technologie des Exertiens.");
            // Joueurs qui ont un marqueur de découverte : une carte Exertien jouée tout de suite (ou non) par marqueur
            const owners = [...new Set(board.lifeTraces.map(t => t.playerId).filter(id => id !== 'neutral'))];
            owners.forEach(playerId => {
                const player = requirePlayer(updatedGame, playerId);
                const markers = board.lifeTraces.filter(t => t.playerId === playerId).length;
                const count = Math.min(markers, player.cards.filter(c => CardSystem.isExertienCard(c)).length);
                if (count > 0) interactions.push({ type: 'CHOOSING_EXERTIEN_CARD', milestone: 0, count, playerId });
            });
        }

        return { logs: [...logs, ...cardLogs], interactions };
    }

    /**
     * Acquiert une carte Alien (depuis la pioche ou la rangée) et remplit la rangée si nécessaire.
     */
    static acquireAlienCard(game: Game, playerId: string, speciesId: string, cardId: string): { updatedGame: Game, drawnCard?: Card } {
        const updatedGame = cloneGame(game);
        const species = updatedGame.species.find(s => s.id === speciesId);
        const player = updatedGame.players.find(p => p.id === playerId);

        if (!species || !player) return { updatedGame };

        let drawnCard: Card | undefined;

        if (cardId === 'deck') {
            if (species.cards.length > 0) {
                drawnCard = species.cards.shift();
            }
        } else {
            if (species.cardRow) {
                const index = species.cardRow.findIndex(c => c.id === cardId);
                if (index !== -1) {
                    drawnCard = species.cardRow.splice(index, 1)[0];
                    // Remplir la rangée immédiatement
                    if (species.cards.length > 0) {
                        const newCard = species.cards.shift();
                        if (newCard) species.cardRow.push(newCard);
                    }
                }
            }
        }

        if (drawnCard) {
            player.cards.push(drawnCard);
        }

        return { updatedGame, drawnCard };
    }

    private static distributeDiscoveryCards(game: Game, boardIndex: number): { updatedGame: Game, logs: string[] } {
        const updatedGame = game;
        const board = updatedGame.board.alienBoards[boardIndex];
        const species = updatedGame.species.find(s => s.name === board.speciesId);
        if (!species) return { updatedGame, logs: [] };
        const logs: string[] = [];
        const colors = [LifeTraceType.RED, LifeTraceType.YELLOW, LifeTraceType.BLUE];
        const cardsPerPlayer: Record<string, number> = {};

        colors.forEach(color => {
            const traces = board.lifeTraces.filter(t => t.type === color);
            if (traces.length > 0) {
                const firstTrace = traces[0];
                if (firstTrace.playerId !== 'neutral') {
                    cardsPerPlayer[firstTrace.playerId] = (cardsPerPlayer[firstTrace.playerId] || 0) + 1;
                }
            }
        });

        // Exertiens : chaque joueur reçoit en plus 3 cartes (species.name, l'id contient un suffixe unique)
        if (species.name === AlienBoardType.EXERTIENS) {
            updatedGame.players.forEach(p => {
                cardsPerPlayer[p.id] = (cardsPerPlayer[p.id] || 0) + 3;
            });
        }

        for (const [playerId, count] of Object.entries(cardsPerPlayer)) {
            const player = updatedGame.players.find(p => p.id === playerId);
            if (player && species) {
                let drawnCount = 0;
                const drawnCardNames: string[] = [];
                for (let i = 0; i < count; i++) {
                    const card = species.cards.shift();
                    if (card) {
                        player.cards.push(card);
                        drawnCount++;
                        drawnCardNames.push(card.name);
                    }
                }
                if (drawnCount > 0) {
                    const cardsStr = drawnCardNames.map(name => `"${name}"`).join(', ');
                    logs.push(`${playerText(player.id, player.name)} pioche ${drawnCount} carte${drawnCount > 1 ? 's' : ''} Alien ${privateText(player.id, cardsStr)} (Découverte)`);
                }
            }
        }

        return { updatedGame, logs };
    }

    /**
     * Découverte des Glyphides : 35 jetons Glyphe mélangés, un face visible sur chaque secteur, chaque planète autre que
     * la Terre, chaque pile de technologies qui a encore sa tuile 2 PV, et les 6 emplacements du plateau de l'espèce ;
     * le reste forme la pile face cachée. Plateau Traduction : une disposition tirée pour chaque rangée.
     * Modifie la partie reçue (copie de discoverSpecies).
     */
    /** Emplacements fixes de la piste d'une couleur */
    private static trackSlots(species: Species, color: LifeTraceType): Bonus[] {
        return color === LifeTraceType.RED ? species.fixedSlots.redlifetrace : color === LifeTraceType.YELLOW ? species.fixedSlots.yellowlifetrace : species.fixedSlots.bluelifetrace;
    }

    /**
     * Arkhos découverte (partie déjà copiée, modifiée sur place) : paquet Exploration de 5 cartes mélangées, les 4 autres
     * de côté ; une carte Sécurité de chaque couleur, tirée au hasard, devant chaque joueur (hors de sa main) ; puis, dans
     * l'ordre du tour à partir du découvreur, 1 exploration mineure par marqueur sur les 3 emplacements Découverte (le
     * premier marqueur de chaque couleur ; excédentaires et neutres exclus). Les récompenses mineures sont toutes automatiques.
     */
    static setupArkhos(game: Game, boardIndex: number, discovererId: string): { logs: string[]; interactions: InteractionState[] } {
        const state = arkhosState(game)!;
        const all = ResourceSystem.shuffle([...state.deck, ...state.discard, ...state.aside]);
        state.deck = all.slice(0, EXPLORATION_DECK_SIZE);
        state.aside = all.slice(EXPLORATION_DECK_SIZE);
        state.discard = [];
        const logs = [`Arkhos : le paquet Exploration compte ${state.deck.length} cartes, ${state.aside.length} sont mises de côté.`];

        // Cartes Sécurité : chaque couleur mélangée, une carte par joueur dans l'ordre du tour
        const species = game.species.find(s => s.name === AlienBoardType.ARKHOS)!;
        const security = species.cards.filter(isSecurityCard);
        game.players.forEach(p => { p.arkhosSecurity = []; });
        [LifeTraceType.RED, LifeTraceType.YELLOW, LifeTraceType.BLUE].forEach(color => {
            const pile = ResourceSystem.shuffle(security.filter(card => securityCardColor(card) === color));
            game.players.forEach(p => { const card = pile.shift(); if (card) p.arkhosSecurity!.push(card); });
        });
        species.cards = species.cards.filter(card => !game.players.some(p => p.arkhosSecurity!.some(c => c.id === card.id)));
        logs.push('Chaque joueur reçoit une carte Sécurité de chaque couleur, posée devant lui.');

        // Explorations mineures des marqueurs Découverte, dans l'ordre du tour à partir du découvreur
        const board = game.board.alienBoards[boardIndex];
        const discoveryMarkers = [LifeTraceType.RED, LifeTraceType.YELLOW, LifeTraceType.BLUE].map(color => board.lifeTraces.find(t => t.type === color && t.location !== LifeTraceLocation.SPECIES));
        const interactions: InteractionState[] = [];
        const start = Math.max(0, game.players.findIndex(p => p.id === discovererId));
        for (let i = 0; i < game.players.length; i++) {
            const player = game.players[(start + i) % game.players.length];
            const markers = discoveryMarkers.filter(t => t?.playerId === player.id).length;
            if (markers === 0) continue;
            const res = ResourceSystem.processBonuses({ explorationMinor: markers }, game, player.id, 'arkhos', `discovery-${uniqueId()}`);
            // Récompenses mineures : ressources, PV, cartes et jetons seulement (aucune entrée d'historique en plus)
            logs.push(`${playerText(player.id, player.name)} explore Arkhos (${markers} marqueur${markers > 1 ? 's' : ''} Découverte) : ${res.logs.join(' et ')}`);
            interactions.push(...res.newPendingInteractions);
        }
        return { logs, interactions };
    }

    /**
     * Arkhos : exploration mineure ou majeure (partie déjà copiée, modifiée sur place). Révèle la carte du dessus du
     * paquet Exploration (remélange des 9 cartes en un paquet de 5 s'il est vide) et la pose sur la défausse ; rend sa
     * récompense (sonde d'une majeure : hors limite) et le message de l'historique.
     */
    static explore(game: Game, kind: 'minor' | 'major'): { bonus: Bonus; log: string } {
        const state = arkhosState(game);
        if (!state) return { bonus: {}, log: "aucune carte Exploration : aucun gain" };
        let reshuffled = '';
        if (state.deck.length === 0) {
            const all = ResourceSystem.shuffle([...state.discard, ...state.aside]);
            state.deck = all.slice(0, EXPLORATION_DECK_SIZE);
            state.aside = all.slice(EXPLORATION_DECK_SIZE);
            state.discard = [];
            reshuffled = 'remélange les cartes Exploration (nouveau paquet de 5) et ';
        }
        const card = state.deck.shift()!;
        state.discard.push(card);
        const reward = kind === 'minor' ? card.minor : { ...card.major, ...(card.major.probe ? { ignoreProbeLimit: true } : {}) };
        // Nom entre guillemets droits : l'historique le dessine comme une carte, avec sa face en infobulle (gains déjà dans le résumé)
        return { bonus: reward, log: `${reshuffled}révèle "${explorationName(card)}" (exploration ${kind === 'minor' ? 'mineure' : 'majeure'})` };
    }

    /**
     * Désactivation d'une carte Sécurité (Arkhos) : la carte de cette couleur quitte le devant du joueur et entre dans sa
     * main ; elle vaut 1 cadenas. Renvoie undefined si le joueur n'a plus cette carte devant lui. Partie reçue intacte.
     */
    static deactivateSecurity(game: Game, playerId: string, color: LifeTraceType, sequenceId: string): { updatedGame: Game; historyEntries: HistoryEntry[] } | undefined {
        const card = securityCardOfColor(requirePlayer(game, playerId), color);
        if (!card) return undefined;
        const updatedGame = cloneGame(game);
        const player = requirePlayer(updatedGame, playerId);
        player.arkhosSecurity = player.arkhosSecurity!.filter(c => c.id !== card.id);
        player.cards.push(card);
        // Nom entre guillemets droits : l'historique le dessine comme une carte, avec sa face en infobulle (carte visible de tous)
        const padlocks = 3 - player.arkhosSecurity.length;
        return {
            updatedGame,
            historyEntries: [{ message: `désactive sa carte Sécurité ${color} "${card.name}" (${padlocks} cadenas) et la prend en main`, playerId, sequenceId }],
        };
    }

    /**
     * Amibe : les 5 organites, mélangés, posés face visible sur les emplacements de départ du plateau des organites
     * (extérieurs rouges et jaunes, intérieur bleu). Modifie la partie reçue (copie de l'opération appelante).
     */
    static setupAmoeba(game: Game): string {
        const species = amoebaOf(game)!;
        const organelles = ResourceSystem.shuffle(ORGANELLE_BONUSES.map((bonus, i) => ({ id: `organite-${i}`, bonus: { ...bonus } })));
        const slots: (Organelle | null)[] = Array(AMOEBA_SLOT_COUNT).fill(null);
        AMOEBA_START_SLOTS.forEach((slot, i) => { slots[slot] = organelles[i]; });
        species.amoeba = { slots };
        return "L'Amibe dépose ses 5 organites sur son plateau.";
    }

    static setupGlyphides(game: Game): string[] {
        const species = glyphidesOf(game)!;
        const pile = ResourceSystem.shuffle(GLYPH_SYMBOLS.flatMap(symbol => Array<GlyphSymbol>(GLYPH_COPIES).fill(symbol)));
        const draw = () => pile.shift()!;
        const onSectors = Object.fromEntries(game.board.sectors.map(sector => [sector.id, draw()]));
        const onPlanets = Object.fromEntries(game.board.planets.filter(planet => planet.id !== 'earth').map(planet => [planet.id, draw()]));
        // Piles dont la technologie du dessus porte encore sa tuile 2 PV
        const stacks = new Set<string>();
        game.board.technologyBoard.categorySlots?.forEach(slot => slot.technologies.forEach(tech => {
            const stack = tech.id.substring(0, tech.id.lastIndexOf('-'));
            if (!stacks.has(stack) && slot.technologies.find(t => t.id.startsWith(`${stack}-`)) === tech && (tech.bonus.pv ?? 0) >= 2) stacks.add(stack);
        }));
        const onTechStacks = Object.fromEntries([...stacks].map(stack => [stack, draw()]));
        const colors = [LifeTraceType.RED, LifeTraceType.YELLOW, LifeTraceType.BLUE];
        const bottom = Object.fromEntries(colors.map(color => [color, draw()]));
        const infinite = Object.fromEntries(colors.map(color => [color, draw()]));
        const bottomRow = TRANSLATION_BOTTOM[Math.floor(random() * TRANSLATION_BOTTOM.length)];
        const topRow = TRANSLATION_TOP[Math.floor(random() * TRANSLATION_TOP.length)];
        species.glyphs = {
            pile, onSectors, onPlanets, onTechStacks,
            onBoard: { bottom, infinite },
            translation: [...bottomRow, ...topRow].map(reward => ({ reward })),
        };
        return [`Les Glyphides laissent des jetons Glyphe dans le système solaire (${Object.keys(onSectors).length + Object.keys(onPlanets).length + stacks.size + 6} posés, ${pile.length} en pile).`];
    }

    /**
     * Le joueur prend un jeton Glyphe posé (secteur couvert, planète, pile de technologies) : il quitte son emplacement.
     * Modifie la partie reçue (copie de l'opération appelante) ; rend le message de l'historique, ou undefined sans jeton.
     */
    static takeGlyph(game: Game, playerId: string, where: 'onSectors' | 'onPlanets' | 'onTechStacks', key: string): string | undefined {
        const state = glyphState(game);
        const symbol = state?.[where][key];
        if (!state || !symbol) return undefined;
        const { [key]: _taken, ...rest } = state[where];
        state[where] = rest;
        requirePlayer(game, playerId).glyphs.push(symbol);
        return `gagne le jeton Glyphe ${symbol}`;
    }

    /**
     * Jeton Glyphe d'un emplacement de la piste des Glyphides (bas ou infini, selon la couleur) ; celui de l'emplacement
     * infini est aussitôt remplacé par le jeton du dessus de la pile (vide si la pile l'est). Modifie la partie reçue.
     */
    /**
     * Amibe : organites gagnés (bonus) puis mutation de ceux-ci. Modifie la partie reçue (copie de l'opération appelante) ;
     * rend les bonus et le message de l'historique (« les organites de la section rouge mutent »), ou aucun bonus si la
     * section est vide. `ids` : seulement ces organites (symbole d'une carte), sinon toute la section.
     */
    static takeSectionOrganelles(game: Game, color: LifeTraceType, ids?: string[]): { bonuses: Bonus[]; log: string } {
        const state = amoebaOf(game)?.amoeba;
        const taken = state ? sectionOrganelles(state, color).filter(o => !ids || ids.includes(o.organelle.id)) : [];
        if (!state || taken.length === 0) return { bonuses: [], log: `aucun organite dans la section ${amoebaSectionName(color)} de l'Amibe` };
        state.slots = mutateOrganelles(state.slots, taken.map(o => o.organelle.id));
        const what = taken.length > 1 ? `les organites de la section ${amoebaSectionName(color)} mutent` : `l'organite de la section ${amoebaSectionName(color)} mute`;
        return { bonuses: taken.map(o => o.organelle.bonus), log: `${what} (Amibe)` };
    }

    /**
     * Amibe (ET.74) : le joueur retire un de ses marqueurs des pistes de l'Amibe ; la case redevient libre et la trace ne
     * compte plus pour lui ; il gagne les bonus des organites de la section de la couleur du marqueur, qui mutent.
     * Modifie la partie reçue (copie de l'opération appelante) ; rend les bonus et le message, ou undefined si ce n'est pas
     * un de ses marqueurs des pistes de l'Amibe.
     */
    static removeAmoebaMarker(game: Game, playerId: string, traceId: string): { bonuses: Bonus[]; log: string } | undefined {
        const board = game.board.alienBoards.find(b => b.speciesId === AlienBoardType.AMIBE);
        const trace = board?.lifeTraces.find(t => t.id === traceId && t.playerId === playerId && t.location === LifeTraceLocation.SPECIES);
        if (!board || !trace) return undefined;
        board.lifeTraces = board.lifeTraces.filter(t => t.id !== traceId);
        const player = requirePlayer(game, playerId);
        const own = player.lifeTraces.findIndex(t => t.type === trace.type && t.location === LifeTraceLocation.SPECIES && t.slotIndex === trace.slotIndex);
        if (own !== -1) player.lifeTraces.splice(own, 1);
        const taken = this.takeSectionOrganelles(game, trace.type);
        return { bonuses: taken.bonuses, log: `retire son marqueur ${amoebaSectionName(trace.type)} de la piste de l'Amibe ; ${taken.log}` };
    }

    /** Marqueurs du joueur sur les pistes de l'Amibe (ET.74), dans l'ordre du plateau */
    static amoebaMarkers(game: Game, playerId: string) {
        const board = game.board.alienBoards.find(b => b.speciesId === AlienBoardType.AMIBE);
        return board ? board.lifeTraces.filter(t => t.playerId === playerId && t.location === LifeTraceLocation.SPECIES) : [];
    }

    static takeBoardGlyph(game: Game, playerId: string, color: LifeTraceType, infinite: boolean): string | undefined {
        // Piste des Glyphides : l'espèce est découverte, ses jetons sont posés
        const state = glyphState(game)!;
        const row = infinite ? state.onBoard.infinite : state.onBoard.bottom;
        const symbol = row[color];
        if (!symbol) return undefined;
        const next = infinite ? state.pile[0] : undefined;
        if (infinite) state.pile = state.pile.slice(1);
        const updatedRow = { ...row, [color]: next };
        state.onBoard = infinite ? { ...state.onBoard, infinite: updatedRow } : { ...state.onBoard, bottom: updatedRow };
        requirePlayer(game, playerId).glyphs.push(symbol);
        return `gagne le jeton Glyphe ${symbol}`;
    }

    /** Action gratuite : déchiffrer un jeton Glyphe sur un emplacement libre du plateau Traduction, et gagner sa ressource */
    static decipherGlyph(game: Game, playerId: string, symbol: GlyphSymbol, slotIndex: number): { updatedGame: Game; historyEntries: HistoryEntry[]; newPendingInteractions: InteractionState[]; error?: string } {
        const refusal = decipherRefusal(game, requirePlayer(game, playerId), symbol, slotIndex);
        if (refusal) return { updatedGame: game, historyEntries: [], newPendingInteractions: [], error: refusal };
        const updatedGame = cloneGame(game);
        const player = requirePlayer(updatedGame, playerId);
        player.glyphs.splice(player.glyphs.indexOf(symbol), 1);
        const state = glyphState(updatedGame)!;
        const reward = state.translation[slotIndex].reward;
        state.translation = state.translation.map((slot, i) => (i === slotIndex ? { ...slot, glyph: symbol } : slot));
        const sequenceId = `decipher-${uniqueId()}`;
        const res = ResourceSystem.processBonuses(reward, updatedGame, playerId, 'glyph', sequenceId);
        return {
            updatedGame: res.updatedGame,
            historyEntries: [{ message: `<strong>déchiffre</strong> le glyphe ${symbol}${res.logs.length ? ` et ${res.logs.join(', ')}` : ''}`, playerId, sequenceId }, ...res.historyEntries],
            newPendingInteractions: res.newPendingInteractions,
        };
    }

    private static spawnMascamites(game: Game): string[] {
        const logs: string[] = [];
        const species = game.species.find(s => s.name === AlienBoardType.MASCAMITES);
        if (species && species.specimen) {
            const tokens = [...species.specimen];
            const shuffledTokens = ResourceSystem.shuffle(tokens);
            const saturnTokens = shuffledTokens.splice(0, 3);
            const jupiterTokens = shuffledTokens.splice(0, 3);
            const boardToken = shuffledTokens[0];

            const saturn = game.board.planets.find(p => p.id === 'saturn');
            if (saturn) saturn.mascamiteTokens = saturnTokens;

            const jupiter = game.board.planets.find(p => p.id === 'jupiter');
            if (jupiter) jupiter.mascamiteTokens = jupiterTokens;

            // 7e spécimen : face visible sur la piste bleue (3e case) ; sa récompense est celle de la case
            if (boardToken) {
                species.fixedSlots = { ...species.fixedSlots, bluelifetrace: species.fixedSlots.bluelifetrace.map((slot, i) => (i === MASCAMITE_BOARD_SPECIMEN_SLOT ? boardToken.bonus : slot)) };
            }
            logs.push("Des spécimens Mascamites apparaissent sur Jupiter et Saturne.");
        }
        return logs;
    }

    private static spawnAnomalies(game: Game): string[] {
        const logs: string[] = [];
        if (!game.board.solarSystem.extraCelestialObjects) {
            game.board.solarSystem.extraCelestialObjects = [];
        }

        const species = game.species.find(s => s.name === AlienBoardType.ANOMALIES);
        const tokens = species?.anomalie;

        if (tokens) {
            const shuffledTokens = ResourceSystem.shuffle(tokens);
            const solarSystem = game.board.solarSystem;
            const earthPos = getObjectPosition('earth', solarSystem.rotationAngleLevel1, solarSystem.rotationAngleLevel2, solarSystem.rotationAngleLevel3, solarSystem.extraCelestialObjects);

            if (earthPos) {
                const earthSector = earthPos.absoluteSector;
                const sectors = [
                    earthSector,
                    ((earthSector - 1 - 3 + 8) % 8) + 1,
                    ((earthSector - 1 + 3) % 8) + 1
                ];

                shuffledTokens.forEach((token, index) => {
                    const side = random() < 0.5 ? 'head' : 'tail';
                    const bonus = side === 'head' ? token.head : token.tail;
                    const sector = sectors[index] as SectorNumber;

                    game.board.solarSystem.extraCelestialObjects!.push({
                        id: `anomaly-${token.color}-${uniqueId()}-${index}`,
                        type: 'anomaly',
                        name: `Anomalie ${token.color}`,
                        position: { disk: 'D', sector: sector, x: 0, y: 0 },
                        level: 0,
                        anomalyData: { color: token.color, side, bonus }
                    });
                });
                logs.push("Des anomalies apparaissent en périphérie du système solaire !");
            }
        }
        return logs;
    }

    /** Place un palier de message Centaurien à +15 PV : message de l'espèce, ou réception d'une carte Centaurien */
    static addCentaurienMarker(player: Player, card?: Card): void {
        if (!player.centaurienMilestones) player.centaurienMilestones = [];
        player.centaurienMilestones.push({
            id: `centaurien-${player.id}-${player.centaurienMilestones.length}-${uniqueId()}`,
            score: player.score + 15,
            cardId: card?.id,
            cardName: card?.name,
        });
    }

    /** Premier palier Centaurien atteint et pas encore résolu */
    static reachedCentaurienMarker(player: Player): CentaurienMarker | undefined {
        return [...player.centaurienMilestones].sort((a, b) => a.score - b.score).find(m => !m.resolved && player.score >= m.score);
    }

    /**
     * Message de l'espèce décodé : le joueur choisit une tuile Message encore disponible.
     * La tuile retient qui l'a choisie, et le palier garde la récompense obtenue (affichée sur la piste de score).
     */
    static claimCentaurienReward(game: Game, playerId: string, tokenIndex: number, markerId?: string): { updatedGame: Game, historyEntries: HistoryEntry[], newPendingInteractions: InteractionState[] } {
        const updatedGame = cloneGame(game);
        const player = updatedGame.players.find(p => p.id === playerId);
        const species = updatedGame.species.find(s => s.name === AlienBoardType.CENTAURIENS);
        const token = species?.message?.[tokenIndex];
        if (!player || !token || !token.isAvailable) {
            return { updatedGame: game, historyEntries: [], newPendingInteractions: [] };
        }

        token.isAvailable = false;
        token.claimedBy = playerId;
        const label = ResourceSystem.formatBonus(token.bonus).join(', ');
        const marker = markerId
            ? player.centaurienMilestones.find(m => m.id === markerId)
            : this.reachedCentaurienMarker(player);
        if (marker) marker.resolved = `Message décodé : ${label}`;

        const sequenceId = `centaurien-${uniqueId()}`;
        const res = ResourceSystem.processBonuses(token.bonus, updatedGame, playerId, 'centaurien_message', sequenceId);
        // « choisit une tuile Message et gagne 2 PV » : le gain n'est écrit qu'une fois (la tuile n'est nommée que sans gain écrit)
        const choice = res.logs.length > 0 ? `une tuile Message et ${res.logs.join(', ')}` : `la tuile Message « ${label} »`;
        return {
            updatedGame: res.updatedGame,
            historyEntries: [{ message: `atteint son palier de message Centaurien, choisit ${choice}`, playerId, sequenceId }, ...res.historyEntries],
            newPendingInteractions: res.newPendingInteractions,
        };
    }

    /**
     * Réception d'une carte Centaurien (son palier est atteint) : la carte est glissée sous le plateau pour
     * augmenter les revenus (avec la ressource gagnée immédiatement, FAQ), ou sa récompense est appliquée.
     */
    static receiveCentaurienCard(game: Game, playerId: string, markerId: string): { updatedGame: Game, historyEntries: HistoryEntry[], newPendingInteractions: InteractionState[] } {
        let updatedGame = cloneGame(game);
        const player = updatedGame.players.find(p => p.id === playerId);
        const marker = player?.centaurienMilestones.find(m => m.id === markerId);
        if (!player || !marker) return { updatedGame: game, historyEntries: [], newPendingInteractions: [] };

        const card = player.playedCards.find(c => c.id === marker.cardId);
        const sequenceId = `centaurien-${uniqueId()}`;
        const cardName = marker.cardName || card?.name || 'carte Centaurien';
        if (!card) {
            marker.resolved = `Réception (« ${cardName} ») : carte absente`;
            return { updatedGame, historyEntries: [], newPendingInteractions: [] };
        }

        if (card.passiveEffects.some(e => e.type === 'RECEPTION_REVENUE')) {
            // La carte passe des cartes jouées aux cartes réservées : son revenu augmente et la ressource est gagnée
            player.playedCards = player.playedCards.filter(c => c.id !== card.id);
            player.cards.push(card);
            const reserved = CardSystem.reserveCards(updatedGame, playerId, [card.id], sequenceId);
            updatedGame = reserved.updatedGame;
            const label = ResourceSystem.formatResource(1, CardSystem.revenueResource(card.revenue));
            updatedGame.players.find(p => p.id === playerId)!.centaurienMilestones.find(m => m.id === markerId)!.resolved = `Réception (« ${cardName} ») : revenu augmenté de ${label}`;
            return {
                updatedGame,
                historyEntries: [{ message: `reçoit le message de la carte « ${cardName} » : augmente ses revenus de ${label} et gagne ${label}`, playerId, sequenceId }],
                newPendingInteractions: [],
            };
        }

        const reception = card.passiveEffects.find(e => e.type === 'RECEPTION');
        const bonus = reception ? CardSystem.parseRewards(String(reception.value).split(':')) : {};
        const label = ResourceSystem.formatBonus(bonus).join(', ') || 'aucun effet';
        marker.resolved = `Réception (« ${cardName} ») : ${label}`;
        // Sans revenu, la carte est défaussée une fois reçue (ce n'est pas une mission)
        player.playedCards = player.playedCards.filter(c => c.id !== card.id);
        updatedGame.decks.discardPile.push(card);
        const res = ResourceSystem.processBonuses(bonus, updatedGame, playerId, 'centaurien_reception', sequenceId);
        const gains = res.logs.length > 0 ? ` et ${res.logs.join(', ')}` : '';
        return {
            updatedGame: res.updatedGame,
            historyEntries: [{ message: `reçoit le message de la carte « ${cardName} »${gains}`, playerId, sequenceId }, ...res.historyEntries],
            newPendingInteractions: res.newPendingInteractions,
        };
    }
}
