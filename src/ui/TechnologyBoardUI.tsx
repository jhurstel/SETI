import React, { useRef } from 'react';
import { GlyphToken } from './components/GlyphIcon';
import { glyphState } from '../core/glyphs';
import { hasExtraTechPv } from './techBonus';
import { tutorialAllows, useTutorialFocus } from './tutorialFocus';
import { useFoldablePanel } from './hooks/useFoldablePanel';
import { TechTileIcon, VictoryPointsIcon } from './components/GameIcons';
import { BonusIcons } from './components/BonusIcons';
import { TechTooltip } from './components/TechTooltip';
import { HoverTooltip } from './components/HoverTooltip';
import { AnyTechIcon, TechCategoryIcon } from './components/ObjectiveSymbol';
import { ActionType, Game, GamePhase, Technology, TechnologyCategory, Bonus, InteractionState } from '../core/types';
import { TECHNOLOGY_STYLES } from './styles/celestialStyles';
import { TechnologySystem } from '../systems/TechnologySystem';
import { actionCost } from '../core/agencyRules';
import './TechnologyBoardUI.css';

interface TechnologyBoardUIProps {
  game: Game;
  interactionState: InteractionState;
  onTechClick: (tech: Technology) => void;
  setActiveTooltip: (tooltip: { content: React.ReactNode, rect: DOMRect } | null) => void;
}

const TechnologyBoardUIView: React.FC<TechnologyBoardUIProps> = ({ game, interactionState, onTechClick, setActiveTooltip }) => {
  const currentPlayer = game.players[game.currentPlayerIndex];
  const techBoard = game.board.technologyBoard;

  const isAcquiringTech = interactionState.type === 'ACQUIRING_TECH';

  // Tutoriel : le panneau ne clignote que si l'étape en cours permet la recherche
  const tutorialFocus = useTutorialFocus();
  const canResearch = game.phase !== GamePhase.FINAL_SCORING && !currentPlayer.hasPerformedMainAction && interactionState.type === 'IDLE' && currentPlayer.mediaCoverage >= actionCost(game, currentPlayer, 'research').media
    && tutorialAllows(tutorialFocus, ActionType.RESEARCH_TECH);
  const researchCategories = isAcquiringTech ? interactionState.categories : undefined;
  const sharedTechOnly = isAcquiringTech ? interactionState.sharedOnly : false;

  const panelRef = useRef<HTMLDivElement>(null);
  const panel = useFoldablePanel(panelRef, { tutorialTarget: 'tech-board', forcedOpen: isAcquiringTech });

  // Technologies que le joueur peut prendre : même liste que pour les robots (catégories, piles déjà prises, partagées)
  const acquirableIds = React.useMemo(
    () => new Set(TechnologySystem.acquirableTechs(game, currentPlayer.id, { categories: researchCategories, sharedOnly: sharedTechOnly }).map(t => t.id)),
    [game, currentPlayer.id, researchCategories, sharedTechOnly]
  );

  // Fonction pour regrouper les technologies par pile (même ID de base)
  const getStacks = (technologies: Technology[]) => {
    const stacks = new Map<string, Technology[]>();
    technologies.forEach(tech => {
      // L'ID est sous la forme "baseId-index" (ex: "exploration-1-1")
      // On veut regrouper par "exploration-1"
      const lastDashIndex = tech.id.lastIndexOf('-');
      const baseId = tech.id.substring(0, lastDashIndex);
      
      if (!stacks.has(baseId)) {
        stacks.set(baseId, []);
      }
      stacks.get(baseId)!.push(tech);
    });
    return Array.from(stacks.values());
  };

  const getCategoryIcon = (category: TechnologyCategory) => <TechCategoryIcon category={category} size={18} />;

  // Gains de la tuile ; sur le plateau (`tooltips`), chaque symbole a son infobulle
  const renderBonus = (bonus: Bonus, excludeExtraPv: boolean, tooltips = false) => {
    let pv = bonus.pv || 0;
    if (excludeExtraPv) pv -= 2;
    return <div className="seti-tech-bonus-container"><BonusIcons bonus={{ ...bonus, pv: pv > 0 ? pv : undefined }} size={15} empty={null} tooltips={tooltips} /></div>;
  };

  return (
    <div ref={panelRef} data-tutorial="tech-board" onMouseLeave={panel.onMouseLeave}
      className={`seti-foldable-container seti-icon-panel ${panel.stateClass} ${canResearch && !panel.isOpen ? 'seti-flash-green' : ''}`}
      style={{
        pointerEvents: 'auto',
        ...(isAcquiringTech ? { borderColor: '#4a9eff', boxShadow: '0 0 20px rgba(74, 158, 255, 0.3)' } : {})
      }}
    >
      <div className="seti-foldable-header" onClick={panel.toggle}>
        <span className={`panel-icon ${canResearch ? 'seti-flash-green-icon' : ''}`}><AnyTechIcon size={24} /></span>
        <span className="panel-title">Technologies</span>
      </div>
      <div className="seti-foldable-content">
      <div className="seti-tech-categories">
        {techBoard.categorySlots && techBoard.categorySlots.map((slot) => {
          const stacks = getStacks(slot.technologies);
          const techStyle = TECHNOLOGY_STYLES[slot.category] || TECHNOLOGY_STYLES.DEFAULT;

          return (
            <div key={slot.category} className="seti-tech-category">
              <div className="seti-tech-category-title" style={{ color: techStyle.color, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="tech-category-icon">{getCategoryIcon(slot.category)}</span>
                {slot.category}
              </div>
              <div className="seti-tech-slots">
                {[1, 2, 3, 4].filter(column => !stacks.some(stack => stack.length > 0 && Number(stack[0].id.split('-')[1]) === column)).map(column => (
                  <div key={`empty-${column}`} className="seti-tech-card empty" style={{ gridColumn: column, gridRow: 1 }} />
                ))}
                {stacks.map(stack => {
                  if (stack.length === 0) return null;
                  const topCard = stack[0];
                  // Chaque pile garde sa colonne (numéro de la technologie) : une pile épuisée laisse un emplacement vide
                  const column = Number(topCard.id.split('-')[1]) || undefined;
                  const count = stack.length;
                  
                  const lastDashIndex = topCard.id.lastIndexOf('-');
                  const baseId = topCard.id.substring(0, lastDashIndex);
                  
                  const hasTech = currentPlayer.technologies.some(t => {
                    const tLastDash = t.id.lastIndexOf('-');
                    return t.id.substring(0, tLastDash) === baseId;
                  });

                  const glyph = glyphState(game)?.onTechStacks[baseId];
                  const isClickable = (isAcquiringTech || canResearch) && acquirableIds.has(topCard.id);

                  // Détection du bonus supplémentaire de 2 PV (logique basée sur les valeurs initiales)
                  const hasExtraPv = hasExtraTechPv(topCard.bonus);
                  
                  // Construction des classes CSS
                  let cardClass = 'seti-tech-card';
                  if (hasTech) {
                    cardClass += ' acquired';
                  } else if (isClickable) {
                    cardClass += ' clickable';
                  } else {
                    cardClass += ' default';
                  }
                  if (count > 1 && !isClickable) {
                    cardClass += ' stacked';
                  }

                  return (
                    <div 
                      key={topCard.id} 
                      className={cardClass}
                      onClick={() => isClickable && onTechClick && onTechClick(topCard)}
                      onMouseEnter={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        setActiveTooltip({ content: <TechTooltip tech={topCard} acquired={hasTech} remaining={count} glyph={glyph} />, rect });
                      }}
                      onMouseLeave={() => setActiveTooltip(null)}
                      style={{
                        gridColumn: column,
                        gridRow: 1,
                        border: (!hasTech && !isClickable)
                          ? (isAcquiringTech ? '1px solid #555' : techStyle.border)
                          : undefined
                      }}
                    >
                      {/* Glyphides : jeton Glyphide de la pile, gagné avec la technologie */}
                      {glyph && (
                        // Son infobulle remplace celle de la technologie tant que la souris est sur le jeton
                        <span className="seti-tech-card-glyph" aria-label="Jeton Glyphide de la pile" onMouseEnter={() => setActiveTooltip(null)}>
                          <GlyphToken symbol={glyph} hint="Rechercher cette technologie pour récupérer" size={32} />
                        </span>
                      )}
                      {hasExtraPv && (
                        <div className="seti-tech-card-extra-pv" aria-label="2 PV">
                          <HoverTooltip content="2 PV" nested className="help-cursor"><VictoryPointsIcon amount={2} size={22} /></HoverTooltip>
                        </div>
                      )}
                      
                      <>
                        <div className="tech-tooltip-header">
                          {/* Tuile du matériel (livret p. 17) */}
                          <TechTileIcon techId={baseId} width={22} height={31} />
                          <span className="tech-tooltip-name">
                            {topCard.name}
                          </span>
                          <span className="tech-tooltip-badge">
                            x{count}
                          </span>
                        </div>
                        
                        <div className="tech-tooltip-desc">
                          {topCard.shorttext}
                        </div>
  
                        <div className="tech-tooltip-footer">
                          {renderBonus(topCard.bonus, hasExtraPv, true)}
                        </div>
                      </>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      </div>
    </div>
  );
};

/** Mémoïsé : redessiné seulement quand ses props changent (partie, interaction…), pas à chaque rendu de BoardUI */
export const TechnologyBoardUI = React.memo(TechnologyBoardUIView);
