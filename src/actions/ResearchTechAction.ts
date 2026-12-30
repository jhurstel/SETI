import { BaseAction } from './Action';
import { Game, ActionType, ValidationResult } from '../core/types';
import { actionCost } from '../core/agencyRules';
import { AgencySystem } from '../systems/AgencySystem';
import { performRotation } from '../systems/RotationSystem';
import { ResourceSystem } from '../systems/ResourceSystem';
import { TechnologySystem } from '../systems/TechnologySystem';
import { cloneGame } from '../core/cloneGame';
import { uniqueId } from '../core/ids';

export class ResearchTechAction extends BaseAction {
    constructor(playerId: string, public techId?: string, public xenolab: boolean = false) {
        super(playerId, ActionType.RESEARCH_TECH);
    }

    validate(game: Game): ValidationResult {
        const check = TechnologySystem.canResearchTech(game, this.playerId, this.xenolab);
        if (!check.canResearch) {
            return { valid: false, errors: [{ code: 'CANNOT_RESEARCH', message: check.reason }], warnings: [] };
        }

        return { valid: true, errors: [], warnings: [] };
    }

    execute(game: Game): Game {
        const updatedGame = cloneGame(game);
        const player = updatedGame.players.find(p => p.id === this.playerId)!;
        const sequenceId = `tech-${uniqueId()}`;

        // Payer le coût
        const media = actionCost(updatedGame, player, 'research', this.xenolab).media;
        player.mediaCoverage -= media;
        if (this.xenolab) AgencySystem.flipXenolabTile(player, 'research');
        const message = `paye ${ResourceSystem.formatResource(media, 'MEDIA')}${this.xenolab ? ' (tuile Xenolab)' : ''} pour <strong>Rechercher une technologie</strong>`
        this.historyEntries.push({ message, playerId: this.playerId, sequenceId });

        // Faire tourner le systeme solaire
        const result = performRotation(updatedGame);
        result.logs.forEach(log => this.historyEntries.push({ message: log, playerId: this.playerId, sequenceId }));
        result.pushes.forEach(push => this.historyEntries.push({ ...push, sequenceId }));

        this.newPendingInteractions.push({ type: 'ACQUIRING_TECH', sequenceId }, ...result.interactions)
        return result.updatedGame;
    }
}
