import { BaseAction } from './Action';
import { AgencySystem } from '../systems/AgencySystem';
import { ResourceSystem } from '../systems/ResourceSystem';
import { cloneGame } from '../core/cloneGame';
import { requirePlayer } from '../core/players';
import { Game, ActionType, ValidationResult, CostType } from '../core/types';
import { CardSystem } from '../systems/CardSystem';

export class PlayCardAction extends BaseAction {
    /** `free` : carte préparée par Futurespan (extension), jouée sans payer son coût */
    constructor(playerId: string, public cardId: string, public free: boolean = false) {
        super(playerId, ActionType.PLAY_CARD);
    }

    validate(game: Game): ValidationResult {
        const player = game.players.find(p => p.id === this.playerId);
        const card = player?.cards.find(c => c.id === this.cardId);

        if (!player || !card) {
            return { valid: false, errors: [{ code: 'CARD_NOT_FOUND', message: 'Carte non trouvée' }], warnings: [] };
        }

        // Coût en énergie (cartes Centauriens…) ou en crédits : même vérification que CardSystem.canPlayCard
        if (this.free) {
            return { valid: true, errors: [], warnings: [] };
        } else if (card.costType === CostType.ENERGY) {
            if (player.energy < card.cost) {
                return { valid: false, errors: [{ code: 'INSUFFICIENT_ENERGY', message: `Nécessite ${card.cost} énergie${card.cost > 1 ? 's' : ''}` }], warnings: [] };
            }
        } else if (player.credits < card.cost) {
            return { valid: false, errors: [{ code: 'INSUFFICIENT_CREDITS', message: `Nécessite ${card.cost} crédit${card.cost > 1 ? 's' : ''}` }], warnings: [] };
        }
        return { valid: true, errors: [], warnings: [] };
    }

    execute(game: Game): Game {
        const card = requirePlayer(game, this.playerId).cards.find(c => c.id === this.cardId)!;
        const result = CardSystem.playCard(game, this.playerId, this.cardId, this.free);
        this.historyEntries = result.historyEntries;
        this.newPendingInteractions = result.newPendingInteractions;
        // Agence (extension) : carte jouée en action principale
        const updatedGame = cloneGame(result.updatedGame);
        const agencyGain = AgencySystem.onPlayCard(updatedGame, requirePlayer(updatedGame, this.playerId), card);
        const sequenceId = this.historyEntries[0]?.sequenceId;
        if (agencyGain.triggered) this.historyEntries.push({ message: "déclenche une mission d'agence à recouvrir", playerId: this.playerId, sequenceId });
        if (agencyGain.texts.length === 0) return updatedGame;
        const res = ResourceSystem.processBonuses(agencyGain.bonus, updatedGame, this.playerId, 'agency', sequenceId ?? '');
        this.historyEntries.push({ message: `${res.logs.join(', ')} (${agencyGain.texts.join(', ')})`, playerId: this.playerId, sequenceId });
        this.newPendingInteractions.push(...res.newPendingInteractions);
        return res.updatedGame;
    }
}
