import { AMOEBA_SECTIONS, AMOEBA_START_SLOTS, amoebaOf, amoebaState, mutateOrganelles, nextAmoebaSlot, sectionOrganelles } from '../src/core/amoeba';
import { AlienBoardType, Game, GamePhase, LifeTraceLocation, LifeTraceType, Organelle } from '../src/core/types';
import { getPlayer, makeCard } from './helpers/gameFixture';
import { ResourceSystem } from '../src/systems/ResourceSystem';
import { InteractionChoices } from '../src/engine/InteractionChoices';
import { GameSession } from '../src/session/GameSession';
import { AIController } from '../src/ai/AIController';
import { CardSystem } from '../src/systems/CardSystem';
import { DataLoader } from '../src/core/DataLoader';
import { ScoreManager } from '../src/engine/ScoreManager';
import { mockFetchFromPublic as mockFetch } from './helpers/gameFixture';
import { Interaction, getInteractionLabel } from '../src/core/types';
import { cloneGame as copyGame } from '../src/core/cloneGame';
import { GameSetup } from '../src/session/GameSetup';
import { SpeciesSystem } from '../src/systems/SpeciesSystem';
import { cloneGame } from '../src/core/cloneGame';
import { BoardManager } from '../src/engine/Board';
import { mockFetchFromPublic, TEST_SEED } from './helpers/gameFixture';

const P1 = 'player_0';

/** Partie de l'extension en cours de jeu où l'Amibe occupe le plateau Alien de gauche ; découverte si demandé */
async function amoebaGame(discovered = true, seed = TEST_SEED): Promise<Game> {
  const spy = mockFetchFromPublic();
  let game: Game;
  try {
    game = (await GameSetup.newGame([{ name: 'A', type: 'human' }, { name: 'B', type: 'human' }], { seed, expansion: true })).game;
  } finally {
    spy.mockRestore();
  }
  game.phase = GamePhase.PLAYING;
  game.currentPlayerIndex = 0;
  game.board.alienBoards[0].speciesId = AlienBoardType.AMIBE;
  if (!discovered) return game;
  game.pendingDiscoveries = [0];
  return SpeciesSystem.resolvePendingDiscoveries(game, P1).updatedGame;
}

const { RED, YELLOW, BLUE } = LifeTraceType;

/** Organite de test : son identifiant suffit, son bonus est quelconque */
const org = (id: string): Organelle => ({ id, bonus: { pv: 1 } });
/** Plateau de 9 emplacements, organites aux emplacements donnés */
const board = (placed: Record<number, string>): (Organelle | null)[] =>
  Array.from({ length: 9 }, (_, slot) => (placed[slot] ? org(placed[slot]) : null));
/** Emplacement de chaque organite */
const where = (slots: (Organelle | null)[]) => Object.fromEntries(slots.flatMap((o, slot) => (o ? [[o.id, slot]] : [])));

describe('Amibe : plateau des organites (règles pures)', () => {
  test('sections : jaune en haut, bleue en bas à droite, rouge en bas à gauche (2 extérieurs + 1 intérieur chacune)', () => {
    expect([0, 1, 6].map(s => AMOEBA_SECTIONS[s])).toEqual([YELLOW, YELLOW, YELLOW]);
    expect([2, 3, 7].map(s => AMOEBA_SECTIONS[s])).toEqual([BLUE, BLUE, BLUE]);
    expect([4, 5, 8].map(s => AMOEBA_SECTIONS[s])).toEqual([RED, RED, RED]);
  });

  test('sens de mutation : horaire sur le cercle extérieur, antihoraire sur le cercle intérieur', () => {
    expect([0, 1, 2, 3, 4, 5].map(nextAmoebaSlot)).toEqual([1, 2, 3, 4, 5, 0]);
    expect([6, 8, 7].map(nextAmoebaSlot)).toEqual([8, 7, 6]);
  });

  test('départ : extérieurs rouges et jaunes, intérieur bleu', () => {
    expect([...AMOEBA_START_SLOTS].sort()).toEqual([0, 1, 4, 5, 7]);
    expect(AMOEBA_SECTIONS[7]).toBe(BLUE);
  });

  test('organites d\'une section, avec leur emplacement', () => {
    const state = { slots: board({ 0: 'a', 1: 'b', 2: 'c', 6: 'd' }) };
    expect(sectionOrganelles(state, YELLOW).map(o => [o.slot, o.organelle.id])).toEqual([[0, 'a'], [1, 'b'], [6, 'd']]);
    expect(sectionOrganelles(state, RED)).toEqual([]);
  });

  describe('mutation', () => {
    test('emplacement suivant libre : l\'organite s\'y place, le plateau reçu est intact', () => {
      const slots = board({ 0: 'a' });
      expect(where(mutateOrganelles(slots, ['a']))).toEqual({ a: 1 });
      expect(where(slots)).toEqual({ a: 0 });
    });

    test('organite immobile sur l\'emplacement suivant : il est sauté', () => {
      expect(where(mutateOrganelles(board({ 0: 'a', 1: 'b' }), ['a']))).toEqual({ a: 2, b: 1 });
      // Plusieurs emplacements occupés à la suite
      expect(where(mutateOrganelles(board({ 0: 'a', 1: 'b', 2: 'c' }), ['a']))).toEqual({ a: 3, b: 1, c: 2 });
    });

    test('deux voisins mutent ensemble : le premier prend la place libérée par le second', () => {
      expect(where(mutateOrganelles(board({ 0: 'a', 1: 'b' }), ['a', 'b']))).toEqual({ a: 1, b: 2 });
    });

    test('cercle intérieur, sens antihoraire ; un organite ne change jamais de cercle', () => {
      expect(where(mutateOrganelles(board({ 7: 'a' }), ['a']))).toEqual({ a: 6 });
      expect(where(mutateOrganelles(board({ 5: 'a', 6: 'b' }), ['a', 'b']))).toEqual({ a: 0, b: 8 });
    });

    test('changement de section : du second emplacement jaune à la section bleue', () => {
      const slots = mutateOrganelles(board({ 1: 'a' }), ['a']);
      expect(sectionOrganelles({ slots }, BLUE).map(o => o.organelle.id)).toEqual(['a']);
    });

    test('cercle plein qui mute en entier : chacun prend la place du suivant', () => {
      expect(where(mutateOrganelles(board({ 6: 'a', 7: 'b', 8: 'c' }), ['a', 'b', 'c']))).toEqual({ a: 8, b: 6, c: 7 });
    });
  });

  describe('espèce et découverte', () => {
    test("tirée seulement avec l'extension : 8 espèces possibles avec l'option, jamais sans", () => {
      const drawn = (expansion: boolean) => new Set(Array.from({ length: 200 }, () => BoardManager.createInitialBoard(expansion).alienBoards.map(b => b.speciesId)).flat());
      expect(drawn(true).has(AlienBoardType.AMIBE)).toBe(true);
      expect(drawn(true).size).toBe(8);
      expect(drawn(false).has(AlienBoardType.AMIBE)).toBe(false);
    });

    test('pistes de 4 cases sans emplacement infini, 10 cartes Alien (ET.66 à ET.75)', async () => {
      const species = amoebaOf(await amoebaGame(false))!;
      expect(species.fixedSlots.redlifetrace).toEqual([
        { pv: 1, speciesCard: 1, amoebaSection: RED }, { speciesCard: 1, amoebaSection: RED }, { pv: 1, amoebaSection: RED }, { amoebaSection: RED },
      ]);
      expect(SpeciesSystem.hasInfiniteSlot(species, BLUE)).toBe(false);
      expect(species.cards.map(c => c.id).sort()).toEqual(['ET.66', 'ET.67', 'ET.68', 'ET.69', 'ET.70', 'ET.71', 'ET.72', 'ET.73', 'ET.74', 'ET.75']);
      expect(species.amoeba).toBeUndefined();
    });

    test('à la découverte : 5 organites sur les emplacements de départ, partie reçue intacte, copie indépendante', async () => {
      const before = await amoebaGame(false);
      before.pendingDiscoveries = [0];
      const snapshot = JSON.stringify(before);
      const game = SpeciesSystem.resolvePendingDiscoveries(before, P1).updatedGame;
      expect(JSON.stringify(before)).toBe(snapshot);
      const slots = amoebaState(game)!.slots;
      expect(slots.flatMap((o, slot) => (o ? [slot] : []))).toEqual([0, 1, 4, 5, 7]);
      expect(slots.flatMap(o => (o ? [o.bonus] : [])).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))))
        .toEqual([{ card: 1 }, { data: 1 }, { media: 1 }, { pv: 2 }, { pv: 4 }].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))));
      const copy = cloneGame(game);
      amoebaState(copy)!.slots[0] = null;
      expect(amoebaState(game)!.slots[0]).not.toBeNull();
    });

    test('placement reproductible : même graine, mêmes emplacements', async () => {
      const a = amoebaState(await amoebaGame(true, 4242))!.slots.map(o => o?.bonus ?? null);
      const b = amoebaState(await amoebaGame(true, 4242))!.slots.map(o => o?.bonus ?? null);
      expect(a).toEqual(b);
    });
  });

  describe('gains des cases de piste', () => {
    /** Organites posés à des emplacements choisis (bonus donnés), le reste vide */
    const setOrganelles = (game: Game, placed: Record<number, Organelle['bonus']>) => {
      amoebaOf(game)!.amoeba!.slots = Array.from({ length: 9 }, (_, slot) => (placed[slot] ? { id: `o${slot}`, bonus: placed[slot] } : null));
    };
    const place = (game: Game, color: LifeTraceType, slotIndex: number) =>
      SpeciesSystem.placeLifeTrace(game, 0, color, P1, 'seq', LifeTraceLocation.SPECIES, slotIndex);

    test('case rouge : bonus des organites de la section rouge, qui mutent ; partie reçue intacte', async () => {
      const game = await amoebaGame();
      setOrganelles(game, { 4: { pv: 2 }, 5: { media: 1 }, 0: { pv: 4 } });
      const player = getPlayer(game, P1);
      const before = { score: player.score, media: player.mediaCoverage };
      const snapshot = JSON.stringify(game);
      // 3e case rouge : 1 PV et le symbole
      const result = place(game, RED, 2);
      expect(JSON.stringify(game)).toBe(snapshot);
      const after = getPlayer(result.updatedGame, P1);
      expect(after.score - before.score).toBe(1 + 2);
      expect(after.mediaCoverage - before.media).toBe(1);
      // 4 → 5 occupé par un organite qui bouge aussi (libéré), 5 → 0 occupé par un immobile : sauté → 1
      expect(where(amoebaState(result.updatedGame)!.slots)).toEqual({ o4: 5, o5: 1, o0: 0 });
      expect(result.historyEntries.map(e => e.message).join(' | ')).toContain('les organites de la section rouge mutent');
    });

    test('section vide : le symbole ne rapporte rien, aucun organite ne bouge', async () => {
      const game = await amoebaGame();
      setOrganelles(game, { 0: { pv: 4 } });
      const result = place(game, BLUE, 3);
      expect(where(amoebaState(result.updatedGame)!.slots)).toEqual({ o0: 0 });
      expect(getPlayer(result.updatedGame, P1).score).toBe(getPlayer(game, P1).score);
    });

    test('organite « carte piochée » : la carte est piochée', async () => {
      const game = await amoebaGame();
      setOrganelles(game, { 1: { card: 1 } });
      const handBefore = getPlayer(game, P1).cards.length;
      const result = place(game, YELLOW, 3);
      expect(getPlayer(result.updatedGame, P1).cards.length).toBe(handBefore + 1);
    });

    test("case à carte Alien, pioche de l'Amibe vide : pas de carte à prendre, note dans l'historique", async () => {
      const game = await amoebaGame();
      setOrganelles(game, {});
      // Pioche et rangée épuisées
      Object.assign(amoebaOf(game)!, { cards: [], cardRow: [] });
      const result = place(game, RED, 1);
      expect(result.newPendingInteractions.some(i => i.type === 'ACQUIRING_ALIEN_CARD')).toBe(false);
      expect(result.historyEntries.map(e => e.message).join(' | ')).toContain('plus de carte Amibe');
    });

    test("piste pleine : plus de trace de cette couleur sur la piste (pas d'emplacement infini)", async () => {
      let game = await amoebaGame();
      for (let i = 0; i < 4; i++) game = place(game, YELLOW, i).updatedGame;
      expect(SpeciesSystem.freeSpeciesSlotIndices(game, 0, YELLOW)).toEqual([]);
    });
  });

  describe('symbole Amibe des cartes', () => {
    const setOrganelles = (game: Game, placed: Record<number, Organelle['bonus']>) => {
      amoebaOf(game)!.amoeba!.slots = Array.from({ length: 9 }, (_, slot) => (placed[slot] ? { id: `o${slot}`, bonus: placed[slot] } : null));
    };
    const gainSymbol = (game: Game, color: LifeTraceType) =>
      ResourceSystem.processBonuses({ amoeba: [{ color, amount: 1 }] }, copyGame(game), P1, 'card', 'seq');

    test('section vide : rien, et une note', async () => {
      const game = await amoebaGame();
      setOrganelles(game, { 0: { pv: 4 } });
      const res = gainSymbol(game, RED);
      expect(res.newPendingInteractions).toEqual([]);
      expect(res.logs.join(' ')).toContain('aucun organite dans la section rouge');
      expect(getPlayer(res.updatedGame, P1).score).toBe(getPlayer(game, P1).score);
    });

    test('un seul organite : gain direct, puis il mute', async () => {
      const game = await amoebaGame();
      setOrganelles(game, { 7: { pv: 4 } });
      const res = gainSymbol(game, BLUE);
      expect(getPlayer(res.updatedGame, P1).score - getPlayer(game, P1).score).toBe(4);
      expect(where(amoebaState(res.updatedGame)!.slots)).toEqual({ o7: 6 });
    });

    test("plusieurs organites : choix du joueur (session comprise), seul l'organite choisi mute ; robot par simulation", async () => {
      const game = await amoebaGame();
      setOrganelles(game, { 0: { pv: 2 }, 1: { pv: 4 } });
      const res = gainSymbol(game, YELLOW);
      expect(res.newPendingInteractions).toEqual([{ type: 'CHOOSING_ORGANELLE', color: YELLOW, organelleIds: ['o0', 'o1'], playerId: P1, sequenceId: 'seq' }]);
      const choice = res.newPendingInteractions[0] as Interaction<'CHOOSING_ORGANELLE'>;
      expect(getInteractionLabel(choice)).toContain('section jaune');
      const snapshot = JSON.stringify(game);
      const chosen = InteractionChoices.chooseOrganelle(game, P1, choice, 'o1');
      expect(JSON.stringify(game)).toBe(snapshot);
      expect(getPlayer(chosen.updatedGame, P1).score - getPlayer(game, P1).score).toBe(4);
      expect(where(amoebaState(chosen.updatedGame)!.slots)).toEqual({ o0: 0, o1: 2 });
      expect(InteractionChoices.chooseOrganelle(game, P1, choice, 'o7').error).toBe('Choisissez un organite de la section');
      expect(GameSession.dispatch({ ...game, interaction: choice }, P1, { type: 'CHOOSE', choice: { kind: 'MENU', index: 0 } }).error).toBeUndefined();
      const robot = { ...getPlayer(game, P1), type: 'robot' as const, aiDifficulty: 'EXPERT' as const };
      game.players[0] = robot;
      const robotRes = AIController.processInteractionQueue(game, [choice], 'seq', robot);
      expect(robotRes.historyEntries[0].message).toContain('choisit un organite de la section jaune');
    });

    test("avertissement avant de jouer un symbole d'une section vide", async () => {
      const game = await amoebaGame();
      setOrganelles(game, { 0: { pv: 2 } });
      expect(ResourceSystem.lostBonusWarning(game, P1, { amoeba: [{ color: RED, amount: 1 }] })).toContain("section rouge de l'Amibe n'a aucun organite");
      expect(ResourceSystem.lostBonusWarning(game, P1, { amoeba: [{ color: YELLOW, amount: 1 }] })).toBeNull();
    });

    test("carte jouée avec un symbole Amibe : le bonus d'un organite de sa section", async () => {
      const game = await amoebaGame();
      setOrganelles(game, { 7: { pv: 4 } });
      const card = makeCard('amibe-test', { cost: 0, immediateEffects: [{ type: 'GAIN', target: 'AMOEBA', value: { amount: 1, scope: BLUE } }] });
      getPlayer(game, P1).cards.push(card);
      const res = CardSystem.playCard(game, P1, card.id);
      expect(getPlayer(res.updatedGame, P1).score - getPlayer(game, P1).score).toBe(4);
      expect(where(amoebaState(res.updatedGame)!.slots)).toEqual({ o7: 6 });
    });

    test('texte des symboles Amibe (infobulles, messages)', () => {
      expect(ResourceSystem.formatBonus({ amoebaSection: RED, amoeba: [{ color: BLUE, amount: 1 }], emptySlotPv: 1 })).toEqual(['Organites de la section rouge', '1 Amibe bleue', '1 PV par case vide']);
    });

    test('lecture du CSV : « 1 Amibe rouge » en gain immédiat, amibe_bleu dans les récompenses', () => {
      const effects = (DataLoader as unknown as { parseImmediateEffects: (gain: string) => unknown[] }).parseImmediateEffects('1 Amibe rouge + 1 Média');
      expect(effects[0]).toEqual({ type: 'GAIN', target: 'AMOEBA', value: { amount: 1, scope: RED } });
      expect(CardSystem.parseRewards(['amibe_bleu', '1', 'pv', '2'])).toEqual({ amoeba: [{ color: BLUE, amount: 1 }], pv: 2 });
    });
  });

  describe("cartes de l'Amibe (ET.66 à ET.75)", () => {
    const loadAmoebaCards = async () => {
      const spy = mockFetch();
      try { return await DataLoader.loadCards('cards/amibe.csv'); } finally { spy.mockRestore(); }
    };
    const setOrganelles = (game: Game, placed: Record<number, Organelle['bonus']>) => {
      amoebaOf(game)!.amoeba!.slots = Array.from({ length: 9 }, (_, slot) => (placed[slot] ? { id: `o${slot}`, bonus: placed[slot] } : null));
    };
    const place = (game: Game, color: LifeTraceType, slotIndex: number) =>
      SpeciesSystem.placeLifeTrace(game, 0, color, P1, 'seq', LifeTraceLocation.SPECIES, slotIndex).updatedGame;

    test('lecture : gains, effets et types', async () => {
      const cards = await loadAmoebaCards();
      const byId = Object.fromEntries(cards.map(c => [c.id, c]));
      expect(byId['ET.66'].passiveEffects).toContainEqual({ type: 'SCORE_PER_SPECIES_COLOR_LIFETRACE', target: 'amibe', value: { amount: 2, scope: RED } });
      expect(byId['ET.75'].immediateEffects).toContainEqual({ type: 'GAIN', target: 'AMOEBA', value: { amount: 1, scope: RED } });
      expect(byId['ET.74'].passiveEffects).toContainEqual({ type: 'REMOVE_AMOEBA_MARKER', value: true });
      expect(byId['ET.74'].cost).toBe(0);
      expect(byId['ET.73'].permanentEffects.map(e => e.type)).toEqual(['GAIN_ON_SPECIES_LIFETRACE', 'GAIN_ON_SPECIES_LIFETRACE']);
    });

    test("ET.66 : 2 PV par trace rouge marquée pour l'Amibe", async () => {
      const cards = await loadAmoebaCards();
      let game = await amoebaGame();
      setOrganelles(game, {});
      game = place(place(game, RED, 0), RED, 1);
      const without = ScoreManager.calculateFinalScore(game, P1);
      getPlayer(game, P1).playedCards.push(cards.find(c => c.id === 'ET.66')!);
      const withCard = ScoreManager.calculateFinalScore(game, P1);
      // 2 traces rouges sur les pistes + celle du triangle de découverte posée par le test d'origine : toutes celles du joueur
      const reds = SpeciesSystem.playerTracesForSpecies(game, P1, 'amibe').filter(t => t.type === RED).length;
      expect(withCard.missionEndGame - without.missionEndGame).toBe(2 * reds);
      expect(reds).toBeGreaterThanOrEqual(2);
    });

    test("ET.69 : PV par case vide des pistes, une fois une trace de chaque couleur posée", async () => {
      let game = await amoebaGame();
      setOrganelles(game, {});
      expect(CardSystem.evaluateMission(game, P1, 'GAIN_IF_LIFETRACES_ALL_COLORS:amibe:pv_par_case_vide:1')).toBeNull();
      game = place(place(place(game, RED, 0), YELLOW, 0), BLUE, 0);
      // 12 cases, 3 marquées : 9 vides
      expect(CardSystem.evaluateMission(game, P1, 'GAIN_IF_LIFETRACES_ALL_COLORS:amibe:pv_par_case_vide:1')).toEqual({ pv: 9 });
    });

    test("ET.73 : une trace marquée pour l'Amibe déclenche ses missions, pas une trace d'une autre espèce", async () => {
      const cards = await loadAmoebaCards();
      const game = await amoebaGame();
      setOrganelles(game, {});
      const card = cards.find(c => c.id === 'ET.73')!;
      const player = getPlayer(game, P1);
      player.cards.push(card);
      player.credits = 5;
      const played = CardSystem.playCard(game, P1, card.id).updatedGame;
      const other = SpeciesSystem.placeLifeTrace(played, 1, RED, P1, 'seq', LifeTraceLocation.TRIANGLE).updatedGame;
      expect(getPlayer(other, P1).missions.find(m => m.name === card.name)!.fulfillableRequirementIds).toHaveLength(0);
      const amoebaTrace = place(played, RED, 0);
      expect(getPlayer(amoebaTrace, P1).missions.find(m => m.name === card.name)!.fulfillableRequirementIds).toHaveLength(1);
    });

    test("ET.74 : retirer un marqueur des pistes de l'Amibe libère la case et rapporte la section de sa couleur", async () => {
      const cards = await loadAmoebaCards();
      let game = await amoebaGame();
      setOrganelles(game, {});
      game = place(game, BLUE, 0);
      setOrganelles(game, { 2: { pv: 4 }, 7: { data: 1 } });
      const card = cards.find(c => c.id === 'ET.74')!;
      getPlayer(game, P1).cards.push(card);
      const played = CardSystem.playCard(game, P1, card.id);
      const interaction = played.newPendingInteractions.find(i => i.type === 'REMOVING_AMOEBA_MARKER') as Interaction<'REMOVING_AMOEBA_MARKER'>;
      expect(interaction.traceIds).toHaveLength(1);
      expect(getInteractionLabel(interaction)).toContain("marqueurs de l'Amibe");
      const before = getPlayer(played.updatedGame, P1);
      const snapshot = JSON.stringify(played.updatedGame);
      const res = InteractionChoices.removeAmoebaMarker(played.updatedGame, P1, interaction, interaction.traceIds[0]);
      expect(JSON.stringify(played.updatedGame)).toBe(snapshot);
      const after = getPlayer(res.updatedGame, P1);
      expect(after.score - before.score).toBe(4);
      expect(after.data - before.data).toBe(1);
      expect(SpeciesSystem.freeSpeciesSlotIndices(res.updatedGame, 0, BLUE)).toContain(0);
      expect(SpeciesSystem.amoebaMarkers(res.updatedGame, P1)).toHaveLength(0);
      expect(InteractionChoices.removeAmoebaMarker(played.updatedGame, P1, interaction, 'autre').error).toBe("Choisissez un de vos marqueurs de l'Amibe");
      // Marqueur proposé mais plus sur le plateau (déjà retiré) : refusé aussi
      expect(InteractionChoices.removeAmoebaMarker(res.updatedGame, P1, interaction, interaction.traceIds[0]).error).toBe("Choisissez un de vos marqueurs de l'Amibe");
      expect(GameSession.dispatch({ ...played.updatedGame, interaction }, P1, { type: 'CHOOSE', choice: { kind: 'MENU', index: 0 } }).error).toBeUndefined();
      const robot = { ...before, type: 'robot' as const, aiDifficulty: 'EXPERT' as const };
      const robotGame = copyGame(played.updatedGame);
      robotGame.players[0] = robot;
      expect(AIController.processInteractionQueue(robotGame, [interaction], 'seq', robot).historyEntries[0].message).toContain('retire son marqueur');
    });

    test("ET.74 sans marqueur sur les pistes : aucune interaction", async () => {
      const cards = await loadAmoebaCards();
      const game = await amoebaGame();
      const card = cards.find(c => c.id === 'ET.74')!;
      getPlayer(game, P1).cards.push(card);
      expect(CardSystem.playCard(game, P1, card.id).newPendingInteractions.some(i => i.type === 'REMOVING_AMOEBA_MARKER')).toBe(false);
    });
  });
});

