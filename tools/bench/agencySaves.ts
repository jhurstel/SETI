// Une sauvegarde par agence de l'extension Agences spatiales, à recharger par « Restaurer une sauvegarde » (outil de
// développement, non publié). Pour chaque agence : première graine où elle est proposée à Alice, Alice la choisit (et les
// deux premières cartes Démarrage rapide proposées), HAL (robot Avancé) fait sa mise en place ; la partie est enregistrée au
// premier tour d'Alice, Alice humaine. Puis les robots finissent la partie (Alice comprise) : une erreur fait échouer l'outil.
// Usage : npm run agency:saves [-- <dossier de sortie, saves/agences par défaut>]
// Variante : npm run agency:saves -- <dossier> research <n° d'agence> : première graine (et paire de cartes Démarrage rapide)
// où Alice peut Rechercher une technologie dès son premier tour, enregistrée sous agence-NN-<nom>-recherche.json ;
// npm run agency:saves -- <dossier> alien <n° d'agence> : partie jouée par les robots jusqu'à un tour d'Alice où elle peut
// jouer une carte Alien de sa main (agence-NN-<nom>-alien.json)
import * as fs from 'fs';
import * as path from 'path';
import { DataLoader } from '../../src/core/DataLoader';
import { serializeGame } from '../../src/core/GamePersistence';
import { Game, GamePhase, HistoryEntry } from '../../src/core/types';
import { GameSetup, SeatConfig } from '../../src/session/GameSetup';
import { GameSession } from '../../src/session/GameSession';
import { AITurn } from '../../src/ai/AITurn';
import { uniqueId } from '../../src/core/ids';
import { TechnologySystem } from '../../src/systems/TechnologySystem';
import { CardSystem } from '../../src/systems/CardSystem';

const ROOT = path.resolve(__dirname, '../../..');
DataLoader.setReader(file => fs.promises.readFile(path.join(ROOT, 'public', file), 'utf-8'));
const out = path.resolve(process.argv[2] ?? path.join(ROOT, 'saves', 'agences'));
const print = (text: string) => process.stdout.write(`${text}\n`);
console.log = () => {};

// Alice humaine pendant la mise en place (la session fait choisir les robots dès le lancement), robote ensuite
const SEATS: SeatConfig[] = [{ name: 'Alice', type: 'human' }, { name: 'HAL', type: 'robot', aiDifficulty: 'MEDIUM' }];
const AGENCY_COUNT = 11;
const MAX_SEED = 2000;

/** Une étape de robot appliquée par la session ; l'historique est complété */
function robotStep(game: Game, entries: HistoryEntry[]): Game {
  const step = AITurn.playStep(game);
  if (step.kind === 'WAIT') throw new Error(`robot bloqué (manche ${game.currentRound}, phase ${game.phase})`);
  const result = step.kind === 'END_TURN'
    ? GameSession.applyRobotStep(game, { kind: 'END_TURN_DONE', end: AITurn.endTurn(game) })
    : GameSession.applyRobotStep(game, step);
  if (result.error) throw new Error(result.error);
  entries.push(...result.entries.map(e => ({ ...e, id: e.id ?? uniqueId() })));
  return result.game;
}

const slug = (name: string) => name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Alice choisit l'agence et ces cartes Démarrage rapide, les robots font leur mise en place : partie au premier tour d'Alice */
function setUp(setup: Game, agencyId: string, quickStartIds: string[], entries: HistoryEntry[]): Game {
  const chosen = GameSession.dispatch(GameSession.start(setup).game, setup.players[0].id, { type: 'SETUP_CHOICE', agencyId, quickStartIds });
  if (chosen.error) throw new Error(chosen.error);
  entries.push(...chosen.entries.map(e => ({ ...e, id: e.id ?? uniqueId() })));
  let game = { ...chosen.game, players: chosen.game.players.map((p, i) => (i === 0 ? { ...p, type: 'robot' as const, aiDifficulty: 'MEDIUM' as const } : p)) };
  for (let i = 0; i < 500 && !(game.phase === GamePhase.PLAYING && game.currentPlayerIndex === 0 && !game.interaction); i++) game = robotStep(game, entries);
  return game;
}

const asHuman = (game: Game): Game => ({ ...game, players: game.players.map((p, i) => (i === 0 ? { ...p, type: 'human' as const, aiDifficulty: undefined } : p)) });

/** Variante research : graine où Alice, avec l'agence n, peut Rechercher une technologie dès son premier tour */
async function researchSave(n: number): Promise<void> {
  const agencyId = `agency-${n}`;
  for (let seed = 1; seed <= MAX_SEED; seed++) {
    const setup = (await GameSetup.newGame(SEATS, { seed, expansion: true })).game;
    const offer = setup.players[0].setupOffer;
    if (!offer?.agencyIds.includes(agencyId)) continue;
    const ids = offer.quickStartIds;
    for (let a = 0; a < ids.length; a++) {
      for (let b = a + 1; b < ids.length; b++) {
        const entries: HistoryEntry[] = [];
        const game = setUp(setup, agencyId, [ids[a], ids[b]], entries);
        if (!TechnologySystem.canResearchTech(game, game.players[0].id).canResearch) continue;
        const name = setup.expansion!.agencies.find(x => x.id === agencyId)!.name;
        const file = path.join(out, `agence-${String(n).padStart(2, '0')}-${slug(name)}-recherche.json`);
        fs.writeFileSync(file, JSON.stringify(serializeGame(asHuman(game), entries)));
        print(`${agencyId} ${name} : graine ${seed}, cartes ${ids[a]} et ${ids[b]}, ${game.players[0].mediaCoverage} Médias → ${path.relative(ROOT, file)}`);
        return;
      }
    }
  }
  print(`${agencyId} : aucune graine jusqu'à ${MAX_SEED}`);
  process.exitCode = 1;
}

/** Variante alien : tour d'Alice (agence n) où une carte Alien de sa main est jouable, partie jouée par les robots */
async function alienSave(n: number): Promise<void> {
  const agencyId = `agency-${n}`;
  for (let seed = 1; seed <= MAX_SEED; seed++) {
    const setup = (await GameSetup.newGame(SEATS, { seed, expansion: true })).game;
    const offer = setup.players[0].setupOffer;
    if (!offer?.agencyIds.includes(agencyId)) continue;
    const entries: HistoryEntry[] = [];
    let game = setUp(setup, agencyId, offer.quickStartIds.slice(0, 2), entries);
    try {
      for (let i = 0; i < 6000 && game.phase !== GamePhase.FINAL_SCORING; i++) {
        const alice = game.players[0];
        const ready = game.currentPlayerIndex === 0 && !game.interaction && !alice.hasPerformedMainAction && game.phase === GamePhase.PLAYING;
        const alien = ready ? CardSystem.getHandCards(alice).find(c => c.id.startsWith('ET.') && CardSystem.canPlayCard(game, alice.id, c).canPlay) : undefined;
        if (alien) {
          const name = setup.expansion!.agencies.find(x => x.id === agencyId)!.name;
          const file = path.join(out, `agence-${String(n).padStart(2, '0')}-${slug(name)}-alien.json`);
          fs.writeFileSync(file, JSON.stringify(serializeGame(asHuman(game), entries)));
          print(`${agencyId} ${name} : graine ${seed}, manche ${game.currentRound}, carte Alien "${alien.name}" (${alien.id}) jouable → ${path.relative(ROOT, file)}`);
          return;
        }
        game = robotStep(game, entries);
      }
    } catch (error) {
      print(`graine ${seed} : ${(error as Error).message}`);
    }
  }
  print(`${agencyId} : aucune graine jusqu'à ${MAX_SEED}`);
  process.exitCode = 1;
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  if (process.argv[3] === 'research') { await researchSave(Number(process.argv[4])); return; }
  if (process.argv[3] === 'alien') { await alienSave(Number(process.argv[4])); return; }
  let failures = 0;
  for (let n = 1; n <= AGENCY_COUNT; n++) {
    const agencyId = `agency-${n}`;
    let seed = 1;
    let setup: Game | undefined;
    for (; seed <= MAX_SEED; seed++) {
      const candidate = (await GameSetup.newGame(SEATS, { seed, expansion: true })).game;
      if (candidate.players[0].setupOffer?.agencyIds.includes(agencyId)) { setup = candidate; break; }
    }
    if (!setup) { print(`${agencyId} : aucune graine jusqu'à ${MAX_SEED}`); failures++; continue; }
    const name = setup.expansion!.agencies.find(a => a.id === agencyId)!.name;
    try {
      let game = GameSession.start(setup).game;
      const entries: HistoryEntry[] = [];
      const offer = game.players[0].setupOffer!;
      const chosen = GameSession.dispatch(game, game.players[0].id, { type: 'SETUP_CHOICE', agencyId, quickStartIds: offer.quickStartIds.slice(0, 2) });
      if (chosen.error) throw new Error(chosen.error);
      game = chosen.game;
      entries.push(...chosen.entries.map(e => ({ ...e, id: e.id ?? uniqueId() })));
      game = { ...game, players: game.players.map((p, i) => (i === 0 ? { ...p, type: 'robot' as const, aiDifficulty: 'MEDIUM' as const } : p)) };
      // Mise en place des robots, jusqu'au premier tour d'Alice
      for (let i = 0; i < 500 && !(game.phase === GamePhase.PLAYING && game.currentPlayerIndex === 0 && !game.interaction); i++) game = robotStep(game, entries);
      if (game.players[0].agency?.id !== agencyId) throw new Error(`agence d'Alice : ${game.players[0].agency?.id}`);
      const save = { ...game, players: game.players.map((p, i) => (i === 0 ? { ...p, type: 'human' as const, aiDifficulty: undefined } : p)) };
      const file = path.join(out, `agence-${String(n).padStart(2, '0')}-${slug(name)}.json`);
      fs.writeFileSync(file, JSON.stringify(serializeGame(save, entries)));
      // Partie finie par les robots : l'agence se joue sans erreur
      for (let i = 0; i < 6000 && game.phase !== GamePhase.FINAL_SCORING; i++) game = robotStep(game, entries);
      if (game.phase !== GamePhase.FINAL_SCORING) throw new Error('partie non terminée');
      print(`${agencyId} ${name} : graine ${seed}, partie finie en ${game.currentRound} manches (${game.players.map(p => `${p.name} ${p.score} PV`).join(', ')}) → ${path.relative(ROOT, file)}`);
    } catch (error) {
      failures++;
      print(`${agencyId} ${name} : graine ${seed}, ERREUR ${(error as Error).message}`);
    }
  }
  process.exitCode = failures ? 1 : 0;
})();
