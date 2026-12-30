import React from 'react';
import { actionCost, hasTechAbility } from '../../core/agencyRules';
import { CelestialObject, LifeTraceType } from '../../core/types';
import { ProbeSystem } from '../../systems/ProbeSystem';
import { BonusIcons } from '../components/BonusIcons';
import { PiecesSummary } from './pieces';
import { findPlanet } from './planets';
import { PlanetWindow, PlanetWindowActions } from './PlanetWindow';
import { activePlayer, ownPieces, piecesOnObject, SolarBoard } from './solarBoard';

const subtitleStyle: React.CSSProperties = { fontSize: '0.8em', marginTop: '4px', color: '#aaa', fontStyle: 'italic', display: 'flex', alignItems: 'center', gap: '4px' };

/** « Visiter pour gagner [Média] » : symbole avec son infobulle */
const VisitMedia = () => <div style={subtitleStyle}>Visiter pour gagner <BonusIcons bonus={{ media: 1 }} size={14} tooltips /></div>;

const Titled: React.FC<React.PropsWithChildren<{ obj: CelestialObject }>> = ({ obj, children }) => <><div className="solar-tooltip-title">{obj.name}</div>{children}</>;

const ANOMALY_TRACKS: Partial<Record<LifeTraceType, { color: string; word: string }>> = {
  [LifeTraceType.YELLOW]: { color: '#ffd700', word: 'jaune' },
  [LifeTraceType.RED]: { color: '#ff6b6b', word: 'rouge' },
};

/** Terre : pièces posées dessus, puis lancement possible (avec son coût) ou raison de son impossibilité */
const EarthTooltip: React.FC<{ board: SolarBoard; obj: CelestialObject }> = ({ board: { game, viewerId }, obj }) => {
  const player = activePlayer(game);
  const isRobot = player.type === 'robot';
  const check = ProbeSystem.canLaunchProbe(game, player.id);
  const { credits } = actionCost(game, player, 'launch');
  const pieces = piecesOnObject(game, obj);
  const ownHere = ownPieces(game, pieces).length > 0;
  const canAct = !player.hasPerformedMainAction && !isRobot;

  let text = 'Lancer une sonde';
  if (!canAct) text = isRobot ? 'Tour du robot' : 'Action principale déjà effectuée';
  // Crédits insuffisants : le coût suffit comme raison ; sinon la raison du moteur (limite de sondes…)
  else if (!check.canLaunch) text = player.credits < credits ? `Nécessite ${credits} crédits` : check.reason || 'Impossible';
  return (
    <Titled obj={obj}>
      <PiecesSummary game={game} pieces={pieces} viewerId={viewerId} />
      {/* Lancement possible : son coût, en symboles, entre le titre et le message */}
      {!ownHere && check.canLaunch && canAct && (
        <div className="solar-tooltip-cost-line">Coût :<span className="solar-tooltip-cost"><BonusIcons bonus={{ credits }} size={14} /></span></div>
      )}
      <div style={{ fontSize: '0.8em', marginTop: '4px', color: ownHere || (check.canLaunch && canAct) ? '#4a9eff' : '#ff6b6b', fontStyle: 'italic' }}>
        {ownHere ? "Cliquer pour sélectionner votre sonde (lancer : bouton de l'action)" : text}
      </div>
    </Titled>
  );
};

/** Sa règle en une ligne, en italique comme les autres objets : une rotation qui amène la Terre dans son secteur la déclenche */
const AnomalyTooltip: React.FC<{ obj: CelestialObject }> = ({ obj }) => {
  const { color, word } = (obj.anomalyData && ANOMALY_TRACKS[obj.anomalyData.color]) ?? { color: '#4a9eff', word: 'bleue' };
  return (
    <div>
      <div style={{ fontWeight: 'bold', color }}>{obj.name}</div>
      <div className="solar-tooltip-anomaly-rule" style={subtitleStyle}>
        Terre alignée : le 1er de la piste <span style={{ color }}>{word}</span> gagne {obj.anomalyData ? <BonusIcons bonus={obj.anomalyData.bonus} tooltips /> : 'Inconnu'}
      </div>
    </div>
  );
};

/** Infobulle d'un objet du plateau : fenêtre d'une planète, ou nom et règle de l'objet */
export const ObjectTooltip: React.FC<{ board: SolarBoard; obj: CelestialObject; actions: PlanetWindowActions }> = ({ board, obj, actions }) => {
  // Oumuamua a des emplacements comme une planète
  const planet = obj.type === 'planet' || obj.id === 'oumuamua' ? findPlanet(board.game, obj.id) : undefined;
  if (planet) return <PlanetWindow board={board} planet={planet} actions={actions} subtitle={<VisitMedia />} />;
  if (obj.id === 'earth') return <EarthTooltip board={board} obj={obj} />;
  if (obj.type === 'anomaly') return <AnomalyTooltip obj={obj} />;
  if (obj.type !== 'asteroid' || hasTechAbility(activePlayer(board.game), 'exploration-2')) return <Titled obj={obj}><VisitMedia /></Titled>;
  return <Titled obj={obj}><div style={subtitleStyle}>Quitter nécessite <BonusIcons bonus={{ movements: 1 }} size={14} tooltips /> supplémentaire</div></Titled>;
};
