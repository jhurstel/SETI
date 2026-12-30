import { DiskName, SectorNumber } from '../../core/types';
import { ProbeSystem } from '../../systems/ProbeSystem';
import { actingPlayer, confirmLostBonus, HandlerContext } from './handlerContext';

/** Gestes sur le système solaire et les planètes : orbite, atterrissage, sondes, spécimens */
export function planetHandlers(ctx: HandlerContext) {
  const { game, gameRef, interactionState, setActionFocus, showMessage, confirm, run, choose } = ctx;

  /** Orbite ou atterrissage : retrait (cartes 15, 84), placement bonus, ou action principale */
  const handlePlanetPlacement = (kind: 'orbit' | 'land', planetId: string, slotIndex?: number) => {
    if (!game) return;
    if (interactionState.type === (kind === 'orbit' ? 'REMOVING_ORBITER' : 'REMOVING_LANDER')) {
      choose({ kind: 'PLANET', planetId, slotIndex });
      return;
    }
    if (!ProbeSystem.findProbeAtPlanet(game, actingPlayer(game, interactionState).id, planetId)) return;

    const execute = async () => {
      const bonusPlacement = interactionState.type === (kind === 'orbit' ? 'ORBITING_PROBE' : 'LANDING_PROBE');
      const done = await (bonusPlacement
        ? choose({ kind: 'PLANET', planetId, slotIndex })
        : run(kind === 'orbit' ? { type: 'ORBIT', planetId } : { type: 'LAND', planetId, slotIndex }));
      if (done && !gameRef.current?.interaction) {
        showMessage(kind === 'orbit' ? 'Sonde mise en orbite' : 'Atterrissage réussi');
      }
    };

    // Avertissement si le bonus de l'emplacement serait perdu (atterrissage sans case choisie : celle que prendra la sonde)
    const bonus = ProbeSystem.getSlotBonus(game, planetId, kind, slotIndex);
    if (bonus && confirmLostBonus(ctx, bonus, execute)) return;
    execute();
  };
  const handleOrbit = (planetId: string, slotIndex?: number) => handlePlanetPlacement('orbit', planetId, slotIndex);
  const handleLand = (planetId: string, slotIndex?: number) => handlePlanetPlacement('land', planetId, slotIndex);

  const handlePlanetClick = (planetId: string) => {
    if (interactionState.type === 'REMOVING_ORBITER') handleOrbit(planetId);
    else if (interactionState.type === 'REMOVING_LANDER') handleLand(planetId);
    else if (planetId === 'earth') run({ type: 'LAUNCH_PROBE' });
  };

  const handleMascamiteClick = (planetId: string, tokenIndex: number) => {
    if (interactionState.type !== 'COLLECTING_SPECIMEN' && interactionState.type !== 'CONSULTING_SPECIMEN') return;
    choose({ kind: 'SPECIMEN', planetId, tokenIndex });
  };

  /** Déplacement d'une sonde case par case (déplacements gratuits d'abord, puis énergie), animé */
  const handleProbeMove = async (probeId: string, path: string[]) => {
    for (let i = 1; i < path.length; i++) {
      const cellKey = path[i];
      if (!(await run({ type: 'MOVE_PROBE', probeId, disk: cellKey[0] as DiskName, sector: parseInt(cellKey.substring(1)) as SectorNumber }))) break;
      // Carte 19 : le choix Média / déplacement interrompt le chemin
      if (gameRef.current?.interaction?.type === 'CHOOSING_MEDIA_OR_MOVE') {
        if (i < path.length - 1) showMessage("Déplacement interrompu. Choisissez un bonus.");
        return;
      }
      await new Promise(resolve => setTimeout(resolve, 300));
    }
    const moving = gameRef.current?.interaction;
    if (moving?.type === 'MOVING_PROBE') {
      showMessage(`${moving.count} déplacement${moving.count > 1 ? 's' : ''} gratuit${moving.count > 1 ? 's' : ''} : choisissez une sonde.`);
    }
  };

  const handleBackgroundClick = () => {
    setActionFocus(null);
    if (interactionState.type !== 'MOVING_PROBE') return;
    // Un clic à côté est vite arrivé (zoom, déplacement du plateau) : l'abandon se confirme
    const count = interactionState.count;
    confirm(`Abandonner ${count > 1 ? `vos ${count} déplacements gratuits` : 'votre déplacement gratuit'} ?`, () => { run({ type: 'SKIP' }); });
  };

  return {
    handleOrbit,
    handleLand,
    handlePlanetClick,
    handleMascamiteClick,
    handleProbeMove,
    handleBackgroundClick,
  };
}
