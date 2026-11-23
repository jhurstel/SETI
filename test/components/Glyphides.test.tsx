/** @jest-environment jsdom */
import { fireEvent, render, screen } from '@testing-library/react';
import { CardNameText } from '../../src/ui/components/GlyphIcon';
import { TranslationBoard } from '../../src/ui/components/TranslationBoard';
import { GlyphState, GlyphSymbol, Player } from '../../src/core/types';
import { TRANSLATION_BOTTOM, TRANSLATION_TOP } from '../../src/core/glyphs';

const state = (): GlyphState => ({
  pile: [], onSectors: {}, onPlanets: {}, onTechStacks: {}, onBoard: { bottom: {}, infinite: {} },
  translation: [...TRANSLATION_BOTTOM[0], ...TRANSLATION_TOP[0]].map(reward => ({ reward })),
});

describe('Glyphides : noms en glyphes et plateau Traduction', () => {
  test('le nom d\'une carte Glyphides est dessiné en symboles, sans les lettres du code ; un autre nom reste en texte', () => {
    const { container } = render(<CardNameText name="TRE LN" />);
    expect(container.textContent).toBe('');
    expect(container.querySelectorAll('svg')).toHaveLength(5);
    expect(screen.getByLabelText('Glyphe Triangle')).toBeTruthy();
    const other = render(<CardNameText name="Mission Pioneer 11" />);
    expect(other.container.textContent).toBe('Mission Pioneer 11');
  });

  test('déchiffrer : choisir un de ses jetons, puis un emplacement libre ; les emplacements du haut restent fermés', () => {
    const onDecipher = jest.fn();
    const player = { glyphs: [GlyphSymbol.NUAGE, GlyphSymbol.NUAGE] } as Player;
    render(<TranslationBoard state={state()} player={player} onDecipher={onDecipher} />);
    const top = screen.getByLabelText(/Emplacement 5 du plateau Traduction/) as HTMLButtonElement;
    fireEvent.click(screen.getByLabelText('Jeton Nuage (2)'));
    expect(top.disabled).toBe(true);
    fireEvent.click(screen.getByLabelText(/Emplacement 1 du plateau Traduction/));
    expect(onDecipher).toHaveBeenCalledWith(GlyphSymbol.NUAGE, 0);
  });

  test('sans joueur (tour d\'un autre) : plateau consultable, sans jetons à déchiffrer', () => {
    const filled = state();
    filled.translation[0] = { ...filled.translation[0], glyph: GlyphSymbol.LUNE };
    render(<TranslationBoard state={filled} />);
    expect(screen.getByLabelText('Glyphe Lune')).toBeTruthy();
    expect(screen.queryByText(/Déchiffrer/)).toBeNull();
  });
});
