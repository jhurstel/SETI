import { Game, ActionType, ValidationResult } from '../core/types';
import { BaseAction } from './Action';
import { ProbeSystem } from '../systems/ProbeSystem';

export class LaunchProbeAction extends BaseAction {
  constructor(playerId: string, public xenolab: boolean = false) {
    super(playerId, ActionType.LAUNCH_PROBE);
  }

  validate(game: Game): ValidationResult {
    const check = ProbeSystem.canLaunchProbe(game, this.playerId, true, false, this.xenolab);
    if (!check.canLaunch) return { valid: false, errors: [{ code: 'CANNOT_LAUNCH', message: check.reason }], warnings: [] };
    return { valid: true, errors: [], warnings: [] };
  }

  execute(game: Game): Game {
    const result = ProbeSystem.launchProbe(game, this.playerId, false, false, this.xenolab);
    this.historyEntries = result.historyEntries;
    this.newPendingInteractions = result.newPendingInteractions;
    return result.updatedGame;
  }
}
