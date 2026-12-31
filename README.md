# SETI – Adaptation numérique

Adaptation numérique du jeu de société **SETI** (Iello) en TypeScript et React, dans le navigateur : https://my-seti.netlify.app

- **Partie solo** contre 1 à 3 robots (Débutant, Avancé, Expert), sauvegardée automatiquement.
- **Partie en ligne** de 2 à 4 joueurs, humains ou robots, dans une salle rejointe par son code.
- **Tutoriel** interactif par chapitres, dont un par espèce rencontrée.
- **Extension Agences spatiales**, en option : agences, cartes Démarrage rapide, jetons Signal, espèces Glyphides, Amibe et Arkhos.

Règles de référence : [`seti-rules-fr.pdf`](./public/docs/seti-rules-fr.pdf), [`SETI-FAQ-FR.pdf`](./public/docs/SETI-FAQ-FR.pdf) et le [livret de l'extension](./public/docs/SETI_EXT-1_Agences-spatiales_Rulebook_FR_Light.pdf) ; documentation du jeu : [`documentation.md`](./public/docs/documentation.md) ; nouveautés : [`CHANGELOG.md`](./CHANGELOG.md).

## Démarrage

Prérequis : Node.js ≥ 20.19.

```bash
npm install
npm run dev        # lance le jeu sur http://localhost:5173
npm run server     # facultatif : serveur du jeu en ligne sur le port 8787
```

## Scripts

| Commande | Rôle |
| --- | --- |
| `npm run dev` | Serveur de développement Vite |
| `npm run server` | Compile puis lance le serveur du jeu en ligne |
| `npm run build` | Vérification de types puis build de production dans `dist/` |
| `npm run typecheck` / `npm run lint` | Types TypeScript / ESLint |
| `npm test` | Tests unitaires et de composants (Jest) |
| `npm run test:coverage` | Tests avec les seuils de couverture du moteur |
| `npm run test:e2e` | Tests de bout en bout (Playwright) |
| `npm run check` | Types, lint, cycles d'import, tests et build : à lancer avant un commit |
| `npm run bench:ai` / `npm run tune:ai` | Performance et réglage des robots |

La CI GitHub Actions (`.github/workflows/ci.yml`) vérifie chaque push sur `main` et chaque pull request.

## Structure

```
public/cards/      Cartes (CSV) : paquet principal, une feuille par espèce, extension
public/agencies/   Agences de l'extension
src/core/          Modèle de données, lecture des cartes, géométrie, sauvegardes, hasard
src/systems/       Règles métier : sondes, cartes, scans, ressources, technologies, espèces, agences
src/actions/       Une classe par action principale
src/engine/        Orchestration : moteur (Game.ts), création de partie, tours, interactions, décompte
src/session/       Point d'entrée des commandes, journal et annulation, salles et protocole en ligne
src/ai/            Robots
src/tutorial/      Tutoriel
src/ui/            Interface React
server/            Serveur WebSocket du jeu en ligne
test/, e2e/        Tests Jest et Playwright
openspec/          Spécifications
```

L'architecture et les conventions sont dans [`CLAUDE.md`](./CLAUDE.md) et [`.claude/rules/`](./.claude/rules/).

## Modifier les cartes

Les cartes sont décrites dans `public/cards/*.csv` (séparateur `;`) :

```
Id;Nom;Type;Texte;Action gratuite;Couleur scan;Revenu;Cout;Gain;Contrainte
```

Les colonnes `Gain` (lue par `src/core/DataLoader.ts`) et `Contrainte` (`src/core/passiveEffects.ts`) encodent les effets, par exemple `1 Sonde + 1 Média` ou `GAIN_ON_VISIT:jupiter:data:1`.

## Hébergement

L'interface est sur Netlify (`netlify.toml`), le serveur du jeu en ligne sur Render (`render.yaml`). Un push sur `main` met les deux à jour.

## Licence

Projet personnel, adaptation non officielle du jeu SETI (Iello, Czech Games Edition), dont les règles et les marques restent à leurs propriétaires.
