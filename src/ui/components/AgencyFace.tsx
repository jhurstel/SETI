import React from 'react';
import { Agency, AgencyEffect, Bonus, LifeTraceType, QuickStartCard, RevenueType, SectorType, TechnologyCategory } from '../../core/types';
import { BonusIcons } from './BonusIcons';
import { MissionCircleState, MissionPanelView, RichText } from './CardFace';
import { agencyMissionPanel } from './agencyFaceModel';
import { revenueBonus } from './cardBonus';
import { ActionHexIcon, LifeTraceIcon, MissionCompleteIcon, ResourceIcon, SignalGainIcon } from './GameIcons';
import { OrbiterIcon, ProbeLimitIcon, TechCategoryIcon } from './ObjectiveSymbol';
import { LIFE_TRACE_COLORS } from '../styles/lifeTraceColors';
import './CardFace.css';
import './AgencyFace.css';

/** Couleur de bandeau de chaque agence (d'après les cartes du livret), par numéro */
const AGENCY_COLORS: Record<number, string> = {
  1: '#e8731c', 2: '#c62f35', 3: '#5d6b5f', 4: '#b1185f', 5: '#1f7fb6', 6: '#4a5a6a',
  7: '#5b3f9e', 8: '#2e8a8a', 9: '#2b4f8c', 10: '#d39b1e', 11: '#1d7a52',
};

/** Jeton Futurespan : disque doré et sablier */
export const FuturespanTokenIcon: React.FC<{ size?: number }> = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 40 40" className="icon-block" aria-label="Jeton Futurespan">
    <circle cx={20} cy={20} r={18} fill="#d39b1e" stroke="#7a5608" strokeWidth={2} />
    <path d="M13 10 H27 M13 30 H27 M14 10 C14 18 26 22 26 30 M26 10 C26 18 14 22 14 30" fill="none" stroke="#fff" strokeWidth={2.4} strokeLinecap="round" />
  </svg>
);

/** Symbole ajouté (« + ») ou deux-points entre une condition et son gain */
const Sep: React.FC<{ text: string }> = ({ text }) => <span className="seti-agency-sep">{text}</span>;

/** Symbole d'une capacité passive, à gauche de son texte (null : la capacité n'a pas de symbole à part) */
const PassiveSymbol: React.FC<{ effect: AgencyEffect }> = ({ effect }) => {
  const size = 22;
  switch (effect.type) {
    case 'PROBE_LIMIT':
      return <><Sep text="+" /><ProbeLimitIcon size={size} /></>;
    case 'RESEARCH_MEDIA_COST':
      return <span className="seti-agency-stack"><ActionHexIcon kind="research" size={size + 4} /><ResourceIcon kind="media" amount={Number(effect.params[0])} size={size - 4} /></span>;
    case 'ANALYZE_NO_ENERGY':
      return <span className="seti-agency-stack"><ActionHexIcon kind="analyze" size={size + 4} /><ResourceIcon kind="energy" amount={0} size={size - 4} /></span>;
    case 'ON_RESEARCH': {
      const [category, resource, value] = effect.params;
      const categories: Record<string, TechnologyCategory> = { exploration: TechnologyCategory.EXPLORATION, observation: TechnologyCategory.OBSERVATION, computing: TechnologyCategory.COMPUTING };
      const kinds: Record<string, 'media' | 'credit' | 'energy' | 'data' | 'card'> = { media: 'media', credit: 'credit', energy: 'energy', data: 'data', card: 'card' };
      return <><TechCategoryIcon category={categories[category]} size={size} /><Sep text=":" /><ResourceIcon kind={kinds[resource]} amount={Number(value)} size={size} /></>;
    }
    case 'ON_LAUNCH_SIGNAL':
      return <><ActionHexIcon kind="launch" size={size} /><Sep text=":" /><SignalGainIcon size={size - 2} /></>;
    case 'ON_PLAY_MISSION_MEDIA':
      return <><MissionCompleteIcon size={size} /><Sep text=":" /><ResourceIcon kind="media" amount={Number(effect.params[0])} size={size} /></>;
    case 'XENOLAB_TILES':
      return <span className="seti-agency-row-icons"><ActionHexIcon kind="launch" size={18} /><ActionHexIcon kind="scan" size={18} /><ActionHexIcon kind="research" size={18} /></span>;
    case 'FUTURESPAN_TOKEN':
      return <FuturespanTokenIcon size={size} />;
    default:
      return null;
  }
};

/**
 * Face d'une agence (extension), de taille fixe : bandeau au nom et à la couleur de l'agence, ressources de départ et
 * réservations sur une ligne, revenus, capacité passive (symbole et texte, ou mission déclenchable), action gratuite une fois
 * par manche (marquée utilisée, cliquable si `onAction`). `children` : éléments du plateau du joueur, sous la face.
 */
export const AgencyFace: React.FC<{
  agency: Agency;
  /** Plateau du joueur : sans la phrase d'ambiance */
  compact?: boolean;
  /** Action gratuite déjà utilisée cette manche */
  actionUsed?: boolean;
  /** Action gratuite déclenchable (plateau du joueur) ; absente : face seule */
  onAction?: () => void;
  /** Raison d'une action gratuite impossible (grisée) */
  actionDisabledReason?: string;
  /** État des emplacements Récompense (mission de l'agence), dans l'ordre de la face */
  slotStates?: MissionCircleState[];
  children?: React.ReactNode;
}> = ({ agency, compact = false, actionUsed = false, onAction, actionDisabledReason, slotStates, children }) => {
  const mission = agencyMissionPanel(agency);
  const symbols = agency.passive.map((effect, i) => <PassiveSymbol key={i} effect={effect} />).filter((_, i) => agency.passive[i].type !== 'START_MISSION_OBJECTIVE');
  const futurespan = agency.passive.some(effect => effect.type === 'FUTURESPAN_TOKEN');
  const start: Bonus = { ...agency.start, ...(agency.reservations > 0 ? { revenue: agency.reservations } : {}) };
  // Texte long : police plus petite pour tenir dans la case fixe
  const sizeClass = (text: string) => (text.length > 250 ? ' xs' : text.length > 160 ? ' s' : text.length > 100 ? ' m' : '');
  return (
    <div className={`seti-agency-face ${compact ? 'compact' : ''}`} style={{ '--agency-color': AGENCY_COLORS[agency.number] ?? '#3a4a5a' } as React.CSSProperties}>
      <div className="seti-agency-card">
        <div className="seti-agency-header">
          <span className="seti-agency-name">{agency.name}</span>
          <span className="seti-agency-number">{agency.number}</span>
        </div>
        {!compact && <div className="seti-agency-flavor">{agency.flavor}</div>}
        <div className="seti-agency-row">
          <span className="seti-agency-label">Départ</span>
          <span className="seti-agency-icons">
            {futurespan && <FuturespanTokenIcon size={16} />}
            <BonusIcons bonus={start} size={16} empty={null} />
          </span>
        </div>
        <div className="seti-agency-row">
          <span className="seti-agency-label">Revenus</span>
          <span className="seti-agency-icons"><BonusIcons bonus={agency.revenue} size={16} empty={null} /></span>
        </div>
        <div className="seti-agency-passive">
          {mission ? (
            <div className="card-face large seti-agency-mission"><MissionPanelView mission={mission} size={16} states={slotStates} /></div>
          ) : agency.passiveText ? (
            <>
              {symbols.length > 0 && <span className="seti-agency-passive-symbol">{symbols}</span>}
              <RichText text={agency.passiveText} size={13} className={`seti-agency-text${sizeClass(agency.passiveText)}`} />
            </>
          ) : <span className="seti-agency-none">—</span>}
        </div>
        {agency.action ? (
          <button type="button"
            className={`seti-agency-action ${actionUsed ? 'used' : ''} ${onAction ? 'clickable' : ''}`}
            disabled={!onAction || actionUsed || !!actionDisabledReason}
            onClick={onAction}
            aria-label={`Action gratuite de ${agency.name}`}
          >
            <span className="seti-agency-action-badge">{actionUsed ? '✓' : '1×'}</span>
            <span className="seti-agency-action-body">
              <RichText text={agency.actionText} size={13} className={`seti-agency-text${sizeClass(agency.actionText)}`} />
              {actionDisabledReason && !actionUsed && onAction && <span className="seti-agency-action-reason">{actionDisabledReason}</span>}
            </span>
          </button>
        ) : (
          <div className="seti-agency-action">
            <span className="seti-agency-action-badge"><ActionHexIcon kind="launch" size={14} /></span>
            <RichText text={agency.actionText} size={13} className={`seti-agency-text${sizeClass(agency.actionText)}`} />
          </div>
        )}
      </div>
      {children}
    </div>
  );
};

/** Couleur du signal de chaque étoile (secteur du plateau, engine/Board.ts) et nom court */
const STAR_SIGNALS: Partial<Record<SectorType, { color: string; name: string }>> = {
  [SectorType.KEPLER]: { color: LIFE_TRACE_COLORS.yellow, name: 'Kepler-22' },
  [SectorType.VIRGINIS]: { color: LIFE_TRACE_COLORS.yellow, name: '61 Virginis' },
  [SectorType.PROXIMA]: { color: LIFE_TRACE_COLORS.red, name: 'Proxima du Centaure' },
  [SectorType.BARNARD]: { color: LIFE_TRACE_COLORS.red, name: 'Étoile de Barnard' },
  [SectorType.SIRIUS]: { color: LIFE_TRACE_COLORS.blue, name: 'Sirius A' },
  [SectorType.PROCYON]: { color: LIFE_TRACE_COLORS.blue, name: 'Procyon' },
  [SectorType.VEGA]: { color: '#2b2b2b', name: 'Véga' },
  [SectorType.PICTORIS]: { color: '#2b2b2b', name: 'Beta Pictoris' },
};

/** Classe du liseré du revenu (CardFace.css) */
const REVENUE_CLASS: Partial<Record<RevenueType, string>> = {
  [RevenueType.CREDIT]: 'credit', [RevenueType.ENERGY]: 'energy', [RevenueType.CARD]: 'card', [RevenueType.DATA]: 'data', [RevenueType.MEDIA]: 'media',
};

/**
 * Bonus de l'emplacement Découverte du plateau Alien de droite (engine/Board.ts, `firstBonus` du 2e plateau) : gagné par la trace
 * de vie d'une carte Démarrage rapide (Q.14, Q.15)
 */
const RIGHT_DISCOVERY_BONUS: Bonus = { pv: 3, media: 1 };

/** Nom des planètes des orbiteurs de départ */
const PLANET_NAMES: Record<string, string> = {
  mercury: 'Mercure', venus: 'Vénus', mars: 'Mars', jupiter: 'Jupiter', saturn: 'Saturne', uranus: 'Uranus', neptune: 'Neptune',
};

/**
 * Carte Démarrage rapide, au format d'une carte (coins arrondis) : moitié haute sur fond spatial avec la Terre vue de l'espace
 * (signaux, orbiteur ou trace posés sans récompense, et leur lieu écrit sur fond noir ; numéro en bas à droite), qui se fond
 * vers le bas dans la moitié blanche (gains, centrés) ; le revenu glissé sous les revenus est dans le coin inférieur droit, avec
 * le liseré de sa couleur, comme sur une carte. `compact` : taille d'une carte de la main dans une fenêtre (140 × 200).
 */
export const QuickStartFace: React.FC<{ card: QuickStartCard; selected?: boolean; compact?: boolean; onClick?: () => void }> = ({ card, selected = false, compact = false, onClick }) => {
  const top = card.top;
  const star = top.signals ? STAR_SIGNALS[top.signals.sector as SectorType] : undefined;
  const revenueClass = card.revenueTuck ? REVENUE_CLASS[card.revenueTuck] : undefined;
  const revenue = card.revenueTuck ? revenueBonus(card.revenueTuck) : null;
  const placed = !!(top.signals || top.orbiter || top.lifeTrace);
  // Gains de la moitié basse ; une trace de vie rapporte en plus le bonus de l'emplacement Découverte où elle est posée
  const gains: Bonus = top.lifeTrace ? { ...card.bottom, pv: (card.bottom.pv ?? 0) + (RIGHT_DISCOVERY_BONUS.pv ?? 0), media: (card.bottom.media ?? 0) + (RIGHT_DISCOVERY_BONUS.media ?? 0) } : card.bottom;
  const face = (
    <button type="button" className={`card-face large seti-quickstart-face${revenueClass ? ` revenue-${revenueClass}` : ''}${selected ? ' selected' : ''}`}
      onClick={onClick} disabled={!onClick} aria-pressed={selected} aria-label={`Carte Démarrage rapide ${card.id}`} data-card-id={card.id}>
      <span className="seti-quickstart-space">
        <span className="seti-quickstart-earth" aria-hidden="true" />
        {placed && <span className="seti-quickstart-caption">(sans gagner les bonus)</span>}
        <span className="seti-quickstart-top">
          {top.signals && star && (
            <>
              <span className="seti-quickstart-symbols">
                {Array.from({ length: top.signals.amount }, (_, i) => <SignalGainIcon key={i} color={star.color} size={40} />)}
              </span>
              <span className="seti-quickstart-place">{star.name}</span>
            </>
          )}
          {top.orbiter && (
            <>
              <span className="seti-quickstart-symbols"><OrbiterIcon size={44} /></span>
              <span className="seti-quickstart-place">{PLANET_NAMES[top.orbiter] ?? top.orbiter}</span>
            </>
          )}
          {top.lifeTrace && (
            <>
              <span className="seti-quickstart-symbols">
                <LifeTraceIcon color={top.lifeTrace === LifeTraceType.RED ? 'red' : top.lifeTrace === LifeTraceType.YELLOW ? 'yellow' : 'blue'} size={44} />
              </span>
              <span className="seti-quickstart-place">Emplacement Découverte de l'espèce de droite</span>
            </>
          )}
        </span>
      </span>
      <span className="seti-quickstart-bottom">
        {revenue ? (
          <span className="seti-quickstart-sentence">
            Augmentez vos <ResourceIcon kind="revenue" size={20} /> avec cette carte (et gagnez immédiatement <BonusIcons bonus={revenue} size={20} empty={null} />).
          </span>
        ) : <BonusIcons bonus={gains} size={30} empty={null} />}
      </span>
      <span className="seti-quickstart-number">{card.id}</span>
      {revenue && (
        <span className="card-face-footer" aria-label={`Revenu : ${card.revenueTuck}`}>
          <span className="card-face-revenue"><BonusIcons bonus={revenue} size={22} empty={null} /></span>
        </span>
      )}
    </button>
  );
  return compact ? <span className="seti-quickstart-compact">{face}</span> : face;
};
