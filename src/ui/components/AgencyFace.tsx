import React from 'react';
import { Agency, AgencyEffect, Bonus, LifeTraceType, XenolabTile, QuickStartCard, RevenueType, SectorType, TechnologyCategory } from '../../core/types';
import { BonusIcons } from './BonusIcons';
import { XENOLAB_TILES } from '../../core/agencyRules';
import { HoverTooltip } from './HoverTooltip';
import { SlotTooltip } from './SlotTooltip';
import { SLOT_COLORS } from '../styles/slotColors';
import { MissionCircleState, MissionPanelView, RichText } from './CardFace';
import { agencyColor, agencyMissionPanel } from './agencyFaceModel';
import { revenueBonus } from './cardBonus';
import { ActionHexIcon, LifeTraceIcon, MissionCompleteIcon, ResourceIcon, SignalGainIcon } from './GameIcons';
import { MissionCardIcon, OrbiterIcon, ProbeLimitIcon, ReservationIcon, TechCategoryIcon } from './ObjectiveSymbol';
import { LIFE_TRACE_COLORS } from '../styles/lifeTraceColors';
import './CardFace.css';
import './AgencyFace.css';


/** Jeton Futurespan : disque doré et sablier */
export const FuturespanTokenIcon: React.FC<{ size?: number }> = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 40 40" className="icon-block" aria-label="Jeton Futurespan">
    <circle cx={20} cy={20} r={18} fill="#d39b1e" stroke="#7a5608" strokeWidth={2} />
    <path d="M13 10 H27 M13 30 H27 M14 10 C14 18 26 22 26 30 M26 10 C26 18 14 22 14 30" fill="none" stroke="#fff" strokeWidth={2.4} strokeLinecap="round" />
  </svg>
);

/** Symbole ajouté (« + ») ou deux-points entre une condition et son gain */
const Sep: React.FC<{ text: string }> = ({ text }) => <span className="seti-agency-sep">{text}</span>;

/** Infobulle du symbole de chaque capacité passive */
const PASSIVE_LABELS: Record<string, string> = {
  PROBE_LIMIT: '1 sonde de plus dans le système solaire',
  RESEARCH_MEDIA_COST: 'Rechercher une technologie : 5 Médias',
  ANALYZE_NO_ENERGY: 'Analyser des données : 0 Énergie',
  ON_RESEARCH: 'Technologie Informatique recherchée : 1 Média',
  ON_LAUNCH_SIGNAL: 'Sonde lancée : un signal dans son secteur',
  ON_PLAY_MISSION_MEDIA: 'Carte Mission jouée en action principale : 1 Média',
  START_MISSION_OBJECTIVE: 'Dernier emplacement de la tuile objectif Missions déjà rempli',
  XENOLAB_TILES: 'Tuiles Xenolab : Lancer, Scanner, Rechercher à coût réduit',
  FUTURESPAN_TOKEN: 'Jeton Futurespan : préparer une carte de votre main',
};

/** État d'une tuile Xenolab sur le plateau du joueur : jouable (action principale au coût réduit), impossible, ou face inactive */
export interface XenolabTileState {
  /** `idle` : face active, hors du tour du joueur (aspect normal, pas jouable) */
  state: 'available' | 'unavailable' | 'inactive' | 'idle';
  /** Raison d'une tuile impossible ou inactive */
  reason?: string;
  onClick?: () => void;
}

/** Nom de l'action de chaque tuile Xenolab et couleur de sa trace (fond de la tuile) */
const XENOLAB_NAMES: Record<XenolabTile, string> = { launch: 'Lancer une sonde', scan: 'Scanner un secteur', research: 'Rechercher une technologie' };
const TRACE_BACKGROUNDS: Record<string, string> = {
  [LifeTraceType.RED]: LIFE_TRACE_COLORS.red, [LifeTraceType.YELLOW]: LIFE_TRACE_COLORS.yellow, [LifeTraceType.BLUE]: LIFE_TRACE_COLORS.blue,
};

/**
 * Les 3 tuiles Xenolab : l'action et son coût réduit dessous (comme Fenwick et Deep Sky), sur le fond de la couleur de la trace
 * de vie qui la réactive. Avec `tiles` (plateau du joueur), chaque tuile est un emplacement : verte si jouable (clic = l'action
 * principale avec la tuile), estompée sinon, avec son infobulle.
 */
export const XenolabTiles: React.FC<{ size: number; tiles?: Partial<Record<XenolabTile, XenolabTileState>> }> = ({ size, tiles }) => (
  <span className="seti-agency-tiles-symbols">
    {(Object.keys(XENOLAB_TILES) as XenolabTile[]).map(tile => {
      const { action, cost, trace } = XENOLAB_TILES[tile];
      const [kind, amount] = cost.credits ? ['credit', cost.credits] as const : cost.energy ? ['energy', cost.energy] as const : ['media', cost.media] as const;
      const status = tiles?.[tile];
      const hexKind = action === 'research' ? 'research' : action;
      const traceColor = trace === LifeTraceType.RED ? 'red' : trace === LifeTraceType.YELLOW ? 'yellow' : 'blue';
      // Face inactive (tuile retournée) : la trace de vie qui la réactive au centre, l'action dans le coin ; le contenu de la face
      // active reste en place, invisible, pour que la tuile garde sa taille
      const symbol = status?.state === 'inactive' ? (
        <span className="seti-agency-tile-symbol" style={{ '--trace-color': TRACE_BACKGROUNDS[trace] } as React.CSSProperties}>
          <span className="seti-agency-stack seti-agency-tile-hidden" aria-hidden="true">
            <ActionHexIcon kind={hexKind} size={size + 4} />
            <ResourceIcon kind={kind} amount={amount} size={size - 4} />
          </span>
          <span className="seti-agency-tile-center">
            <LifeTraceIcon color={traceColor} size={size} />
          </span>
          <span className="seti-agency-tile-trace">
            <ActionHexIcon kind={hexKind} size={14} />
          </span>
        </span>
      ) : (
        <span className="seti-agency-tile-symbol" style={{ '--trace-color': TRACE_BACKGROUNDS[trace] } as React.CSSProperties}>
          <span className="seti-agency-stack">
            <ActionHexIcon kind={hexKind} size={size + 4} />
            <ResourceIcon kind={kind} amount={amount} size={size - 4} />
          </span>
          {/* Trace de vie qui réactive la tuile, dans le coin supérieur droit */}
          <span className="seti-agency-tile-trace">
            <LifeTraceIcon color={traceColor} size={12} />
          </span>
        </span>
      );
      const traceName = trace.toLowerCase();
      if (!status) return <Named key={tile} label={`${XENOLAB_NAMES[tile]} : ${amountLabel(cost)} ; réactivée par une trace ${traceName}`}>{symbol}</Named>;
      const costSymbol = <ResourceIcon kind={kind} amount={amount} size={18} />;
      // Coût puis bonus (l'action de la tuile), sur chaque face
      const actionSymbol = <ActionHexIcon kind={hexKind} size={18} />;
      const tooltip = status.state === 'available'
        ? <SlotTooltip status="Disponible" statusColor={SLOT_COLORS.available} cost={costSymbol} value={actionSymbol} note={`Cliquez pour ${XENOLAB_NAMES[tile].toLowerCase()} avec la tuile`} />
        : status.state === 'idle'
          ? <SlotTooltip status="Face active" statusColor={SLOT_COLORS.neutral} cost={costSymbol} value={actionSymbol} note={status.reason} />
          : <SlotTooltip status={status.state === 'inactive' ? 'Face inactive' : 'Indisponible'} statusColor={SLOT_COLORS.unavailable} cost={costSymbol} value={actionSymbol} note={status.reason} />;
      return (
        <HoverTooltip key={tile} content={tooltip} className={`seti-agency-tile-slot ${status.state}${status.state === 'available' ? ' seti-flash-green' : ''}`}>
          <span role="button" tabIndex={status.state === 'available' ? 0 : -1} aria-disabled={status.state !== 'available'}
            aria-label={`${XENOLAB_NAMES[tile]} (tuile Xenolab)`}
            onClick={status.state === 'available' ? status.onClick : undefined}
            onKeyDown={e => { if (status.state === 'available' && (e.key === 'Enter' || e.key === ' ')) status.onClick?.(); }}>
            {symbol}
          </span>
        </HoverTooltip>
      );
    })}
  </span>
);

/** Coût d'une tuile en toutes lettres (« 2 Énergies ») */
const amountLabel = (cost: { credits: number; energy: number; media: number }) =>
  cost.credits ? `${cost.credits} Crédit${cost.credits > 1 ? 's' : ''}` : cost.energy ? `${cost.energy} Énergie${cost.energy > 1 ? 's' : ''}` : `${cost.media} Média${cost.media > 1 ? 's' : ''}`;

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
      // Jouer une carte (hexagone) Mission (carte au panneau gris) : 1 Média
      return <><ActionHexIcon kind="card" size={size} /><MissionCardIcon size={size - 2} /><Sep text=":" /><ResourceIcon kind="media" amount={Number(effect.params[0])} size={size} /></>;
    case 'XENOLAB_TILES':
      return <XenolabTiles size={size} />;
    case 'FUTURESPAN_TOKEN':
      return <FuturespanTokenIcon size={size} />;
    case 'START_MISSION_OBJECTIVE':
      // Tuile objectif Missions (dorée) dont le dernier emplacement est déjà occupé
      return <span className="seti-agency-objective"><MissionCompleteIcon size={size - 6} /></span>;
    default:
      return null;
  }
};

/** Ressources dessinées une à une (départ et revenus), dans l'ordre de la carte */
const RESOURCE_ORDER: { key: keyof Bonus; kind: 'credit' | 'energy' | 'media' | 'card' | 'data' | 'signalToken'; color: string; name: [string, string] }[] = [
  { key: 'credits', kind: 'credit', color: '#b8961e', name: ['Crédit', 'Crédits'] },
  { key: 'energy', kind: 'energy', color: '#3a9d48', name: ['Énergie', 'Énergies'] },
  { key: 'media', kind: 'media', color: '#d23a32', name: ['Média', 'Médias'] },
  { key: 'card', kind: 'card', color: '#3b3f48', name: ['Carte piochée', 'Cartes piochées'] },
  { key: 'data', kind: 'data', color: '#2f6fc1', name: ['Donnée', 'Données'] },
  { key: 'signalToken', kind: 'signalToken', color: '#8e3fa0', name: ['Jeton Signal', 'Jetons Signal'] },
];

/** Libellé d'une quantité (« 3 Crédits ») */
const amountName = (amount: number, [singular, plural]: [string, string]) => `${amount} ${amount > 1 ? plural : singular}`;

/** Symbole avec son infobulle (son nom en toutes lettres), comme les symboles des planètes */
const Named: React.FC<{ label: string; className?: string; style?: React.CSSProperties; children: React.ReactNode }> = ({ label, className = 'symbol-help', children }) => (
  <HoverTooltip content={label} className={className}>{children}</HoverTooltip>
);

/**
 * Ressources de départ de l'agence, toutes à la même taille et au même espacement : jeton Futurespan, ressources (nombre
 * dans la pastille), sondes, puis une icône par réservation
 */
const StartIcons: React.FC<{ agency: Agency; size: number }> = ({ agency, size }) => {
  const items: { node: React.ReactNode; label: string }[] = [];
  if (agency.passive.some(effect => effect.type === 'FUTURESPAN_TOKEN')) items.push({ node: <FuturespanTokenIcon size={size} />, label: 'Jeton Futurespan' });
  RESOURCE_ORDER.forEach(({ key, kind, name }) => {
    const amount = agency.start[key] as number | undefined;
    // Pastille dessinée plus petite que son cadre : agrandie pour avoir la même taille visible que les autres symboles
    if (amount) items.push({ node: <ResourceIcon kind={kind} amount={amount} size={size + 5} />, label: amountName(amount, name) });
  });
  for (let i = 0; i < (agency.start.probe ?? 0); i++) items.push({ node: <ActionHexIcon kind="launch" size={size} />, label: 'Sonde' });
  for (let i = 0; i < agency.reservations; i++) items.push({ node: <ReservationIcon size={size - 1} />, label: 'Réservation' });
  return (
    <span className="seti-agency-start" aria-label="Ressources de départ">
      {items.map((item, i) => <Named key={i} label={item.label} className="seti-agency-start-slot symbol-help">{item.node}</Named>)}
    </span>
  );
};

/**
 * Face d'une agence (extension), au format paysage du livret (p. 5), de taille fixe : bandeau au nom de l'agence avec sa
 * phrase en sous-titre et ses ressources de départ, capacité passive (symbole et texte, ou mission déclenchable), action
 * gratuite une fois par manche (marquée utilisée, cliquable si `onAction`), ressources de départ sous le bandeau, à droite, revenus en bandes empilées en bas à droite,
 * numéro discret. `children` : éléments du plateau du joueur, sous la face.
 */
export const AgencyFace: React.FC<{
  agency: Agency;
  /** Plateau du joueur : largeur du panneau */
  compact?: boolean;
  /** Action gratuite déjà utilisée cette manche */
  actionUsed?: boolean;
  /** Action gratuite déclenchable (plateau du joueur) ; absente : face seule */
  onAction?: () => void;
  /** Raison d'une action gratuite impossible (grisée) */
  actionDisabledReason?: string;
  /** État des emplacements Récompense (mission de l'agence), dans l'ordre de la face */
  slotStates?: MissionCircleState[];
  /** Tuiles Xenolab jouables depuis la face (plateau du joueur) */
  xenolabTiles?: Partial<Record<XenolabTile, XenolabTileState>>;
  children?: React.ReactNode;
}> = ({ agency, compact = false, actionUsed = false, onAction, actionDisabledReason, slotStates, xenolabTiles, children }) => {
  const mission = agencyMissionPanel(agency);
  // Les tuiles Xenolab ont chacune leur infobulle (et sont jouables sur le plateau du joueur)
  const symbolOf = (effects: AgencyEffect[]) => effects.map((effect, i) => (effect.type === 'XENOLAB_TILES'
    ? <XenolabTiles key={i} size={22} tiles={xenolabTiles} />
    : <Named key={i} label={PASSIVE_LABELS[effect.type] ?? effect.type}><PassiveSymbol effect={effect} /></Named>));
  // Deux capacités passives différentes (Mission Relay) : deux cases superposées, chacune avec son symbole et sa phrase
  const startSentence = agency.passive.length > 1 ? agency.passiveText.split(/(?<=\.)\s+/).find(sentence => /^Commencez la partie/i.test(sentence)) : undefined;
  const passiveBlocks = startSentence
    ? [
      { effects: agency.passive.filter(effect => effect.type === 'START_MISSION_OBJECTIVE'), text: startSentence },
      { effects: agency.passive.filter(effect => effect.type !== 'START_MISSION_OBJECTIVE'), text: agency.passiveText.replace(startSentence, '').trim() },
    ]
    // Sans action gratuite (Xenolab) : la règle des tuiles complète la capacité passive, dans une seule case
    : [{ effects: agency.passive, text: agency.action ? agency.passiveText : `${agency.passiveText} ${agency.actionText}`.trim() }];
  // Phrase d'ambiance sur une ligne : police réduite si elle est longue
  const startCount = (agency.passive.some(effect => effect.type === 'FUTURESPAN_TOKEN') ? 1 : 0) + (agency.start.probe ?? 0) + agency.reservations
    + RESOURCE_ORDER.filter(({ key }) => agency.start[key]).length;
  const flavorSize = Math.min(9.5, (370 - startCount * 23) / (agency.flavor.length * 0.5));
  // Texte long : police plus petite pour tenir dans la case fixe
  const sizeClass = (text: string) => (text.length > 300 ? ' xs' : text.length > 200 ? ' s' : text.length > 130 ? ' m' : '');
  const revenues = RESOURCE_ORDER.filter(({ key }) => agency.revenue[key]);
  return (
    <div className={`seti-agency-face ${compact ? 'compact' : ''}`} style={{ '--agency-color': agencyColor(agency) } as React.CSSProperties}>
      <div className="seti-agency-card">
        {/* Bandeau de couleur coupé en biais ; les ressources de départ à sa suite, à droite */}
        <div className="seti-agency-header">
          <span className="seti-agency-band">
            <span className="seti-agency-name">{agency.name}</span>
            <span className="seti-agency-flavor" style={{ fontSize: `${flavorSize}px` }}>{agency.flavor}</span>
          </span>
          <StartIcons agency={agency} size={18} />
        </div>
        <div className={`seti-agency-main${agency.action ? '' : ' passive-only'}`}>
          <div className="seti-agency-passives">
            {mission ? (
              <div className="seti-agency-passive"><div className="card-face large seti-agency-mission"><MissionPanelView mission={mission} size={16} states={slotStates} /></div></div>
            ) : agency.passiveText ? passiveBlocks.map((block, i) => (
              agency.action ? (
                <div key={i} className="seti-agency-passive">
                  {block.effects.length > 0 && <span className="seti-agency-passive-symbol">{symbolOf(block.effects)}</span>}
                  <RichText techs text={block.text} size={13} className={`seti-agency-text${passiveBlocks.length > 1 ? ' s' : sizeClass(block.text)}`} />
                </div>
              ) : (
                // Passif seul (Xenolab) : les tuiles sur la première ligne, puis une phrase par ligne
                <div key={i} className="seti-agency-passive stacked">
                  {block.effects.length > 0 && <span className="seti-agency-passive-symbol">{symbolOf(block.effects)}</span>}
                  {block.text.split(/(?<=\.)\s+/).map((sentence, j) => <RichText key={j} techs text={sentence} size={13} className="seti-agency-text m seti-agency-sentence" />)}
                </div>
              )
            )) : <div className="seti-agency-passive"><span className="seti-agency-none">—</span></div>}
          </div>
          {agency.action && <div className="seti-agency-action-title">Action gratuite <small>(une fois par manche)</small></div>}
          {agency.action && (() => {
            // Plateau du joueur : seul le rond de l'action est un emplacement, comme ceux de l'ordinateur ou des missions
            // (vert si disponible, estompé sinon, coché une fois utilisé), avec son infobulle ; ailleurs, simple information
            const state = !onAction ? 'info' : actionUsed ? 'used' : actionDisabledReason ? 'unavailable' : 'available';
            const badge = <span className="seti-agency-action-badge">{actionUsed ? '✓' : '1×'}</span>;
            const slotTooltip = state === 'available'
              ? <SlotTooltip status="Disponible" statusColor={SLOT_COLORS.available} label="Action" value="gratuite, une fois par manche" note="Cliquez pour jouer l'action gratuite de l'agence" />
              : state === 'used'
                ? <SlotTooltip status="Utilisée" statusColor={SLOT_COLORS.neutral} label="Action" value="gratuite, une fois par manche" note="De nouveau disponible au début de la prochaine manche" />
                : <SlotTooltip status="Indisponible" statusColor={SLOT_COLORS.unavailable} label="Action" value="gratuite, une fois par manche" note={actionDisabledReason} />;
            return (
              <div className={`seti-agency-action ${actionUsed ? 'used' : ''}`}>
                {state === 'info' ? badge : (
                  <HoverTooltip content={slotTooltip} className={`seti-agency-action-slot ${state}`}>
                    <span role="button" tabIndex={state === 'available' ? 0 : -1} aria-disabled={state !== 'available'}
                      aria-label={`Action gratuite de ${agency.name}`}
                      onClick={state === 'available' ? onAction : undefined}
                      onKeyDown={e => { if (state === 'available' && (e.key === 'Enter' || e.key === ' ')) onAction!(); }}>
                      {badge}
                    </span>
                  </HoverTooltip>
                )}
                <span className="seti-agency-action-body">
                  <RichText techs text={agency.actionText} size={13} className={`seti-agency-text${sizeClass(agency.actionText)}`} />
                </span>
              </div>
            );
          })()}
        </div>
        <div className="seti-agency-revenues" aria-label="Revenus">
          {revenues.map(({ key, kind, color, name }) => (
            <span key={key} className="seti-agency-revenue" style={{ '--revenue-color': color } as React.CSSProperties}>
              <Named label={amountName(agency.revenue[key] as number, name)}>
                <ResourceIcon kind={kind} amount={agency.revenue[key] as number} size={20} />
              </Named>
            </span>
          ))}
        </div>
        <span className="seti-agency-number">{agency.number}</span>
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
            Augmentez vos <ResourceIcon kind="revenue" size={20} /> avec<br />cette carte (et gagnez immédiatement <BonusIcons bonus={revenue} size={20} empty={null} />).
          </span>
        ) : <BonusIcons bonus={card.bottom} size={30} empty={null} />}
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
