import React from 'react';
import { Bonus, LifeTraceType, TechnologyCategory } from '../../core/types';
import { BonusIcons } from './BonusIcons';
import { ActionHexIcon, DiscardCardIcon, ResourceIcon } from './GameIcons';
import { AnyTechIcon, OrbiterIcon, LanderIcon, MissionCardIcon, TechCategoryIcon } from './ObjectiveSymbol';
import { HoverTooltip } from './HoverTooltip';
import './BoardTooltips.css';

/** Symbole avec sa propre infobulle (le gain ou le coût en toutes lettres), dans une autre infobulle */
export const Sym: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <HoverTooltip content={label} nested className="symbol-help">{children}</HoverTooltip>
);

/** Ligne de symboles (coût ou bonus), chacun avec son infobulle ; `note` en petit à la suite */
const Symbols: React.FC<{ children: React.ReactNode; note?: string }> = ({ children, note }) => (
  <span className="seti-board-tooltip-symbols">{children}{note && <span className="seti-board-tooltip-note">{note}</span>}</span>
);

/** Coût ou gain en ressources, avec les symboles du matériel */
export const ResourceSymbols: React.FC<{ bonus: Bonus; note?: string }> = ({ bonus, note }) => (
  <Symbols note={note}><BonusIcons bonus={bonus} size={16} tooltips /></Symbols>
);

/** Pièce posée par une action : sonde (hexagone du lancement), orbiteur et atterrisseur (disques du panneau des planètes) */
const PIECE_ICONS = {
  probe: <ActionHexIcon kind="launch" size={20} />,
  orbiter: <OrbiterIcon size={18} />,
  lander: <LanderIcon size={18} />,
};
export const PieceSymbol: React.FC<{ kind: keyof typeof PIECE_ICONS; label: string; note?: string }> = ({ kind, label, note }) => (
  <Symbols note={note}><Sym label={label}>{PIECE_ICONS[kind]}</Sym></Symbols>
);

/** Ressource avec une quantité quelconque, zéro compris (que BonusIcons n'affiche pas) */
export const AmountSymbol: React.FC<{ kind: 'media' | 'movement' | 'energy'; amount: number; label: string }> = ({ kind, amount, label }) => (
  <Symbols><Sym label={label}><ResourceIcon kind={kind} amount={amount} size={16} /></Sym></Symbols>
);

/** Hexagone d'une action principale (ex : atterrir) */
export const ActionSymbol: React.FC<{ kind: 'land' | 'orbit' | 'launch'; label: string }> = ({ kind, label }) => (
  <Symbols><Sym label={label}><ActionHexIcon kind={kind} size={20} /></Sym></Symbols>
);

/** Bonus du scan : le symbole scan */
export const ScanSymbol: React.FC = () => (
  <Symbols><Sym label="Scan">
    <ActionHexIcon kind="scan" size={20} />
  </Sym></Symbols>
);

/** Bonus de l'analyse : une trace de vie bleue */
export const BlueTraceSymbol: React.FC = () => <ResourceSymbols bonus={{ lifetraces: [{ amount: 1, scope: LifeTraceType.BLUE }] }} />;

/** Coût d'une carte : crédit marqué « ? » */
export const CardCostSymbol: React.FC<{ note?: string }> = ({ note }) => (
  <Symbols note={note}><Sym label="Le coût de la carte jouée, en crédits ou en énergie"><ResourceIcon kind="credit" amount="?" size={16} /></Sym></Symbols>
);

/** Défausser une carte de la main */
export const DiscardSymbol: React.FC = () => (
  <Symbols><Sym label="Défausser une carte"><DiscardCardIcon size={18} /></Sym></Symbols>
);

/** Bonus de la recherche : une technologie au choix */
export const TechSymbol: React.FC<{ note?: string }> = ({ note }) => (
  <Symbols note={note}><Sym label="Une technologie au choix, et le bonus de sa tuile"><AnyTechIcon size={18} /></Sym></Symbols>
);

/** Turing Systems : « et si [technologie Informatique] : [1 Média] », à la suite du bonus de la recherche */
export const ComputingMediaSymbol: React.FC = () => (
  <Symbols>
    <span className="seti-board-tooltip-word">et si</span>
    <Sym label="Technologie Informatique recherchée"><TechCategoryIcon category={TechnologyCategory.COMPUTING} size={18} /></Sym>
    <span className="seti-board-tooltip-word tight">:</span>
    <Sym label="1 Média"><ResourceIcon kind="media" amount={1} size={16} /></Sym>
  </Symbols>
);

/** Mission Relay : « si [carte Mission]:[1 Média] » après le bonus de Jouer une carte (symbole de sa face) */
export const MissionMediaSymbol: React.FC = () => (
  <Symbols>
    <span className="seti-board-tooltip-word">si</span>
    <Sym label="Carte Mission jouée"><MissionCardIcon size={18} /></Sym>
    <span className="seti-board-tooltip-word tight">:</span>
    <Sym label="1 Média"><ResourceIcon kind="media" amount={1} size={16} /></Sym>
  </Symbols>
);

/**
 * Infobulle d'une action (principale, fin de tour, étape du scan) : nom, coût, bonus obtenu,
 * puis ce que fait un clic, ou pourquoi l'action n'est pas possible maintenant.
 */
export const ActionTooltip: React.FC<{
  title: string;
  cost?: React.ReactNode;
  bonus?: React.ReactNode;
  /** Libellé de la ligne du bonus (« Effet » pour passer ou finir le tour) */
  bonusLabel?: string;
  /** Action possible maintenant : `hint` en vert, sinon en rouge (raison) */
  available?: boolean;
  hint?: string | null;
  /** Sous la ligne coût / bonus (carte préparée de Futurespan) */
  below?: React.ReactNode;
}> = ({ title, cost, bonus, bonusLabel = 'Bonus', available = true, hint, below }) => (
  <div className="seti-board-tooltip">
    <div className="seti-board-tooltip-title">{title}</div>
    {/* Coût et bonus sur la même ligne, comme dans l'infobulle d'un emplacement (passe à la ligne si besoin) */}
    {(cost !== undefined || bonus !== undefined) && (
      <div className="seti-board-tooltip-line">
        {cost !== undefined && <span className="seti-board-tooltip-pair"><span className="label">Coût :</span><span className="cost">{cost || 'Aucun'}</span></span>}
        {bonus !== undefined && <span className="seti-board-tooltip-pair"><span className="label">{bonusLabel} :</span><span className="value">{bonus}</span></span>}
      </div>
    )}
    {below && <div className="seti-board-tooltip-below">{below}</div>}
    {hint && <div className={`seti-board-tooltip-hint ${available ? 'ok' : 'blocked'}`}>{hint}</div>}
  </div>
);

/** Infobulle d'un emplacement de technologie : pouvoir actuel du joueur et bénéfice de la technologie */
export const TechTooltip: React.FC<{
  name: string;
  acquired: boolean;
  /** Empruntée ce tour (Turing Systems) ou convertie (Helion Assembly : acquise, sans sa capacité) plutôt qu'acquise */
  mark?: 'borrowed' | 'converted';
  /** Pouvoir sans la technologie (texte et symboles) */
  base: React.ReactNode;
  /** Ce que la technologie apporte (texte et symboles) */
  benefit: React.ReactNode;
}> = ({ name, acquired, mark, base, benefit }) => (
  <div className="seti-board-tooltip tech">
    <div className="seti-board-tooltip-title">
      {name}
      <span className={`seti-board-tooltip-badge ${acquired || mark === 'converted' ? 'acquired' : ''}`}>{mark === 'borrowed' ? 'Empruntée' : mark === 'converted' ? 'Convertie' : acquired ? 'Acquise' : 'À rechercher'}</span>
    </div>
    <dl className="seti-board-tooltip-rows">
      {/* Acquise : seul le pouvoir actuel (qui est le bénéfice) ; sinon le pouvoir actuel puis ce que la technologie apporterait */}
      {/* Convertie : sa capacité ne s'applique plus, le pouvoir actuel est celui sans la technologie */}
      <dt>Pouvoir actuel</dt><dd className="inline">{acquired && mark !== 'converted' ? benefit : base}</dd>
      {!acquired && mark !== 'converted' && <><dt>Bénéfice</dt><dd className="benefit inline">{benefit}</dd></>}
    </dl>
  </div>
);
