import { XenolabTile } from '../../core/types';
import { Command } from '../../session/commands';

/** Commande de chaque tuile Xenolab (action principale au coût réduit), jouée depuis l'hexagone de l'action */
export const XENOLAB_COMMANDS: Record<XenolabTile, Command> = {
  launch: { type: 'LAUNCH_PROBE', xenolab: true },
  scan: { type: 'SCAN', xenolab: true },
  research: { type: 'RESEARCH_TECH', xenolab: true },
};
