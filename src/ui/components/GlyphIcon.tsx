import React from 'react';
import { GlyphSymbol } from '../../core/types';
import { glyphWords, isGlyphName } from '../../core/glyphs';
import { HoverTooltip } from './HoverTooltip';

/** Couleur de fond de chaque symbole (jetons Glyphe du livret) */
export const GLYPH_COLORS: Record<GlyphSymbol, string> = {
  [GlyphSymbol.LUNE]: '#8d949e',
  [GlyphSymbol.AMPOULE]: '#e3b21b',
  [GlyphSymbol.TRIANGLE]: '#e5761d',
  [GlyphSymbol.CARRE]: '#7a3db0',
  [GlyphSymbol.ROND]: '#c8303a',
  [GlyphSymbol.ETOILE]: '#2178c0',
  [GlyphSymbol.NUAGE]: '#2c9a5c',
};

/** Écusson d'un jeton (haut droit aux coins arrondis, bas en pointe arrondie), cadre 0 0 40 44 */
const SHIELD = 'M6 4 Q4 4 4 7 V22 Q4 34 20 41 Q36 34 36 22 V7 Q36 4 34 4 Q27 7 20 4 Q13 7 6 4 Z';

/** Tracé d'un symbole (cadre 0 0 40 44) : blanc au centre de l'écusson, à sa couleur sur une carte (GlyphCardSymbol) */
export const GlyphSymbolPath: React.FC<{ symbol: GlyphSymbol; color?: string }> = ({ symbol, color = '#fff' }) => {
  const stroke = { fill: 'none', stroke: color, strokeWidth: 2.6, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  switch (symbol) {
    case GlyphSymbol.LUNE: return <path d="M24 12 A9 9 0 1 0 24 30 A7 7 0 1 1 24 12 Z" {...stroke} />;
    case GlyphSymbol.AMPOULE: return <path d="M16 25 Q11 21 11 17 A9 9 0 0 1 29 17 Q29 21 24 25 V28 H16 Z M17 31 H23" {...stroke} />;
    case GlyphSymbol.TRIANGLE: return <path d="M20 11 L30 29 H10 Z" {...stroke} />;
    case GlyphSymbol.CARRE: return <rect x={12} y={13} width={16} height={16} rx={1.5} {...stroke} />;
    case GlyphSymbol.ROND: return <circle cx={20} cy={21} r={8.5} {...stroke} />;
    case GlyphSymbol.ETOILE: return <path d="M20 10 L22.9 17.6 L31 18 L24.7 23.1 L26.8 31 L20 26.5 L13.2 31 L15.3 23.1 L9 18 L17.1 17.6 Z" {...stroke} />;
    case GlyphSymbol.NUAGE: return <path d="M13 28 A5 5 0 0 1 13 18 A7 7 0 0 1 26 15 A5.5 5.5 0 0 1 28 28 Z" {...stroke} />;
  }
};

/**
 * Jeton Glyphe (Glyphides) : écusson à la couleur du symbole, symbole blanc ; sans symbole, le dos commun
 * (écusson vert aux volutes claires, d'après la fiche de l'espèce du livret de l'extension, page 3)
 */
export const GlyphIcon: React.FC<{ symbol?: GlyphSymbol; size?: number; dimmed?: boolean }> = ({ symbol, size = 22, dimmed = false }) => (
  <svg width={size * 40 / 44} height={size} viewBox="0 0 40 44" className={`icon-inline ${dimmed ? 'seti-glyph-dimmed' : ''}`} aria-label={symbol ? `Glyphe ${symbol}` : 'Jeton Glyphe face cachée'}>
    {symbol ? (
      <>
        <path d={SHIELD} fill={GLYPH_COLORS[symbol]} stroke="#1b1f26" strokeWidth={1.5} />
        <path d="M8 7 Q14 9 20 7 Q26 9 32 7" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth={1.2} />
        <GlyphSymbolPath symbol={symbol} />
      </>
    ) : (
      <>
        <path d={SHIELD} fill="#1f7a3e" stroke="#0e3a1d" strokeWidth={1.5} />
        <g fill="none" stroke="#a8f0b8" strokeWidth={1.6} strokeLinecap="round" opacity={0.9}>
          <ellipse cx={20} cy={21} rx={10} ry={4.5} transform="rotate(-30 20 21)" />
          <ellipse cx={20} cy={21} rx={10} ry={4.5} transform="rotate(30 20 21)" />
          <ellipse cx={20} cy={21} rx={10} ry={4.5} transform="rotate(90 20 21)" />
        </g>
        <circle cx={20} cy={21} r={2.6} fill="#e8ffe9" />
      </>
    )}
  </svg>
);

/** Nom d'une carte Glyphides dessiné en glyphes (mots séparés) ; un autre nom reste en texte */
export const CardNameText: React.FC<{ name: string; size?: number }> = ({ name, size = 12 }) => {
  if (!isGlyphName(name)) return <>{name}</>;
  return (
    <span className="seti-glyph-name" aria-label={`Nom en glyphes : ${name}`}>
      {glyphWords(name).map((word, i) => (
        <span key={i} className="seti-glyph-word">{word.map((symbol, j) => <GlyphIcon key={j} symbol={symbol} size={size} />)}</span>
      ))}
    </span>
  );
};

/** Infobulle d'un jeton Glyphide posé sur un plateau : « Jeton Glyphide », puis comment le récupérer en italique */
export const GlyphTokenCaption: React.FC<{ hint: string }> = ({ hint }) => (
  <div className="seti-glyph-token-tooltip">
    <div className="seti-glyph-token-title">Jeton Glyphide</div>
    <div className="seti-glyph-token-hint">{hint}</div>
  </div>
);

/** Jeton Glyphide posé sur un plateau (planète, secteur), avec son infobulle */
export const GlyphToken: React.FC<{ symbol: GlyphSymbol; hint: string; size?: number; className?: string; nested?: boolean }> = ({ symbol, hint, size = 22, className, nested }) => (
  <HoverTooltip content={<GlyphTokenCaption hint={hint} />} className={`seti-glyph-token help-cursor ${className ?? ''}`} nested={nested}>
    <GlyphIcon symbol={symbol} size={size} />
  </HoverTooltip>
);
