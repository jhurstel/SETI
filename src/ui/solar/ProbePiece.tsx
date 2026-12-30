import React from 'react';
import { Probe, ProbeState } from '../../core/types';
import { CapsuleSvg, ProbeSvg } from '../components/CelestialBodies';
import { calculateObjectPosition } from '../solarGeometry';
import { specimenRewardText } from './cellPieces';
import { PiecesSummary } from './pieces';
import { activePlayer, ownPieces, piecesWith, selectOwnPiece, SolarBoard } from './solarBoard';

/** Nombre pseudo-aléatoire stable (décalage des sondes d'une même case) */
const seededRandom = (seed: number) => {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
};

/** Toutes les sondes et capsules de la case, regroupées par joueur, puis l'action de la pièce survolée */
const ProbeTooltip: React.FC<{ board: SolarBoard; probe: Probe }> = ({ board: { game, viewerId }, probe }) => {
  const here = piecesWith(game, probe);
  const isCapsule = probe.state === ProbeState.CAPSULE;
  if (here.length > 1) {
    const isOwner = probe.ownerId === activePlayer(game).id;
    return (
      <>
        <div className="solar-tooltip-title">{here.length} pièces sur cette case</div>
        <PiecesSummary game={game} pieces={here} viewerId={viewerId} />
        {ownPieces(game, here).length > 0 && <div className="solar-probe-hint">Cliquer pour sélectionner votre {isOwner && isCapsule ? 'capsule' : 'sonde'}</div>}
      </>
    );
  }
  const specimenReward = probe.specimen ? specimenRewardText(probe.specimen.bonus, probe.ownerId === viewerId) : '';
  return (
    <>
      <div className="solar-tooltip-title">{game.players.find(p => p.id === probe.ownerId)?.name || 'Joueur inconnu'}</div>
      {isCapsule ? (
        <>
          <div className="solar-capsule-label">Capsule : spécimen Mascamite{specimenReward ? ` (${specimenReward})` : ''}</div>
          <div className="solar-probe-note">Déplacer la capsule (énergie ou déplacements) jusqu'à sa destination pour réclamer la mission</div>
        </>
      ) : (
        <div className="solar-probe-note">Déplacer la sonde</div>
      )}
    </>
  );
};

/** Sonde ou capsule Mascamite sur le plateau, à la couleur de son joueur */
export const ProbePiece: React.FC<{ board: SolarBoard; probe: Probe }> = ({ board, probe }) => {
  const { game, interactionState, selectedProbeId, setSelectedProbeId, setActiveTooltip } = board;
  const player = game.players.find(p => p.id === probe.ownerId);
  const color = player?.color || '#8888ff';
  const isRobot = player?.type === 'robot';
  const isSelected = selectedProbeId === probe.id;
  const isOwner = probe.ownerId === activePlayer(game).id;
  const { x, y } = calculateObjectPosition(probe.solarPosition.disk, probe.solarPosition.sector);

  // Décalage stable d'après l'identifiant de la sonde (+/- 2 %), pour éviter la superposition
  const seed = probe.id.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
  const offsetX = (seededRandom(seed) - 0.5) * 4;
  const offsetY = (seededRandom(seed + 42) - 0.5) * 4;

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!isRobot && isOwner) {
      setActiveTooltip(null);
      setSelectedProbeId(isSelected ? null : probe.id);
      return;
    }
    // Pièce d'un autre joueur (souvent posée par-dessus) : sélectionne celle du joueur sur la même case, s'il en a une
    selectOwnPiece(board, piecesWith(game, probe));
  };

  return (
    <div
      onClick={handleClick}
      onMouseEnter={(e) => setActiveTooltip({ content: <ProbeTooltip board={board} probe={probe} />, rect: e.currentTarget.getBoundingClientRect() })}
      onMouseLeave={() => setActiveTooltip(null)}
      className="seti-probe"
      style={{
        top: `calc(50% + ${y + offsetY}%)`,
        left: `calc(50% + ${x + offsetX}%)`,
        // Les pièces du joueur en cours passent au-dessus des autres (la sélectionnée en premier)
        zIndex: 150 + (isSelected ? 2 : isOwner && !isRobot ? 1 : 0),
        cursor: isRobot ? 'default' : 'pointer',
      }}
    >
      {/* Effet de surbrillance (pour action gratuite mouvement) */}
      {interactionState.type === 'MOVING_PROBE' && isOwner && <div className="seti-probe-highlight" />}
      {/* Ombre portée au sol */}
      <div className="seti-probe-shadow" />
      <div className="seti-probe-body" style={{ filter: isSelected ? 'drop-shadow(0 0 3px #00ff00)' : 'none' }}>
        {probe.state === ProbeState.CAPSULE ? <CapsuleSvg color={color} /> : <ProbeSvg color={color} />}
      </div>
    </div>
  );
};
