import React from 'react';
import { TimelineRound, TimelineTurn } from '../../core/historyTimeline';
import { revealText } from '../../core/historyText';
import { ActionType } from '../../core/types';
import { ActionHexIcon, ActionIconKind } from './GameIcons';
import { HoverTooltip } from './HoverTooltip';
import './HistoryProgressBar.css';

interface Props {
  rounds: TimelineRound[];
  maxRounds: number;
  players: { id: string; name: string; color: string }[];
  /** Clic sur un tour ou une manche : indice de l'entrée de l'historique (séparateur du tour ou de la manche). Absent : non cliquable */
  onSelect?: (entryIndex: number) => void;
  /** Infobulle de chaque trait (manche, action principale du tour) ; absente sur la carte « Continuer » de l'accueil */
  tooltips?: boolean;
  /** Barre fine sur une ligne (accueil) ; sinon une ligne par manche (fin de partie) */
  compact?: boolean;
}

/** Message d'action lisible dans une infobulle (passages privés du jeu local, balises retirées) */
const actionText = (message: string) => revealText(message).replace(/<\/?strong>/g, '');

/** Hexagone de chaque action principale */
const ACTION_KINDS: Partial<Record<ActionType, ActionIconKind>> = {
  [ActionType.LAUNCH_PROBE]: 'launch', [ActionType.ORBIT]: 'orbit', [ActionType.LAND]: 'land', [ActionType.SCAN_SECTOR]: 'scan',
  [ActionType.ANALYZE_DATA]: 'analyze', [ActionType.PLAY_CARD]: 'card', [ActionType.RESEARCH_TECH]: 'research', [ActionType.PASS]: 'pass',
};

/** Action principale du tour en quelques mots, avec sa cible (planète, carte, secteur, technologie) */
const actionPhrase = (turn: TimelineTurn): string | undefined => {
  const target = turn.target && actionText(turn.target);
  switch (turn.actionType) {
    case ActionType.LAUNCH_PROBE: return 'lance une sonde';
    case ActionType.ORBIT: return target ? `met une sonde en orbite autour de ${target}` : 'met une sonde en orbite';
    case ActionType.LAND: return target ? `pose une sonde sur ${target}` : 'pose une sonde';
    case ActionType.SCAN_SECTOR: return target ? `scanne le secteur ${target}` : 'scanne un secteur';
    case ActionType.ANALYZE_DATA: return 'analyse ses données';
    case ActionType.PLAY_CARD: return target ? `joue la carte « ${target} »` : 'joue une carte';
    case ActionType.RESEARCH_TECH: return target ? `recherche la technologie ${target}` : 'recherche une technologie';
    case ActionType.PASS: return 'passe';
    // Sauvegarde d'avant le type des actions : le message du moteur
    default: return turn.action && `: ${actionText(turn.action)}`;
  }
};

/**
 * Résumé de la partie : un trait plein de la couleur du joueur par tour, tous de même longueur.
 * Compact (accueil) : une barre, un trait gris au début de chaque manche ; la manche en cours et les manches
 * à venir gardent la place des tours attendus (estimés d'après les manches terminées) : la barre montre où en est la partie.
 * Sinon (fin de partie) : une ligne par manche, les tours alignés en colonnes.
 */
export const HistoryProgressBar: React.FC<Props> = ({ rounds, maxRounds, players, onSelect, compact, tooltips = true }) => {
  const finished = rounds.filter(r => r.complete && r.turns.length > 0);
  const expectedTurns = finished.length > 0 ? finished.reduce((sum, r) => sum + r.turns.length, 0) / finished.length : players.length * 4;

  // « Chouchou met une sonde en orbite autour de Mars » ; tour sans action principale : le nom seul
  const turnTooltip = (turn: TimelineTurn) => {
    const player = players.find(p => p.id === turn.playerId);
    const phrase = actionPhrase(turn);
    return (
      <span>
        <strong style={{ color: player?.color }}>{player?.name ?? 'Joueur'}</strong>
        {phrase ? `${phrase.startsWith(':') ? '' : ' '}${phrase}` : ''}
      </span>
    );
  };
  const colorOf = (playerId: string) => players.find(p => p.id === playerId)?.color ?? '#888';
  // Case du tour, à la couleur du joueur ; en fin de partie, l'hexagone de l'action principale dedans
  const hit = (entryIndex: number, color: string | undefined, label?: string, kind?: ActionIconKind) => {
    const box = <span style={{ background: color }}>{kind && <ActionHexIcon kind={kind} size={15} />}</span>;
    return onSelect
      ? <button type="button" className="seti-progress-hit" onClick={e => { e.stopPropagation(); onSelect(entryIndex); }} aria-label={label}>{box}</button>
      : <span className="seti-progress-hit">{box}</span>;
  };

  if (!compact) {
    const roundCount = Math.max(maxRounds, rounds.length, 1);
    const columns = Math.max(players.length, ...rounds.map(r => r.turns.length));
    return (
      <div className="seti-progress-rounds">
        {Array.from({ length: roundCount }, (_, r) => {
          const round = rounds[r];
          return (
            <div key={r} className={`seti-progress-round ${round ? '' : 'future'}`}>
              {/* Numéro de la manche dans une pastille, comme sur le plateau des objectifs */}
              {round && onSelect
                ? <button type="button" className="seti-progress-round-label" aria-label={`Manche ${round?.round ?? r + 1}`} onClick={e => { e.stopPropagation(); onSelect(round.entryIndex); }}><span className="seti-progress-round-pill">{round?.round ?? r + 1}</span></button>
                : <span className="seti-progress-round-label" aria-label={`Manche ${round?.round ?? r + 1}`}><span className="seti-progress-round-pill">{round?.round ?? r + 1}</span></span>}
              <div className="seti-progress-round-turns" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 64px))` }}>
                {round?.turns.map(turn => (
                  <HoverTooltip key={turn.entryIndex} content={turnTooltip(turn)} className="seti-progress-chip">
                    {hit(turn.entryIndex, colorOf(turn.playerId), undefined, turn.actionType && ACTION_KINDS[turn.actionType])}
                  </HoverTooltip>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  // Nombre de tours de chaque manche (attendus pour la manche en cours et celles à venir) : même largeur pour chaque tour
  const roundSlots = rounds.map(round => round.complete ? round.turns.length : Math.max(round.turns.length, Math.round(expectedTurns)));
  const futureSlots = Math.max(0, maxRounds - rounds.length) * Math.round(expectedTurns);
  const totalSlots = roundSlots.reduce((sum, n) => sum + n, 0) + futureSlots;
  const turnWidth = totalSlots > 0 ? 100 / totalSlots : 0;
  const starts = roundSlots.map((_, r) => roundSlots.slice(0, r).reduce((sum, n) => sum + n, 0));

  const mark = (key: string, left: number, width: number, className: string, color: string | undefined, tooltip: React.ReactNode, entryIndex: number) => (tooltips
    ? (
      <HoverTooltip key={key} content={tooltip} className={`seti-progress-mark ${className}`} style={{ left: `${left}%`, width: `${width}%` }}>
        {hit(entryIndex, color, typeof tooltip === 'string' ? tooltip : undefined)}
      </HoverTooltip>
    )
    : (
      <span key={key} className={`seti-progress-mark ${className}`} style={{ left: `${left}%`, width: `${width}%` }}>
        {hit(entryIndex, color, typeof tooltip === 'string' ? tooltip : undefined)}
      </span>
    ));

  return (
    <div className="seti-progress-bar compact">
      {rounds.map((round, r) => {
        const start = starts[r] * turnWidth;
        return (
          <React.Fragment key={round.entryIndex}>
            {mark(`round-${round.entryIndex}`, start, 0, 'round', undefined, `Manche ${round.round}`, round.entryIndex)}
            {round.turns.map((turn, t) => mark(`turn-${turn.entryIndex}`, start + t * turnWidth, turnWidth, 'turn', colorOf(turn.playerId), turnTooltip(turn), turn.entryIndex))}
          </React.Fragment>
        );
      })}
    </div>
  );
};
