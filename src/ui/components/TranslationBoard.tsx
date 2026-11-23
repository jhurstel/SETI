import React, { useState } from 'react';
import { GlyphState, GlyphSymbol, Player } from '../../core/types';
import { GLYPH_SYMBOLS, TRANSLATION_BOTTOM_SLOTS, translationSlotOpen } from '../../core/glyphs';
import { BonusIcons } from './BonusIcons';
import { GlyphIcon } from './GlyphIcon';
import { HoverTooltip } from './HoverTooltip';
import './TranslationBoard.css';

/**
 * Plateau Traduction des Glyphides : 4 emplacements en bas, 3 en haut (ouverts par les deux du dessous), chacun avec sa
 * ressource et le symbole qui y est déchiffré. Pendant son tour, le joueur choisit un de ses jetons puis un emplacement
 * permis : déchiffrer (action gratuite, commande envoyée par `onDecipher`).
 */
export const TranslationBoard: React.FC<{
  state: GlyphState;
  /** Joueur humain dont c'est le tour (déchiffrement possible) ; absent : plateau consultable */
  player?: Player;
  onDecipher?: (symbol: GlyphSymbol, slotIndex: number) => void;
}> = ({ state, player, onDecipher }) => {
  const [selected, setSelected] = useState<GlyphSymbol>();
  const deciphered = new Set(state.translation.map(slot => slot.glyph).filter(Boolean));
  const own = player ? GLYPH_SYMBOLS.filter(symbol => player.glyphs.includes(symbol)) : [];
  const canPlace = (index: number) => !!selected && !!onDecipher && !state.translation[index].glyph && translationSlotOpen(state, index) && !deciphered.has(selected);

  const slot = (index: number) => {
    const { reward, glyph } = state.translation[index];
    const open = translationSlotOpen(state, index);
    const clickable = canPlace(index);
    const status = glyph ? `Déchiffré : ${glyph}` : open ? 'Libre' : 'Fermé : les deux emplacements du dessous doivent être occupés';
    return (
      <HoverTooltip key={index} content={<div><strong>{status}</strong><div>Rapporte <BonusIcons bonus={reward} size={14} empty={null} /> en déchiffrant, puis à chaque symbole de carte</div></div>}>
        <button type="button" className={`seti-translation-slot ${glyph ? 'filled' : ''} ${open ? '' : 'closed'} ${clickable ? 'clickable seti-slot-highlight' : ''}`}
          disabled={!clickable} onClick={() => { if (clickable) { onDecipher!(selected!, index); setSelected(undefined); } }}
          aria-label={`Emplacement ${index + 1} du plateau Traduction : ${status}`}>
          {glyph ? <GlyphIcon symbol={glyph} size={20} /> : <span className="seti-translation-empty" />}
          <span className="seti-translation-reward"><BonusIcons bonus={reward} size={12} empty={null} /></span>
        </button>
      </HoverTooltip>
    );
  };

  return (
    <div className="seti-translation-board" data-tutorial="translation-board">
      <div className="seti-translation-title">Plateau Traduction</div>
      <div className="seti-translation-row top">{[4, 5, 6].map(slot)}</div>
      <div className="seti-translation-row">{Array.from({ length: TRANSLATION_BOTTOM_SLOTS }, (_, i) => slot(i))}</div>
      {own.length > 0 && onDecipher && (
        <div className="seti-translation-tokens">
          <span className="seti-translation-hint">{selected ? 'Choisissez un emplacement' : 'Déchiffrer : choisissez un jeton'}</span>
          {own.map(symbol => (
            <button key={symbol} type="button" className={`seti-translation-token ${selected === symbol ? 'selected' : ''}`}
              disabled={deciphered.has(symbol)} onClick={() => setSelected(selected === symbol ? undefined : symbol)}
              aria-label={`Jeton ${symbol} (${player!.glyphs.filter(g => g === symbol).length})`}>
              <GlyphIcon symbol={symbol} size={20} dimmed={deciphered.has(symbol)} />
              <span>{player!.glyphs.filter(g => g === symbol).length}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
