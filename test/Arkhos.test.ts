import * as fs from 'fs';
import * as path from 'path';
import { ARKHOS_LEVEL_BONUSES, arkhosOf, isSecurityCard, levelRefusal, padlocksOf, parseExplorationCards, parseExplorationReward, securityCardColor } from '../src/core/arkhos';
import { AlienBoardType, CardType, FreeActionType, Game, GamePhase, Interaction, LifeTraceLocation, LifeTraceType, Player, SectorType, TechnologyCategory } from '../src/core/types';
import { getPlayer, makeCard, mockFetchFromPublic, TEST_SEED } from './helpers/gameFixture';
import { GameSetup } from '../src/session/GameSetup';
import { GameSession } from '../src/session/GameSession';
import { viewFor } from '../src/session/PlayerView';
import { revealedTo } from '../src/session/Revelation';
import { SpeciesSystem } from '../src/systems/SpeciesSystem';
import { ResourceSystem } from '../src/systems/ResourceSystem';
import { CardSystem } from '../src/systems/CardSystem';
import { InteractionChoices } from '../src/engine/InteractionChoices';
import { BoardManager } from '../src/engine/Board';
import { AIController } from '../src/ai/AIController';
import { determinize } from '../src/ai/Determinize';
import { cloneGame } from '../src/core/cloneGame';
import { cardSpecies } from '../src/ui/cardSpecies';
import { DataLoader } from '../src/core/DataLoader';
import { addImmediateEffects } from '../src/systems/PlayCardEffects';
import { CardValue } from '../src/ai/CardValue';
import { DEFAULT_WEIGHTS } from '../src/ai/AIEvaluator';
import { getInteractionLabel } from '../src/core/model/interactions';

const { RED, YELLOW, BLUE } = LifeTraceType;

/** Joueur réduit à ses cartes Sécurité (seul champ lu par les règles pures des cadenas) */
const withSecurity = (count?: number): Player => ({
  arkhosSecurity: count === undefined ? undefined : Array.from({ length: count }, (_, i) => makeCard(`ET.${76 + i}`)),
} as unknown as Player);

describe('Arkhos : règles pures', () => {
  test('cadenas : 0 avant la distribution, puis 3 moins les cartes Sécurité encore devant le joueur', () => {
    expect(padlocksOf(withSecurity())).toBe(0);
    expect([3, 2, 1, 0].map(n => padlocksOf(withSecurity(n)))).toEqual([0, 1, 2, 3]);
  });

  test('refus motivé au-delà des cadenas du joueur', () => {
    expect(levelRefusal(withSecurity(3), 0)).toBeUndefined();
    expect(levelRefusal(withSecurity(3), 1)).toBe('1 cadenas : désactivez encore 1 carte Sécurité');
    expect(levelRefusal(withSecurity(2), 2)).toBe('2 cadenas : désactivez encore 1 carte Sécurité');
    expect(levelRefusal(withSecurity(3), 3)).toBe('3 cadenas : désactivez encore 3 cartes Sécurité');
    expect(levelRefusal(withSecurity(0), 3)).toBeUndefined();
    expect(levelRefusal(withSecurity(), 1)).toBeDefined();
  });

  test('gains des 4 niveaux', () => {
    expect(ARKHOS_LEVEL_BONUSES).toEqual([
      { pv: 2, explorationMinor: 1 }, { explorationMinor: 2 }, { pv: 5, explorationMinor: 1 }, { pv: 7, explorationMinor: 1 },
    ]);
  });

  test('couleur des cartes Sécurité, d\'après leur nom', () => {
    expect(securityCardColor(makeCard('ET.76', { name: 'Scan Extérieur' }))).toBe(RED);
    expect(securityCardColor(makeCard('ET.80', { name: 'Manoeuvre de Proximité' }))).toBe(BLUE);
    expect(securityCardColor(makeCard('ET.84', { name: 'Entrée en Force' }))).toBe(YELLOW);
  });

  test('lecture d\'une récompense : PV, ressources, techno, traces et signaux de couleur', () => {
    expect(parseExplorationReward('1 Donnée + 1 Rotation + 1 Techno quelconque').bonus)
      .toEqual({ data: 1, rotation: 1, technologies: [{ amount: 1, scope: TechnologyCategory.ANY }] });
    expect(parseExplorationReward('4 PVs').bonus).toEqual({ pv: 4 });
    expect(parseExplorationReward('1 PV + Bonus mystère').errors).toEqual(['Bonus mystère']);
    expect(ResourceSystem.formatBonus({ explorationMinor: 1, explorationMajor: 2 })).toEqual(['1 Exploration mineure', '2 Exploration majeure']);
    expect(parseExplorationReward('1 Sonde + 1 Trace Rouge').bonus).toEqual({ probe: 1, lifetraces: [{ amount: 1, scope: RED }] });
    expect(parseExplorationReward('1 Signal Jaune + 1 Signal quelconque').bonus)
      .toEqual({ signals: [{ amount: 1, scope: SectorType.YELLOW }, { amount: 1, scope: SectorType.ANY }] });
    expect(parseExplorationReward('1 PV + 1 Jeton Signal').bonus).toEqual({ pv: 1, signalToken: 1 });
    expect(parseExplorationReward('1 Licorne').errors).toEqual(['1 Licorne']);
  });

  test('arkhos_exploration.csv : 9 cartes EXP.1 à EXP.9, mineure et majeure lues sans reste', () => {
    const csv = fs.readFileSync(path.join(__dirname, '../public/cards/arkhos_exploration.csv'), 'utf-8');
    const { cards, errors } = parseExplorationCards(csv);
    expect(errors).toEqual([]);
    expect(cards.map(c => c.id)).toEqual(Array.from({ length: 9 }, (_, i) => `EXP.${i + 1}`));
    expect(cards[0]).toEqual({ id: 'EXP.1', minor: { pv: 1, card: 1 }, major: { media: 1, data: 1, credits: 1, energy: 1, anycard: 1 } });
    expect(cards[3].major).toEqual({ probe: 1, movements: 3 });
    cards.forEach(c => { expect(Object.keys(c.minor).length).toBeGreaterThan(0); expect(Object.keys(c.major).length).toBeGreaterThan(0); });
  });
});

// --- Moteur : partie de l'extension où Arkhos occupe le plateau Alien de gauche ---------------------------------------

const P1 = 'player_0';
const P2 = 'player_1';

async function arkhosGame(discovered = true, seed = TEST_SEED): Promise<Game> {
  const spy = mockFetchFromPublic();
  let game: Game;
  try {
    game = (await GameSetup.newGame([{ name: 'A', type: 'human' }, { name: 'B', type: 'human' }], { seed, expansion: true })).game;
  } finally {
    spy.mockRestore();
  }
  game.phase = GamePhase.PLAYING;
  game.currentPlayerIndex = 0;
  game.board.alienBoards[0].speciesId = AlienBoardType.ARKHOS;
  game.board.alienBoards[0].lifeTraces = [];
  // Plateau de droite : une espèce du jeu de base (jamais Arkhos deux fois)
  game.board.alienBoards[1].speciesId = AlienBoardType.CENTAURIENS;
  if (!discovered) return game;
  game.pendingDiscoveries = [0];
  return SpeciesSystem.resolvePendingDiscoveries(game, P1).updatedGame;
}

/** Cartes Exploration du fichier, par identifiant */
const explorationCards = () => parseExplorationCards(fs.readFileSync(path.join(__dirname, '../public/cards/arkhos_exploration.csv'), 'utf-8')).cards;
const exp = (id: string) => explorationCards().find(c => c.id === id)!;
const place = (game: Game, color: LifeTraceType, slotIndex: number, playerId = P1) =>
  SpeciesSystem.placeLifeTrace(game, 0, color, playerId, 'seq', LifeTraceLocation.SPECIES, slotIndex);
const messages = (entries: { message: string }[]) => entries.map(e => e.message).join(' | ');

describe('Arkhos : espèce et découverte', () => {
  test("tirée seulement avec l'extension : 8 espèces possibles avec l'option, jamais sans", () => {
    const drawn = (expansion: boolean) => new Set(Array.from({ length: 300 }, () => BoardManager.createInitialBoard(expansion).alienBoards.map(b => b.speciesId)).flat());
    expect(drawn(true).has(AlienBoardType.ARKHOS)).toBe(true);
    expect(drawn(true).size).toBe(8);
    expect(drawn(false).has(AlienBoardType.ARKHOS)).toBe(false);
  });

  test('vaisseau : 3 colonnes de 4 niveaux sans emplacement infini, 12 cartes Sécurité, 9 cartes Exploration de côté', async () => {
    const game = await arkhosGame(false);
    const species = arkhosOf(game)!;
    expect(species.fixedSlots.redlifetrace).toEqual([...ARKHOS_LEVEL_BONUSES]);
    expect(SpeciesSystem.hasInfiniteSlot(species, BLUE)).toBe(false);
    expect(species.cards.map(c => c.id).sort()).toEqual(Array.from({ length: 12 }, (_, i) => `ET.${76 + i}`));
    expect(species.arkhos).toEqual({ deck: [], discard: [], aside: explorationCards() });
    expect(getPlayer(game, P1).arkhosSecurity).toBeUndefined();
  });

  test('lecture des cartes Sécurité : carte Action, action gratuite « Mineure », 2 crédits pour 1 exploration majeure', async () => {
    const card = arkhosOf(await arkhosGame(false))!.cards.find(c => c.id === 'ET.76')!;
    expect(card).toEqual(expect.objectContaining({ name: 'Scan Extérieur', type: CardType.ACTION, freeAction: FreeActionType.EXPLORATION_MINOR, cost: 2 }));
    expect(card.immediateEffects).toEqual([{ type: 'GAIN', target: 'EXPLORATION_MAJOR', value: 1 }]);
    expect(cardSpecies(card)).toBe(AlienBoardType.ARKHOS);
    expect(CardSystem.parseRewards(['exploration_mineure', '2', 'exploration_majeure', '1'])).toEqual({ explorationMinor: 2, explorationMajor: 1 });
  });

  test('gain de carte « 2 Exploration mineure » : lu, cumulé et estimé par les robots', () => {
    const effects = DataLoader['parseImmediateEffects']('2 Exploration mineure + 1 Exploration majeure');
    expect(effects).toEqual([{ type: 'GAIN', target: 'EXPLORATION_MINOR', value: 2 }, { type: 'GAIN', target: 'EXPLORATION_MAJOR', value: 1 }]);
    const bonus = {};
    addImmediateEffects(effects, bonus);
    expect(bonus).toEqual({ explorationMinor: 2, explorationMajor: 1 });
    const card = { ...makeCard('ET.99'), immediateEffects: effects };
    expect(CardValue.playGain(card, DEFAULT_WEIGHTS)).toBeGreaterThan(CardValue.playGain({ ...card, immediateEffects: effects.slice(1) }, DEFAULT_WEIGHTS));
  });

  test('à la découverte : paquet de 5, 4 cartes de côté, une carte Sécurité par couleur et par joueur, main inchangée ; partie reçue intacte', async () => {
    const before = await arkhosGame(false);
    before.pendingDiscoveries = [0];
    const hands = before.players.map(p => p.cards.map(c => c.id));
    const snapshot = JSON.stringify(before);
    const { updatedGame: game, historyEntries } = SpeciesSystem.resolvePendingDiscoveries(before, P1);
    expect(JSON.stringify(before)).toBe(snapshot);
    const state = arkhosOf(game)!.arkhos!;
    expect([state.deck.length, state.aside.length, state.discard.length]).toEqual([5, 4, 0]);
    expect(new Set([...state.deck, ...state.aside].map(c => c.id)).size).toBe(9);
    game.players.forEach((p, i) => {
      expect(p.arkhosSecurity!.map(securityCardColor).sort()).toEqual([RED, YELLOW, BLUE].sort());
      expect(p.cards.map(c => c.id)).toEqual(hands[i]);
      expect(padlocksOf(p)).toBe(0);
    });
    // Ni carte Alien de découverte ni rangée
    expect(arkhosOf(game)!.cardRow).toEqual([]);
    expect(arkhosOf(game)!.cards).toHaveLength(12 - 3 * game.players.length);
    expect(messages(historyEntries)).toContain('carte Sécurité');
  });

  test('tirage reproductible : même graine, même paquet et mêmes cartes Sécurité', async () => {
    const a = await arkhosGame(true, 4242);
    const b = await arkhosGame(true, 4242);
    expect(arkhosOf(a)!.arkhos).toEqual(arkhosOf(b)!.arkhos);
    expect(a.players.map(p => p.arkhosSecurity)).toEqual(b.players.map(p => p.arkhosSecurity));
  });

  test('marqueurs Découverte : 1 exploration mineure chacun, dans l\'ordre du tour depuis le découvreur', async () => {
    const before = await arkhosGame(false);
    const trace = (type: LifeTraceType, playerId: string) => ({ id: `t-${type}-${playerId}`, type, playerId, location: LifeTraceLocation.TRIANGLE });
    before.board.alienBoards[0].lifeTraces = [trace(RED, P2), trace(YELLOW, P2), trace(BLUE, P1)];
    before.pendingDiscoveries = [0];
    const { updatedGame: game, historyEntries } = SpeciesSystem.resolvePendingDiscoveries(before, P2);
    const state = arkhosOf(game)!.arkhos!;
    expect(state.discard).toHaveLength(3);
    expect([state.deck.length, state.aside.length]).toEqual([2, 4]);
    // P2 a découvert : il explore le premier (2 cartes), puis P1 (1 carte)
    const explored = historyEntries.map(e => e.message).filter(m => m.includes('explore Arkhos'));
    expect(explored).toHaveLength(2);
    expect(explored[0]).toContain('B');
    expect(explored[0]).toContain('2 marqueurs');
  });

  test('marqueurs neutres et marqueurs excédentaires posés avant la découverte : aucune exploration', async () => {
    const before = await arkhosGame(false);
    const trace = (id: string, type: LifeTraceType, playerId: string) => ({ id, type, playerId, location: LifeTraceLocation.TRIANGLE });
    // P1 : deux excédentaires (rouge, bleu) ; P2 : jaune et bleu sur les emplacements Découverte ; rouge neutre
    before.board.alienBoards[0].lifeTraces = [trace('a', RED, 'neutral'), trace('b', YELLOW, P2), trace('c', RED, P1), trace('d', BLUE, P2), trace('e', BLUE, P1)];
    before.pendingDiscoveries = [0];
    const snapshot = JSON.stringify(before);
    const { updatedGame: game, historyEntries } = SpeciesSystem.resolvePendingDiscoveries(before, P1);
    expect(JSON.stringify(before)).toBe(snapshot);
    expect(arkhosOf(game)!.arkhos!.discard).toHaveLength(2);
    const explored = historyEntries.map(e => e.message).filter(m => m.includes('explore Arkhos'));
    expect(explored).toHaveLength(1);
    expect(explored[0]).toContain('2 marqueurs');
  });
});

describe('Arkhos : explorations', () => {
  /** Paquet fixé : les cartes données, dans l'ordre */
  const setDeck = (game: Game, ids: string[]) => {
    const all = explorationCards();
    arkhosOf(game)!.arkhos = { deck: ids.map(id => all.find(c => c.id === id)!), discard: [], aside: all.filter(c => !ids.includes(c.id)) };
  };

  test("exploration mineure : carte révélée puis défaussée, récompense mineure gagnée ; partie reçue intacte", async () => {
    const game = await arkhosGame();
    setDeck(game, ['EXP.1', 'EXP.2']);
    const player = getPlayer(game, P1);
    const before = { score: player.score, hand: player.cards.length };
    const snapshot = JSON.stringify(game);
    const res = ResourceSystem.processBonuses({ explorationMinor: 1 }, cloneGame(game), P1, 'test', 'seq');
    expect(JSON.stringify(game)).toBe(snapshot);
    const after = getPlayer(res.updatedGame, P1);
    expect(after.score - before.score).toBe(1);
    expect(after.cards.length - before.hand).toBe(1);
    expect(arkhosOf(res.updatedGame)!.arkhos!.deck.map(c => c.id)).toEqual(['EXP.2']);
    expect(arkhosOf(res.updatedGame)!.arkhos!.discard.map(c => c.id)).toEqual(['EXP.1']);
    expect(res.logs.join(' | ')).toContain('révèle "Exploration 1" (exploration mineure)');
  });

  test('deux explorations : deux cartes révélées, leurs deux récompenses', async () => {
    const game = await arkhosGame();
    setDeck(game, ['EXP.2', 'EXP.6', 'EXP.3']);
    const score = getPlayer(game, P1).score;
    const media = getPlayer(game, P1).mediaCoverage;
    const res = ResourceSystem.processBonuses({ explorationMinor: 2 }, cloneGame(game), P1, 'test', 'seq');
    expect(getPlayer(res.updatedGame, P1).score - score).toBe(4);
    expect(getPlayer(res.updatedGame, P1).mediaCoverage - media).toBe(2);
    expect(arkhosOf(res.updatedGame)!.arkhos!.discard.map(c => c.id)).toEqual(['EXP.2', 'EXP.6']);
  });

  test('paquet épuisé : les 9 cartes remélangées en un paquet de 5, puis la première révélée', async () => {
    const game = await arkhosGame();
    const all = explorationCards();
    arkhosOf(game)!.arkhos = { deck: [], discard: all.slice(0, 5), aside: all.slice(5) };
    const res = ResourceSystem.processBonuses({ explorationMinor: 1 }, cloneGame(game), P1, 'test', 'seq');
    const state = arkhosOf(res.updatedGame)!.arkhos!;
    expect([state.deck.length, state.discard.length, state.aside.length]).toEqual([4, 1, 4]);
    expect(res.logs.join(' | ')).toContain('remélange');
  });

  test('exploration majeure : sonde lancée malgré la limite de sondes', async () => {
    const game = await arkhosGame();
    let current = ResourceSystem.processBonuses({ probe: 1 }, cloneGame(game), P1, 'test', 'seq').updatedGame;
    const probes = (g: Game) => getPlayer(g, P1).probes.length;
    const atLimit = probes(current);
    // Sans exploration : la limite empêche une deuxième sonde
    expect(probes(ResourceSystem.processBonuses({ probe: 1 }, cloneGame(current), P1, 'test', 'seq').updatedGame)).toBe(atLimit);
    setDeck(current, ['EXP.4']);
    current = ResourceSystem.processBonuses({ explorationMajor: 1 }, cloneGame(current), P1, 'test', 'seq').updatedGame;
    expect(probes(current)).toBe(atLimit + 1);
  });

  test('exploration majeure en jouant une carte Sécurité : type et trace gagnée dans l\'historique', async () => {
    const game = await arkhosGame();
    const trace = explorationCards().find(c => c.major.energy === 2 && c.major.lifetraces)!;
    setDeck(game, [trace.id]);
    const player = getPlayer(game, P1);
    const card = player.arkhosSecurity!.shift()!;
    player.cards.push(card);
    player.credits = 5;
    const messages = CardSystem.playCard(game, P1, card.id).historyEntries.map(e => e.message);
    expect(messages[0]).toMatch(/ et gagne 2 Énergies?, 1 trace de vie \(Jaune\)$/i);
    expect(messages).toContain(`révèle "Exploration ${trace.id.replace('EXP.', '')}" (exploration majeure)`);
  });

  test('exploration majeure en jouant une carte Sécurité : carte, technologie et signaux à choisir annoncés', async () => {
    const firstMessage = async (find: (major: Record<string, unknown>) => unknown) => {
      const game = await arkhosGame();
      setDeck(game, [explorationCards().find(c => find(c.major as Record<string, unknown>))!.id]);
      const player = getPlayer(game, P1);
      const card = player.arkhosSecurity!.shift()!;
      player.cards.push(card);
      player.credits = 5;
      return CardSystem.playCard(game, P1, card.id).historyEntries[0].message;
    };
    expect(await firstMessage(m => m.anycard)).toMatch(/1 Donnée, 1 Carte$/);
    expect(await firstMessage(m => m.technologies)).toMatch(/ et gagne 1 Donnée, 1 Technologie quelconque$/);
    expect(await firstMessage(m => m.signals)).toMatch(/ et gagne 1 Signal Jaune, 1 Signal Rouge, 1 Signal Bleu, 1 Signal quelconque$/);
  });

  test('récompense majeure à choix : par la file habituelle (technologie)', async () => {
    const game = await arkhosGame();
    setDeck(game, ['EXP.2']);
    const res = ResourceSystem.processBonuses({ explorationMajor: 1 }, cloneGame(game), P1, 'test', 'seq');
    expect(res.newPendingInteractions.some(i => i.type === 'ACQUIRING_TECH')).toBe(true);
  });

  test("sans Arkhos dans la partie : aucune carte, aucun gain", async () => {
    const game = await arkhosGame(false);
    game.species = game.species.filter(s => s.name !== AlienBoardType.ARKHOS);
    const res = ResourceSystem.processBonuses({ explorationMinor: 1 }, cloneGame(game), P1, 'test', 'seq');
    expect(getPlayer(res.updatedGame, P1).score).toBe(getPlayer(game, P1).score);
    expect(res.logs.join(' | ')).toContain('aucune carte Exploration');
  });

  test('vue en ligne : paquet et cartes de côté cachés (leur nombre seulement), défausse visible ; exploration révélatrice', async () => {
    const game = await arkhosGame();
    setDeck(game, ['EXP.1', 'EXP.2', 'EXP.3']);
    const view = viewFor(game, P2);
    const state = arkhosOf(view)!.arkhos!;
    expect(state.deck.map(c => c.id)).toEqual(['EXP.?', 'EXP.?', 'EXP.?']);
    expect(state.aside).toHaveLength(6);
    expect(state.aside.every(c => Object.keys(c.minor).length === 0)).toBe(true);
    const after = ResourceSystem.processBonuses({ explorationMinor: 1 }, cloneGame(game), P1, 'test', 'seq').updatedGame;
    expect(arkhosOf(viewFor(after, P2))!.arkhos!.discard.map(c => c.id)).toEqual(['EXP.1']);
    expect(revealedTo(game, after, [P2], { ignoreRng: true })).toBe(true);
  });

  test('robots : le paquet et les cartes de côté sont redistribués (aucune lecture de leur ordre)', async () => {
    const game = await arkhosGame();
    const orders = new Set(Array.from({ length: 10 }, () => arkhosOf(determinize(game, P2))!.arkhos!.deck.map(c => c.id).join(',')));
    expect(orders.size).toBeGreaterThan(1);
    const d = arkhosOf(determinize(game, P2))!.arkhos!;
    expect([d.deck.length, d.aside.length]).toEqual([5, 4]);
    expect(d.discard).toEqual(arkhosOf(game)!.arkhos!.discard);
  });
});

describe('Arkhos : vaisseau et cadenas', () => {
  /** Désactive les cartes Sécurité de ces couleurs (cadenas) */
  const deactivate = (game: Game, playerId: string, ...colors: LifeTraceType[]) => {
    const player = getPlayer(game, playerId);
    player.arkhosSecurity = player.arkhosSecurity!.filter(card => !colors.includes(securityCardColor(card)));
  };

  test('gain de la case suivante sans emplacement précisé : niveau 0 libre, puis niveau 1', async () => {
    const game = await arkhosGame();
    expect(SpeciesSystem.lifeTraceSlotBonus(game, 0, RED, LifeTraceLocation.SPECIES)).toEqual(ARKHOS_LEVEL_BONUSES[0]);
    deactivate(game, P1, RED);
    const placed = place(game, RED, 0).updatedGame;
    expect(SpeciesSystem.lifeTraceSlotBonus(placed, 0, RED, LifeTraceLocation.SPECIES)).toEqual(ARKHOS_LEVEL_BONUSES[1]);
  });

  test('case choisie sans ordre : avec 2 cadenas, la case de niveau 2 libre est prise sans celles du dessus ; gains du niveau', async () => {
    const game = await arkhosGame();
    deactivate(game, P1, YELLOW, BLUE);
    arkhosOf(game)!.arkhos!.deck = [exp('EXP.2')];
    const score = getPlayer(game, P1).score;
    const res = place(game, RED, 2);
    expect(res.updatedGame).not.toBe(game);
    expect(getPlayer(res.updatedGame, P1).score - score).toBe(5 + 4);
    const options = SpeciesSystem.lifeTraceOptions(game, RED, P1).filter(o => o.location === LifeTraceLocation.SPECIES && o.boardIndex === 0);
    expect(options.map(o => o.slotIndex)).toEqual([0, 1, 2]);
  });

  test('niveau verrouillé : refus motivé, la trace reste possible sur un emplacement excédentaire', async () => {
    const game = await arkhosGame();
    deactivate(game, P1, RED);
    const res = place(game, YELLOW, 2);
    expect(res.updatedGame).toBe(game);
    expect(messages(res.historyEntries)).toBe('Case verrouillée : 2 cadenas : désactivez encore 1 carte Sécurité.');
    expect(SpeciesSystem.lifeTraceOptions(game, YELLOW, P1).some(o => o.boardIndex === 0 && o.location === LifeTraceLocation.TRIANGLE)).toBe(true);
  });

  test('sans cadenas, case de niveau 0 occupée : plus de case d\'Arkhos ; avertissement à l\'ouverture', async () => {
    let game = await arkhosGame();
    game = place(game, YELLOW, 0, P2).updatedGame;
    expect(SpeciesSystem.lifeTraceOptions(game, YELLOW, P1).filter(o => o.boardIndex === 0 && o.location === LifeTraceLocation.SPECIES)).toEqual([]);
    expect(SpeciesSystem.speciesTrackWarning(game, P1, { color: YELLOW, boardIndices: [0] })).toContain('Arkhos');
  });

  test('colonne pleine : plus de case de cette couleur', async () => {
    let game = await arkhosGame();
    deactivate(game, P1, RED, YELLOW, BLUE);
    for (let level = 0; level < 4; level++) game = place(game, BLUE, level).updatedGame;
    expect(SpeciesSystem.freeSpeciesSlotIndices(game, 0, BLUE)).toEqual([]);
  });

  test('autres espèces : pas de condition de cadenas', async () => {
    const game = await arkhosGame();
    const other = game.board.alienBoards[1];
    other.isDiscovered = true;
    game.species.find(s => s.name === other.speciesId)!.discovered = true;
    const slots = SpeciesSystem.lifeTraceOptions(game, RED, P1).filter(o => o.boardIndex === 1 && o.location === LifeTraceLocation.SPECIES).map(o => o.slotIndex);
    expect(slots).toEqual(SpeciesSystem.lifeTraceOptions(game, RED).filter(o => o.boardIndex === 1 && o.location === LifeTraceLocation.SPECIES).map(o => o.slotIndex));
  });
});

describe('Arkhos : désactivation des cartes Sécurité', () => {
  const excess = (game: Game, color: LifeTraceType, playerId = P1) => SpeciesSystem.placeLifeTrace(game, 0, color, playerId, 'seq', LifeTraceLocation.TRIANGLE);

  test('emplacement excédentaire marqué : choix proposé ; acceptée, la carte entre en main (1 cadenas) ; partie reçue intacte', async () => {
    const game = await arkhosGame();
    const res = excess(game, YELLOW);
    const interaction = res.newPendingInteractions.find(i => i.type === 'DEACTIVATING_SECURITY');
    expect(interaction).toEqual({ type: 'DEACTIVATING_SECURITY', color: YELLOW, playerId: P1, sequenceId: 'seq' });
    const before = res.updatedGame;
    const snapshot = JSON.stringify(before);
    const accepted = InteractionChoices.deactivateSecurity(before, P1, interaction as Interaction<'DEACTIVATING_SECURITY'>, true);
    expect(JSON.stringify(before)).toBe(snapshot);
    const player = getPlayer(accepted.updatedGame, P1);
    expect(padlocksOf(player)).toBe(1);
    expect(player.arkhosSecurity!.map(securityCardColor)).not.toContain(YELLOW);
    expect(player.cards.some(c => isSecurityCard(c) && securityCardColor(c) === YELLOW)).toBe(true);
    expect(messages(accepted.historyEntries)).toContain('désactive sa carte Sécurité Jaune');
    // Nom entre guillemets droits : dessiné comme une carte dans l'historique
    expect(messages(accepted.historyEntries)).toMatch(/Sécurité Jaune "[^"]+" \(/);
  });

  test('refusée : rien ne change ; carte déjà désactivée : aucun choix', async () => {
    const game = await arkhosGame();
    const interaction: Interaction<'DEACTIVATING_SECURITY'> = { type: 'DEACTIVATING_SECURITY', color: BLUE, playerId: P1, sequenceId: 'seq' };
    expect(getInteractionLabel(interaction)).toBe('Désactivez votre carte Sécurité Bleu (1 cadenas) ?');
    expect(InteractionChoices.deactivateSecurity(game, P1, interaction, false).updatedGame).toBe(game);
    const done = InteractionChoices.deactivateSecurity(game, P1, interaction, true).updatedGame;
    expect(InteractionChoices.deactivateSecurity(done, P1, interaction, true).error).toContain('Plus de carte Sécurité');
    expect(excess(done, BLUE).newPendingInteractions.some(i => i.type === 'DEACTIVATING_SECURITY')).toBe(false);
  });

  test("marqueur Découverte avant la découverte : aucune désactivation", async () => {
    const game = await arkhosGame(false);
    expect(excess(game, RED).newPendingInteractions.some(i => i.type === 'DEACTIVATING_SECURITY')).toBe(false);
  });

  test('par la session : accepter puis renoncer', async () => {
    const game = await arkhosGame();
    game.interaction = { type: 'DEACTIVATING_SECURITY', color: RED, playerId: P1, sequenceId: 'seq' };
    const accepted = GameSession.dispatch(game, P1, { type: 'CHOOSE', choice: { kind: 'ACCEPT', accepted: true } });
    expect(accepted.error).toBeUndefined();
    expect(padlocksOf(getPlayer(accepted.game, P1))).toBe(1);
    const skipped = GameSession.dispatch(game, P1, { type: 'SKIP' });
    expect(skipped.error).toBeUndefined();
    expect(padlocksOf(getPlayer(skipped.game, P1))).toBe(0);
  });

  test('robot : il désactive sa carte (simulation des deux options)', async () => {
    const game = await arkhosGame();
    game.players.forEach(p => (p.type = 'robot'));
    const res = AIController.processInteractionQueue(game, [{ type: 'DEACTIVATING_SECURITY', color: RED, playerId: P1 }], 'seq', getPlayer(game, P1));
    expect(padlocksOf(getPlayer(res.updatedGame, P1))).toBe(1);
  });
});

describe('Arkhos : carte Sécurité en main', () => {
  /** Partie où P1 a désactivé sa carte Sécurité rouge (en main) */
  const withRedInHand = async () => {
    const game = await arkhosGame();
    const done = InteractionChoices.deactivateSecurity(game, P1, { type: 'DEACTIVATING_SECURITY', color: RED, playerId: P1 }, true).updatedGame;
    const card = getPlayer(done, P1).cards.find(isSecurityCard)!;
    return { game: done, card };
  };

  test('compte dans la main ; action gratuite « Mineure » : 1 exploration mineure ; cadenas conservé', async () => {
    const { game, card } = await withRedInHand();
    expect(CardSystem.getHandCards(getPlayer(game, P1)).some(c => c.id === card.id)).toBe(true);
    const discard = arkhosOf(game)!.arkhos!.discard.length;
    const res = CardSystem.discardFromHandForFreeAction(game, P1, card.id);
    expect(res.error).toBeUndefined();
    expect(arkhosOf(res.updatedGame)!.arkhos!.discard).toHaveLength(discard + 1);
    expect(padlocksOf(getPlayer(res.updatedGame, P1))).toBe(1);
  });

  test('action principale : 2 crédits pour 1 exploration majeure', async () => {
    const { game, card } = await withRedInHand();
    arkhosOf(game)!.arkhos!.deck = [exp('EXP.6')];
    getPlayer(game, P1).credits = 3;
    const media = getPlayer(game, P1).mediaCoverage;
    const res = CardSystem.playCard(game, P1, card.id);
    const player = getPlayer(res.updatedGame, P1);
    expect(player.credits).toBe(1);
    expect(player.mediaCoverage - media).toBe(3);
    expect(res.newPendingInteractions.some(i => i.type === 'PLACING_LIFE_TRACE')).toBe(true);
    expect(padlocksOf(player)).toBe(1);
  });
});

describe('Arkhos : copie de la partie', () => {
  test('paquets copiés, cartes Exploration figées et partagées, cartes Sécurité copiées', async () => {
    const game = await arkhosGame();
    const copy = cloneGame(game);
    const state = arkhosOf(game)!.arkhos!;
    const copied = arkhosOf(copy)!.arkhos!;
    expect(copied.deck).not.toBe(state.deck);
    expect(copied.deck[0]).toBe(state.deck[0]);
    expect(Object.isFrozen(copied.deck[0])).toBe(true);
    copied.deck.shift();
    expect(state.deck).toHaveLength(5);
    getPlayer(copy, P1).arkhosSecurity!.pop();
    expect(getPlayer(game, P1).arkhosSecurity).toHaveLength(3);
  });
});
