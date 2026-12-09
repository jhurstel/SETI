import React from 'react';
import { ArkhosState, ExplorationCard } from '../../core/types';
import { explorationName } from '../../core/arkhos';
import { BonusIcons } from './BonusIcons';
import { ExplorationSymbol } from './ArkhosIcons';
import { HoverTooltip } from './HoverTooltip';
import { DeckPile } from './CardBack';

import './ArkhosBoard.css';

/**
 * Croiseur d'Arkhos à la dérive, façon space opera : coque en coin effilée, superstructure étagée, réacteurs encore
 * rougeoyants, brèche fumante, feux de détresse ; illustration des cartes Exploration
 */
const DerelictShip: React.FC = () => {
  const id = React.useId().replace(/:/g, '');
  return (
    <svg className="seti-exploration-ship" viewBox="0 0 200 120" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-hull`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c9d3df" />
          <stop offset="0.45" stopColor="#8794a6" />
          <stop offset="1" stopColor="#3b4555" />
        </linearGradient>
        <linearGradient id={`${id}-deck`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e3e9f0" />
          <stop offset="1" stopColor="#97a4b6" />
        </linearGradient>
        <radialGradient id={`${id}-engine`}>
          <stop offset="0" stopColor="#fff4d6" />
          <stop offset="0.35" stopColor="#ff9a4a" />
          <stop offset="1" stopColor="rgba(255, 90, 40, 0)" />
        </radialGradient>
        <radialGradient id={`${id}-smoke`}>
          <stop offset="0" stopColor="rgba(180, 190, 205, 0.55)" />
          <stop offset="1" stopColor="rgba(180, 190, 205, 0)" />
        </radialGradient>
      </defs>
      <g transform="rotate(-14 100 62)">
        {/* Réacteurs : halo orangé affaibli */}
        <circle cx="30" cy="56" r="13" fill={`url(#${id}-engine)`} opacity="0.85" />
        <circle cx="30" cy="70" r="10" fill={`url(#${id}-engine)`} opacity="0.6" />
        <rect x="30" y="50" width="10" height="26" rx="2" fill="#2a3240" stroke="#11161e" strokeWidth="1" />
        {/* Coque principale en coin, nez effilé */}
        <path d="M38 46 L120 40 L186 62 L120 84 L38 78 Z" fill={`url(#${id}-hull)`} stroke="#11161e" strokeWidth="1.3" strokeLinejoin="round" />
        {/* Arête dorsale et lignes de panneaux */}
        <path d="M38 62 L186 62" stroke="#dfe6ef" strokeWidth="0.8" opacity="0.7" />
        <path d="M60 45 L60 79 M82 43.5 L82 80.5 M104 42 L104 82 M140 47 L140 77 M160 54 L160 70" stroke="#4b5667" strokeWidth="0.7" />
        {/* Superstructure étagée et pont */}
        <path d="M58 44 L66 32 L104 30 L112 41 Z" fill={`url(#${id}-deck)`} stroke="#11161e" strokeWidth="1" strokeLinejoin="round" />
        <path d="M74 31 L78 23 L96 22 L100 30 Z" fill="#b7c3d2" stroke="#11161e" strokeWidth="1" strokeLinejoin="round" />
        <rect x="80" y="24.5" width="14" height="2.4" rx="1" fill="#7fd3ff" opacity="0.8" />
        <path d="M86 22 L86 14 M90 22 L91 16" stroke="#c9d3df" strokeWidth="1" />
        {/* Ailerons : celui du bas arraché */}
        <path d="M70 79 L60 96 L84 81 Z" fill="#6f7b8d" stroke="#11161e" strokeWidth="1" strokeLinejoin="round" />
        {/* Hublots, la plupart éteints */}
        {[66, 74, 90, 98, 120, 128, 146].map((x, i) => (
          <rect key={x} x={x} y="66" width="3" height="1.6" fill={i % 3 === 1 ? '#ffd88a' : '#2b3442'} />
        ))}
        {/* Brèche et fumée */}
        <path d="M122 46 L130 54 L124 58 L134 64 L127 70" fill="none" stroke="#0d1117" strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M126 55 L130 58" stroke="#ff8a3c" strokeWidth="1.2" />
        <circle cx="136" cy="40" r="9" fill={`url(#${id}-smoke)`} />
        <circle cx="146" cy="32" r="12" fill={`url(#${id}-smoke)`} />
        {/* Feux de détresse */}
        <circle cx="186" cy="62" r="1.8" fill="#ff4d4d" />
        <circle cx="66" cy="32" r="1.4" fill="#ff4d4d" />
      </g>
      {/* Débris : morceau d'aileron et éclats */}
      <g fill="#6f7b8d" stroke="#11161e" strokeWidth="0.6">
        <path d="M146 96 L160 90 L156 102 Z" transform="rotate(25 153 96)" />
        <path d="M24 100 l5 -3 l3 4 l-5 2 z" />
        <path d="M176 22 l4 -2 l2 4 l-4 1 z" />
        <path d="M14 30 l3 -1 l1 3 l-3 1 z" />
      </g>
    </svg>
  );
};

/** Chevron qui suit le symbole d'exploration : « donne » */
const Chevron: React.FC = () => (
  <svg className="seti-exploration-chevron" viewBox="0 0 10 16" aria-hidden="true">
    <path d="M2 2 L8 8 L2 14" fill="none" stroke="#4a5263" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/**
 * Carte Exploration au format d'une carte (taille d'une carte de la documentation) : récompense mineure en haut, vaisseau
 * perdu dans l'espace au milieu, récompense majeure en bas ; symbole et chevron devant les bonus (même sur deux lignes),
 * numéro en bas à droite
 */
export const ExplorationCardLarge: React.FC<{ card: ExplorationCard }> = ({ card }) => (
  <div className="card-face large seti-exploration-large" aria-label={explorationName(card)}>
    <span className="seti-exploration-large-band minor">
      <ExplorationSymbol kind="minor" size={30} /><Chevron />
      <span className="seti-exploration-large-gains"><BonusIcons bonus={card.minor} size={24} empty={null} /></span>
    </span>
    <span className="seti-exploration-large-space"><DerelictShip /></span>
    <span className="seti-exploration-large-band major">
      <ExplorationSymbol kind="major" size={30} /><Chevron />
      <span className="seti-exploration-large-gains"><BonusIcons bonus={card.major} size={24} empty={null} /></span>
    </span>
    <span className="seti-exploration-large-number">{card.id.replace(/^EXP\./, '')}</span>
  </div>
);

/**
 * Paquet Exploration d'Arkhos : dos avec le nombre de cartes (et celles mises de côté), défausse avec la dernière carte
 * révélée ; toutes les cartes révélées en infobulle
 */
export const ArkhosBoard: React.FC<{ state: ArkhosState }> = ({ state }) => {
  const last = state.discard[state.discard.length - 1];
  const deckTooltip = <div>{state.deck.length} carte{state.deck.length > 1 ? 's' : ''} restante{state.deck.length > 1 ? 's' : ''}</div>;
  // Défausse : les cartes révélées seules, la dernière en premier, en vraies cartes réduites
  const discardTooltip = state.discard.length === 0 ? null : (
    <div className="seti-arkhos-discard-list">{[...state.discard].reverse().map(card => <span key={card.id} className="seti-exploration-mini tooltip"><ExplorationCardLarge card={card} /></span>)}</div>
  );
  return (
    // Même gabarit que la pioche et la rangée des autres espèces : dos empilés, puis la défausse (contour vide sans carte)
    <div className="seti-card-row-content alien-species-card-area seti-arkhos-board" data-tutorial="arkhos-board">
      <HoverTooltip content={deckTooltip} nested className="help-cursor">
        <DeckPile count={state.deck.length} className="seti-deck-card alien-small-card" />
      </HoverTooltip>
      <HoverTooltip content={discardTooltip} nested className="help-cursor">
        {/* Défausse empilée comme la pioche (jusqu'à 3 épaisseurs), la dernière carte révélée dessus, en vraie carte réduite */}
        {last
          ? (
            <div className={`seti-common-card alien-small-card seti-arkhos-discard seti-deck-pile stack-${Math.min(state.discard.length - 1, 2)}`}>
              <span className="seti-exploration-mini board"><ExplorationCardLarge card={last} /></span>
              <span className="seti-deck-pile-count">{state.discard.length}</span>
            </div>
          )
          : <div className="seti-common-card alien-small-card seti-arkhos-discard empty"><span className="seti-arkhos-empty">Défausse</span></div>}
      </HoverTooltip>
    </div>
  );
};
