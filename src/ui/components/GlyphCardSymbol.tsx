import React from 'react';
import { Bonus, GlyphSymbol } from '../../core/types';
import { useGlyphReward } from '../glyphRewards';
import { ResourceIcon, VictoryPointsIcon } from './GameIcons';
import { GLYPH_COLORS, GlyphSymbolPath } from './GlyphIcon';

/** Ressource d'un emplacement du plateau Traduction en petit (badge du symbole) */
const RewardBadge: React.FC<{ reward: Bonus; size: number }> = ({ reward, size }) => {
  if (reward.pv) return <VictoryPointsIcon amount={reward.pv} size={size} />;
  const kind = reward.credits ? 'credit' : reward.energy ? 'energy' : reward.media ? 'media' : reward.data ? 'data' : reward.card ? 'card' : reward.signalToken ? 'signalToken' : undefined;
  return kind ? <ResourceIcon kind={kind} size={size} /> : null;
};

/**
 * Symbole Glyphe d'une carte : la ressource de l'emplacement où ce symbole est déchiffré, pas un jeton. Dessiné seul, à sa
 * couleur, dans le contour en pointillés d'un emplacement du plateau Traduction (l'écusson reste aux jetons) ; en partie,
 * la ressource qu'il rapporte en petit dans le coin, ou « ? » et estompé tant qu'il n'est pas déchiffré.
 */
export const GlyphCardSymbol: React.FC<{ symbol: GlyphSymbol; size?: number }> = ({ symbol, size = 22 }) => {
  const { reward, deciphered } = useGlyphReward(symbol);
  const color = GLYPH_COLORS[symbol];
  return (
    <span className={`seti-glyph-card-symbol${deciphered === false ? ' undeciphered' : ''}`} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox="0 0 40 40" aria-label={`Symbole ${symbol}`}>
        <rect x={2.5} y={2.5} width={35} height={35} rx={8} fill={color} fillOpacity={0.16} stroke={color} strokeWidth={2.2} strokeDasharray="4 3" />
        <g transform="translate(0 -1)"><GlyphSymbolPath symbol={symbol} color={color} /></g>
      </svg>
      {reward && <span className="seti-glyph-card-reward"><RewardBadge reward={reward} size={Math.max(10, Math.round(size * 0.55))} /></span>}
      {deciphered === false && <span className="seti-glyph-card-unknown">?</span>}
    </span>
  );
};
