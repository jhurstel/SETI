import { BaseAction } from './Action';
import { Game, ActionType, ValidationResult } from '../core/types';
import { ScanSystem } from '../systems/ScanSystem';

export class ScanSectorAction extends BaseAction {
    constructor(playerId: string, public sectorId?: string, public xenolab: boolean = false) {
        super(playerId, ActionType.SCAN_SECTOR);
    }

    validate(game: Game): ValidationResult {
        const check = ScanSystem.canScanSector(game, this.playerId, true, this.xenolab);
        if (!check.canScan) {
            return { valid: false, errors: [{ code: 'CANNOT_SCAN', message: check.reason }], warnings: [] };
        }
        return { valid: true, errors: [], warnings: [] };
    }

    execute(game: Game): Game {
        const result = ScanSystem.performScanAction(game, false, undefined, this.sectorId, this.xenolab);
        this.historyEntries = result.historyEntries;
        this.newPendingInteractions = result.newPendingInteractions;
        return result.updatedGame;
    }
}
