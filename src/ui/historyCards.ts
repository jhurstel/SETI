/** Carte citée par l'historique (« joue "Nom" ») : retrouvée par son nom dans la partie, pour son infobulle (TS pur) */
import { Card, CardType, Game } from '../core/types';

export function findHistoryCard(game: Game, name: string): Card | undefined {
    if (!name) return undefined;
    const cleanName = name.trim();
    const searchIn = (list?: Card[]) => list?.find(c => c.name === cleanName);

    for (const p of game.players) {
        const c = searchIn(p.cards);
        if (c) return c;
        const cPlayed = searchIn(p.playedCards);
        if (cPlayed) return cPlayed;
        const cReserved = searchIn(p.reservedCards);
        if (cReserved) return cReserved;
        // Futurespan Institute : carte préparée, hors de la main
        const prepared = p.agency?.futurespan?.card;
        if (prepared?.name === cleanName) return prepared;
        // Arkhos : cartes Sécurité encore devant le joueur
        const cSecurity = searchIn(p.arkhosSecurity);
        if (cSecurity) return cSecurity;
        
        // Recherche dans les missions (reconstruction partielle de la carte)
        if (p.missions) {
            const mission = p.missions.find(m => m.name === cleanName);
            if (mission) {
                if (mission.originalCard) return mission.originalCard;
                return {
                    id: mission.cardId,
                    name: mission.name,
                    description: mission.description,
                    type: CardType.CONDITIONAL_MISSION,
                    cost: 0,
                } as Card;
            }
        }
    }
    const cRow = searchIn(game.decks.cardRow);
    if (cRow) return cRow;

    const cDeck = searchIn(game.decks.cards);
    if (cDeck) return cDeck;

    const cDiscard = searchIn(game.decks.discardPile);
    if (cDiscard) return cDiscard;

    if (game.decks.roundDecks) {
        for (const key in game.decks.roundDecks) {
            const cRound = searchIn(game.decks.roundDecks[key]);
            if (cRound) return cRound;
        }
    }

    if (game.species) {
        for (const s of game.species) {
            const cSpecies = searchIn(s.cards);
            if (cSpecies) return cSpecies;
        }
    }

    return undefined;
}
