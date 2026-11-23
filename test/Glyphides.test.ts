import { GameSetup } from '../src/session/GameSetup';
import { GameSession } from '../src/session/GameSession';
import { viewFor } from '../src/session/PlayerView';
import { SpeciesSystem } from '../src/systems/SpeciesSystem';
import { ScanSystem } from '../src/systems/ScanSystem';
import { ProbeSystem } from '../src/systems/ProbeSystem';
import { TechnologySystem } from '../src/systems/TechnologySystem';
import { ResourceSystem } from '../src/systems/ResourceSystem';
import { CardSystem } from '../src/systems/CardSystem';
import { InteractionChoices } from '../src/engine/InteractionChoices';
import { ScoreManager } from '../src/engine/ScoreManager';
import { AIController } from '../src/ai/AIController';
import { DataLoader } from '../src/core/DataLoader';
import { cloneGame } from '../src/core/cloneGame';
import { glyphSetPoints, glyphSets, glyphState, glyphWords, isGlyphName, mostGlyphs, parseGlyphGroups, translationSlotOpen } from '../src/core/glyphs';
import { AlienBoardType, FreeActionType, Game, GamePhase, GlyphSymbol, Interaction, getInteractionLabel, LifeTraceLocation, LifeTraceType, ProbeState, TechnologyCategory } from '../src/core/types';
import { getPlayer, mockFetchFromPublic, TEST_SEED } from './helpers/gameFixture';

const P1 = 'player_0';
const { LUNE, AMPOULE, TRIANGLE, CARRE, ROND, ETOILE, NUAGE } = GlyphSymbol;

/** Partie de l'extension en cours de jeu où les Glyphides occupent le plateau Alien de gauche, découvertes */
async function glyphidesGame(discovered = true): Promise<Game> {
  const spy = mockFetchFromPublic();
  let game: Game;
  try {
    game = (await GameSetup.newGame([{ name: 'A', type: 'human' }, { name: 'B', type: 'human' }], { seed: TEST_SEED, expansion: true })).game;
  } finally {
    spy.mockRestore();
  }
  game.phase = GamePhase.PLAYING;
  game.currentPlayerIndex = 0;
  game.board.alienBoards[0].speciesId = AlienBoardType.GLYPHIDES;
  if (!discovered) return game;
  game.pendingDiscoveries = [0];
  return SpeciesSystem.resolvePendingDiscoveries(game, P1).updatedGame;
}

describe('Glyphides (extension)', () => {
  test('noms des cartes en glyphes, séries, symbole le plus présent, groupes de choix', () => {
    expect(isGlyphName('TRE LNCA')).toBe(true);
    expect(isGlyphName('TRE X')).toBe(false);
    expect(glyphWords('TR EN')).toEqual([[TRIANGLE, ROND], [ETOILE, NUAGE]]);
    expect(glyphSets([LUNE, LUNE, ETOILE, CARRE])).toEqual([3, 1]);
    expect(glyphSetPoints([LUNE, LUNE, ETOILE, CARRE])).toBe(6);
    expect(glyphSetPoints([LUNE, AMPOULE, TRIANGLE, CARRE, ROND, ETOILE, NUAGE])).toBe(20);
    expect(mostGlyphs([LUNE, LUNE, ETOILE])).toBe(2);
    expect(parseGlyphGroups('carre*2,rond|etoile*2,nuage')).toEqual([[{ symbol: CARRE, amount: 2 }, { symbol: ROND, amount: 1 }], [{ symbol: ETOILE, amount: 2 }, { symbol: NUAGE, amount: 1 }]]);
  });

  test('les 10 cartes sont lues : noms en glyphes, actions gratuites, symboles, choix, missions et fin de partie', async () => {
    const spy = mockFetchFromPublic();
    const cards = await DataLoader.loadCards('cards/glyphides.csv');
    spy.mockRestore();
    expect(cards.map(c => c.id)).toEqual(['ET.56', 'ET.57', 'ET.58', 'ET.59', 'ET.60', 'ET.61', 'ET.62', 'ET.63', 'ET.64', 'ET.65']);
    cards.forEach(card => expect(isGlyphName(card.name)).toBe(true));
    expect(cards[0].freeAction).toBe(FreeActionType.GLYPH_TRIANGLE);
    expect(cards[0].passiveEffects.map(e => e.type)).toEqual(['GLYPH_CHOICE', 'GLYPH_MOST_SYMBOL']);
    expect(cards[9].immediateEffects).toContainEqual({ type: 'GAIN', target: 'GLYPH', value: { amount: 1, scope: NUAGE } });
    expect(CardSystem.parseRewards(['etoile', '1', 'pv', '2'])).toEqual({ glyph: [{ symbol: ETOILE, amount: 1 }], pv: 2 });
  });

  test('découverte : 35 jetons posés (secteurs, planètes hors Terre, piles avec tuile 2 PV, plateau), le reste en pile', async () => {
    const game = await glyphidesGame();
    const state = glyphState(game)!;
    const posed = Object.keys(state.onSectors).length + Object.keys(state.onPlanets).length + Object.keys(state.onTechStacks).length + 6;
    expect(Object.keys(state.onSectors)).toHaveLength(8);
    expect(Object.keys(state.onPlanets)).not.toContain('earth');
    expect(Object.keys(state.onPlanets)).toHaveLength(7);
    expect(posed + state.pile.length).toBe(35);
    expect(state.translation).toHaveLength(7);
    expect(translationSlotOpen(state, 4)).toBe(false);
  });

  test('pile de technologies sans sa tuile 2 PV : pas de jeton', async () => {
    const game = await glyphidesGame(false);
    const slot = game.board.technologyBoard.categorySlots![0];
    const top = slot.technologies[0];
    slot.technologies[0] = { ...top, bonus: { ...top.bonus, pv: 0 } };
    game.pendingDiscoveries = [0];
    const discovered = SpeciesSystem.resolvePendingDiscoveries(game, P1).updatedGame;
    expect(Object.keys(glyphState(discovered)!.onTechStacks)).not.toContain(top.id.substring(0, top.id.lastIndexOf('-')));
  });

  test('gains : secteur couvert (gagnant), atterrissage sur une lune (jeton de la planète), recherche du dessus d\'une pile', async () => {
    const game = await glyphidesGame();
    const state = glyphState(game)!;
    const sector = game.board.sectors[0];
    sector.signals.forEach(s => { s.marked = true; s.markedBy = P1; });
    const covered = ScanSystem.coverSector(game, P1, sector.id);
    expect(getPlayer(covered.updatedGame, P1).glyphs).toEqual([state.onSectors[sector.id]]);
    expect(glyphState(covered.updatedGame)!.onSectors[sector.id]).toBeUndefined();
    expect(covered.logs.some(l => l.startsWith('gagne le jeton Glyphe'))).toBe(true);

    const jupiter = state.onPlanets.jupiter;
    expect(SpeciesSystem.takeGlyph(game, P1, 'onPlanets', 'jupiter')).toBe(`gagne le jeton Glyphe ${jupiter}`);
    expect(SpeciesSystem.takeGlyph(game, P1, 'onPlanets', 'jupiter')).toBeUndefined();

    const fresh = await glyphidesGame();
    const tech = TechnologySystem.acquirableTechs(fresh, P1).find(t => glyphState(fresh)!.onTechStacks[t.id.substring(0, t.id.lastIndexOf('-'))])!;
    const acquired = TechnologySystem.acquireTechnology(fresh, P1, tech, tech.type === TechnologyCategory.COMPUTING ? 1 : undefined);
    expect(getPlayer(acquired.updatedGame, P1).glyphs).toHaveLength(1);
    expect(acquired.historyEntries[0].message).toContain('le jeton Glyphe');
  });

  test('orbite et atterrissage : la planète (ou celle de la lune) rapporte son jeton', async () => {
    const game = await glyphidesGame();
    const symbol = glyphState(game)!.onPlanets.mars;
    const player = getPlayer(game, P1);
    // Mars est en B1 (niveau 2) au départ
    player.probes = [{ id: 'p', ownerId: P1, position: { x: 0, y: 0 }, solarPosition: { disk: 'B', sector: 1, level: 2 }, state: ProbeState.IN_SOLAR_SYSTEM, isOrbiter: false, isLander: false }];
    game.board.solarSystem.probes = structuredClone(player.probes);
    const moon = ProbeSystem.landProbe(game, P1, 'p', 'phobosdeimos', true);
    expect(getPlayer(moon.updatedGame, P1).glyphs).toEqual([symbol]);
    const orbit = ProbeSystem.orbitProbe(game, P1, 'p', 'mars', undefined, true);
    expect(getPlayer(orbit.updatedGame, P1).glyphs).toEqual([symbol]);
  });

  test('piste : 7 PV et le jeton du bas ; emplacement infini réapprovisionné, puis vide quand la pile l\'est', async () => {
    const game = await glyphidesGame();
    const state = glyphState(game)!;
    const bottom = state.onBoard.bottom[LifeTraceType.RED]!;
    const score = getPlayer(game, P1).score;
    const first = SpeciesSystem.placeLifeTrace(game, 0, LifeTraceType.RED, P1, 'seq', LifeTraceLocation.SPECIES, 0);
    expect(getPlayer(first.updatedGame, P1).glyphs).toEqual([bottom]);
    expect(getPlayer(first.updatedGame, P1).score).toBe(score + 7);

    const infinite = state.onBoard.infinite[LifeTraceType.BLUE]!;
    const nextInPile = state.pile[0];
    const res = SpeciesSystem.takeBoardGlyph(cloneGame(game), P1, LifeTraceType.BLUE, true);
    expect(res).toBe(`gagne le jeton Glyphe ${infinite}`);
    const emptied = cloneGame(game);
    glyphState(emptied)!.pile = [];
    SpeciesSystem.takeBoardGlyph(emptied, P1, LifeTraceType.BLUE, true);
    expect(glyphState(emptied)!.onBoard.infinite[LifeTraceType.BLUE]).toBeUndefined();
    expect(SpeciesSystem.takeBoardGlyph(emptied, P1, LifeTraceType.BLUE, true)).toBeUndefined();
    expect(nextInPile).toBeDefined();
  });

  test('déchiffrer : refus motivés, ressource gagnée, emplacement du haut ouvert par les deux du dessous', async () => {
    const game = await glyphidesGame();
    getPlayer(game, P1).glyphs = [NUAGE, ETOILE, ETOILE, LUNE];
    const decipher = (g: Game, symbol: GlyphSymbol, slotIndex: number) => GameSession.dispatch(g, P1, { type: 'DECIPHER_GLYPH', symbol, slotIndex });
    expect(decipher(game, CARRE, 0).error).toBe("Vous n'avez pas ce jeton Glyphe");
    expect(decipher(game, NUAGE, 4).error).toBe('Les deux emplacements du dessous doivent être occupés');
    expect(decipher(game, NUAGE, 9).error).toBe('Emplacement inconnu');
    const before = cloneGame(game);
    const first = decipher(game, NUAGE, 0);
    expect(first.error).toBeUndefined();
    expect(game).toEqual(before);
    expect(getPlayer(first.game, P1).glyphs).toEqual([ETOILE, ETOILE, LUNE]);
    expect(first.entries[0].message).toContain('déchiffre');
    expect(decipher(first.game, ETOILE, 0).error).toBe('Emplacement déjà occupé');
    const second = decipher(first.game, ETOILE, 1);
    expect(decipher(second.game, ETOILE, 2).error).toBe('Ce symbole est déjà déchiffré');
    expect(translationSlotOpen(glyphState(second.game)!, 4)).toBe(true);
    expect(decipher(second.game, LUNE, 4).error).toBeUndefined();
    const undiscovered = await glyphidesGame(false);
    getPlayer(undiscovered, P1).glyphs = [NUAGE];
    expect(decipher(undiscovered, NUAGE, 0).error).toBe("Les Glyphides n'ont pas été découverts");
  });

  test('symboles des cartes : ressource de l\'emplacement déchiffré, rien sinon (avec avertissement)', async () => {
    const game = await glyphidesGame();
    getPlayer(game, P1).glyphs = [CARRE];
    const deciphered = SpeciesSystem.decipherGlyph(game, P1, CARRE, 2).updatedGame;
    const reward = glyphState(deciphered)!.translation[2].reward;
    const before = getPlayer(deciphered, P1);
    const res = ResourceSystem.processBonuses({ glyph: [{ symbol: CARRE, amount: 2 }, { symbol: ROND, amount: 1 }] }, cloneGame(deciphered), P1, 'test', 'seq');
    const after = getPlayer(res.updatedGame, P1);
    const gained = (Object.keys(reward) as (keyof typeof reward)[])[0];
    if (gained === 'pv') expect(after.score).toBe(before.score + 6);
    expect(res.logs).toContain(`${ROND} non déchiffré : aucun gain`);
    expect(ResourceSystem.lostBonusWarning(deciphered, P1, { glyph: [{ symbol: ROND, amount: 1 }] })).toContain("n'est pas encore déchiffré");
    expect(ResourceSystem.lostBonusWarning(deciphered, P1, { glyph: [{ symbol: CARRE, amount: 1 }] })).toBeNull();
  });

  test('choix « A OU B » : groupe choisi par le joueur, par la session, ou simulé par un robot', async () => {
    const game = await glyphidesGame();
    const choice: Interaction<'CHOOSING_GLYPH_GROUP'> = { type: 'CHOOSING_GLYPH_GROUP', groups: parseGlyphGroups('carre*2,rond|etoile*2,nuage'), cardName: 'NACR', sequenceId: 'seq' };
    const res = InteractionChoices.chooseGlyphGroup(game, P1, choice, 1);
    expect(res.historyEntries[0].message).toContain('choisit 2 Etoile et 1 Nuage');
    expect(getInteractionLabel(choice)).toContain('NACR');
    expect(InteractionChoices.chooseGlyphGroup(game, P1, choice, 5).error).toBe('Choix indisponible');
    const viaSession = GameSession.dispatch({ ...game, interaction: choice }, P1, { type: 'CHOOSE', choice: { kind: 'MENU', index: 0 } });
    expect(viaSession.error).toBeUndefined();
    const robot = { ...getPlayer(game, P1), type: 'robot' as const, aiDifficulty: 'EXPERT' as const };
    game.players[0] = robot;
    const robotRes = AIController.processInteractionQueue(game, [choice], 'seq', robot);
    expect(robotRes.historyEntries[0].message).toContain('choisit');
  });

  test('décompte : séries des jetons non posés, cartes de fin de partie ET.56 et ET.64', async () => {
    const game = await glyphidesGame();
    const player = getPlayer(game, P1);
    player.glyphs = [LUNE, LUNE, ETOILE, CARRE];
    const spy = mockFetchFromPublic();
    const cards = await DataLoader.loadCards('cards/glyphides.csv');
    spy.mockRestore();
    const details = { objectiveTiles: [], missionEndGame: [], speciesBonuses: [] as string[], danger: [] };
    const without = ScoreManager.calculateFinalScore(game, P1, details);
    expect(without.speciesBonuses).toBe(6);
    expect(details.speciesBonuses[0]).toContain('Glyphides');
    player.playedCards.push(cards[0], cards[8]);
    const withCards = ScoreManager.calculateFinalScore(game, P1);
    // ET.56 : 3 PV × 2 lunes ; ET.64 : 1 PV × 3 (plus grande série)
    expect(withCards.missionEndGame - without.missionEndGame).toBe(9);
  });

  test('vue en ligne : la pile face cachée ne montre que son nombre de jetons', async () => {
    const game = await glyphidesGame();
    const view = viewFor(game, P1);
    const viewed = view.species.find(s => s.name === AlienBoardType.GLYPHIDES)!.glyphs!;
    expect(viewed.pile).toHaveLength(glyphState(game)!.pile.length);
    expect(new Set(viewed.pile).size).toBe(1);
  });
});
