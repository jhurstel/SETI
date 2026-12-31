---
paths:
  - "src/core/history*.ts"
  - "src/core/TurnUndo.ts"
  - "src/session/SessionJournal.ts"
  - "src/session/PlayerView.ts"
  - "src/session/Revelation.ts"
  - "src/session/GameSession.ts"
  - "src/session/GameRoom.ts"
  - "src/ui/HistoryBoardUI.tsx"
  - "src/ui/components/HistoryProgressBar.tsx"
  - "src/ui/hooks/useUndo.ts"
---

# Historique et annulation

- `HistoryEntry { message, kind?, playerId, sequenceId, previousState }`. **`kind`** (`turn`, `round` avec son numéro `round`, `roundEnd`, `finalScoring`, `note`, `discovery`) : ce que lisent l'annulation, le découpage en tours et les annonces, par `historyKind` et `isSeparator` (`core/historyKind.ts`), jamais le texte du message (sauf pour les anciennes lignes sans `kind`, `test/HistoryKind.test.ts`) ; un nouveau séparateur « --- … --- » porte son `kind`. `sequenceId` regroupe les entrées d'une même action et sert à l'undo. Le journal est tenu par `SessionJournal` : la première entrée de chaque commande garde l'état d'avant (file d'interactions comprise), seulement depuis le début de l'avant-dernier tour de chaque joueur humain (on peut encore revenir au tour qu'on vient de finir, robots compris) ; `undoLast` revient au début de la séquence, `undoTurn` au début du tour. `append(log, entries, before, humains, { after, playerId, robot })` : une commande sans entrée (ouverture d'un achat, renoncement) laisse une entrée technique `silent` (message vide, séquence de l'interaction à laquelle elle répond, sinon de celle qu'elle ouvre : renoncer au dernier bonus d'un scan reste dans la séquence du scan), jamais affichée (`HistoryList`), gardée par la sauvegarde. `canUndoLast` décide si ↩ est proposé (pas pendant qu'un robot joue). **Annulation stricte** (`game.strictUndo`, option de `GameSetup.newGame`, case de Nouvelle partie ; absente dans le tutoriel et les anciennes sauvegardes) : la première entrée d'une commande révélatrice (`revealedTo`, sans le hasard pour une étape de robot) porte `barrier` ; `undoLast` et `findTurnUndoPoint` ne restaurent jamais un état d'avant la dernière barrière (`lastBarrierIndex`), `undoBlockedReason` donne la raison affichée (`test/UndoAudit.test.ts`). Le moteur ne garde pas d'instantanés (l'ancien `game.history`, jamais utilisé, faisait passer l'état de 170 Ko à plus de 10 Mo en fin de partie). Les messages sont en français et affichés au joueur.
- Un passage qu'un seul joueur a le droit de lire (nom d'une carte piochée face cachée : pioche, achat dans la pioche, échange, bonus, réservation, carte Alien de la pioche, cartes de découverte) s'écrit `privateText(propriétaire, texte)` (`core/historyText.ts`) : l'historique affiché le montre au seul joueur humain qui en est propriétaire (`textFor` dans `HistoryBoardUI`, jeu local compris : les noms des cartes reçues ou piochées par un robot n'y apparaissent pas), `viewEntries` (`session/PlayerView.ts`) le retire pour les autres joueurs en ligne. Tout nouveau message qui nomme une carte cachée doit l'utiliser (`test/PrivateHistory.test.ts`).
- La première entrée de l'action principale d'un tour porte son type `mainActionType` (posé par `GameEngine.executeAction`) et `mainAction` (posé par `GameSession`, joueur et robot), tous deux gardés par la sauvegarde ; `core/historyTimeline.ts` découpe l'historique en manches et en tours, avec l'action principale de chaque tour, son type et sa cible lue dans les messages (planète, carte, premier secteur scanné, technologie acquise), pour le résumé de la partie (`ui/components/HistoryProgressBar` : hexagone de l'action et infobulle dans l'écran de fin, barre de la carte « Continuer » de l'accueil).
- Le moteur rédige le message de chaque action (y compris orbite et atterrissage) puis ses conséquences avec le même `sequenceId` ; l'historique indente ces conséquences sous l'action.
