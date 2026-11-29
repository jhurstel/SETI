import React from 'react';
import { GlyphState, GlyphSymbol, Player } from '../../core/types';
import { GLYPH_SYMBOLS, TRANSLATION_BOTTOM_SLOTS, translationSlotOpen } from '../../core/glyphs';
import { BonusIcons } from './BonusIcons';
import { GlyphIcon } from './GlyphIcon';
import { SlotTooltip } from './SlotTooltip';
import { SLOT_COLORS } from '../styles/slotColors';
import './TranslationBoard.css';

/** Géométrie des emplacements (largeur, pas entre deux emplacements) : traits entre les rangées */
const SLOT_WIDTH = 48;
const SLOT_STEP = SLOT_WIDTH + 6;
const LINKS_WIDTH = TRANSLATION_BOTTOM_SLOTS * SLOT_STEP - 6;
const LINKS_HEIGHT = 12;

/**
 * Plateau Traduction des Glyphides : 4 emplacements en bas, 3 en haut (ouverts par les deux du dessous), chacun avec sa
 * ressource et le symbole qui y est déchiffré. L'infobulle d'un emplacement libre liste les jetons du joueur qui peuvent y
 * être posés : un clic sur l'un d'eux le déchiffre (action gratuite, commande envoyée par `onDecipher`).
 */
export const TranslationBoard: React.FC<{
  state: GlyphState;
  /** Joueur humain dont c'est le tour (déchiffrement possible) ; absent : plateau consultable */
  player?: Player;
  onDecipher?: (symbol: GlyphSymbol, slotIndex: number) => void;
  /** Infobulle où la souris peut entrer (le plateau Alien reste ouvert tant qu'elle est affichée) ; fermée après un court délai */
  showTooltip: (e: React.MouseEvent, content: React.ReactNode) => void;
  hideTooltip: () => void;
}> = ({ state, player, onDecipher, showTooltip, hideTooltip }) => {
  const deciphered = new Set(state.translation.map(slot => slot.glyph).filter(Boolean));
  // Jetons du joueur qui peuvent être déchiffrés (un symbole déjà déchiffré ne se pose plus)
  const placeable = player && onDecipher ? GLYPH_SYMBOLS.filter(symbol => player.glyphs.includes(symbol) && !deciphered.has(symbol)) : [];

  const slot = (index: number) => {
    const { reward, glyph } = state.translation[index];
    const open = translationSlotOpen(state, index);
    const free = open && !glyph;
    const highlighted = free && placeable.length > 0;
    const tooltip = () => {
      if (glyph) return <SlotTooltip status="Déchiffré" statusColor={SLOT_COLORS.neutral} value={<BonusIcons bonus={reward} size={14} empty={null} tooltips />} note="Chaque symbole de carte rapporte cette ressource" />;
      if (!open) return <SlotTooltip status="Fermé" statusColor={SLOT_COLORS.unavailable} value={<BonusIcons bonus={reward} size={14} empty={null} tooltips />} note="Les deux emplacements du dessous doivent être occupés" />;
      return (
        <div>
          <SlotTooltip status="Libre" statusColor={placeable.length > 0 ? SLOT_COLORS.available : SLOT_COLORS.neutral} value={<BonusIcons bonus={reward} size={14} empty={null} tooltips />} />
          {placeable.length > 0 ? (
            <>
              <div className="seti-translation-choice-hint">Cliquez sur un glyphe pour le déchiffrer ici :</div>
              <div className="seti-translation-choices">
                {placeable.map(symbol => (
                  <button key={symbol} type="button" className="seti-translation-choice" aria-label={`Déchiffrer le glyphe ${symbol}`}
                    onClick={() => { hideTooltip(); onDecipher!(symbol, index); }}>
                    <GlyphIcon symbol={symbol} size={26} />
                    <span>{player!.glyphs.filter(g => g === symbol).length}</span>
                  </button>
                ))}
              </div>
            </>
          ) : <div className="seti-translation-choice-hint">Aucun glyphe disponible</div>}
        </div>
      );
    };
    return (
      <div key={index} className={`seti-translation-slot ${glyph ? 'filled' : ''} ${open ? '' : 'closed'} ${highlighted ? 'seti-slot-highlight' : ''}`}
        role="group" aria-label={`Emplacement ${index + 1} du plateau Traduction : ${glyph ? `déchiffré (${glyph})` : open ? 'libre' : 'fermé'}`}
        onMouseEnter={e => showTooltip(e, tooltip())} onMouseLeave={hideTooltip}>
        {glyph ? <GlyphIcon symbol={glyph} size={28} /> : <span className="seti-translation-empty" />}
        <span className="seti-translation-reward"><BonusIcons bonus={reward} size={16} empty={null} /></span>
      </div>
    );
  };

  return (
    <div className="seti-translation-board" data-tutorial="translation-board">
      <div className="seti-translation-row top">{[4, 5, 6].map(slot)}</div>
      {/* Chaque emplacement du haut s'ouvre quand les deux du dessous sont déchiffrés : un trait vers chacun */}
      <svg className="seti-translation-links" width={LINKS_WIDTH} height={LINKS_HEIGHT} viewBox={`0 0 ${LINKS_WIDTH} ${LINKS_HEIGHT}`} style={{ width: LINKS_WIDTH, height: LINKS_HEIGHT }} aria-hidden="true">
        {[0, 1, 2].flatMap(i => [i, i + 1].map(below => (
          <line key={`${i}-${below}`} x1={SLOT_WIDTH / 2 + SLOT_STEP / 2 + i * SLOT_STEP} y1={0} x2={SLOT_WIDTH / 2 + below * SLOT_STEP} y2={LINKS_HEIGHT}
            className={state.translation[below].glyph ? 'done' : ''} />
        )))}
      </svg>
      <div className="seti-translation-row">{Array.from({ length: TRANSLATION_BOTTOM_SLOTS }, (_, i) => slot(i))}</div>
    </div>
  );
};
