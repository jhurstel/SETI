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

  /** Infobulle ouverte au survol d'un emplacement, rendue pour y cliquer */
  const hoverSlot = (n: number, showTooltip: jest.Mock) => {
    fireEvent.mouseEnter(screen.getByLabelText(new RegExp(`Emplacement ${n} du plateau Traduction`)));
    const content = showTooltip.mock.calls[showTooltip.mock.calls.length - 1][1];
    return render(<>{content}</>);
  };

  test("déchiffrer : l'infobulle d'un emplacement libre liste ses jetons, un clic déchiffre ; les emplacements du haut restent fermés", () => {
    const onDecipher = jest.fn();
    const showTooltip = jest.fn();
    const hideTooltip = jest.fn();
    const player = { glyphs: [GlyphSymbol.NUAGE, GlyphSymbol.NUAGE] } as Player;
    render(<TranslationBoard state={state()} player={player} onDecipher={onDecipher} showTooltip={showTooltip} hideTooltip={hideTooltip} />);
    expect(hoverSlot(5, showTooltip).getByText('Fermé')).toBeTruthy();
    const free = hoverSlot(1, showTooltip);
    fireEvent.click(free.getByLabelText('Déchiffrer le glyphe Nuage'));
    expect(onDecipher).toHaveBeenCalledWith(GlyphSymbol.NUAGE, 0);
    expect(hideTooltip).toHaveBeenCalled();
  });

  test("sans joueur (tour d'un autre) : plateau consultable, aucun glyphe disponible", () => {
    const filled = state();
    filled.translation[0] = { ...filled.translation[0], glyph: GlyphSymbol.LUNE };
    const showTooltip = jest.fn();
    render(<TranslationBoard state={filled} showTooltip={showTooltip} hideTooltip={jest.fn()} />);
    expect(screen.getByLabelText('Glyphe Lune')).toBeTruthy();
    expect(hoverSlot(2, showTooltip).getByText('Aucun glyphe disponible')).toBeTruthy();
  });
});
