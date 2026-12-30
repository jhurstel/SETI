import { useMemo } from 'react';
import { useGameSession } from '../hooks/useGameSession';
import { useOnlineSession } from '../hooks/useOnlineSession';

/**
 * Partie affichée et son journal : la partie locale (GameSession), ou la partie en ligne, qui vient du serveur (vue de ce
 * joueur) et où partent les commandes
 */
export function useDisplayedGame(callbacks: Parameters<typeof useOnlineSession>[0]) {
  const session = useGameSession();
  const online = useOnlineSession(callbacks);
  const isOnline = online.active || !!online.game;
  const realGame = isOnline ? online.game : session.game;
  /** Joueur de cet écran : sa place en ligne, sinon le joueur humain de la partie locale */
  const me = isOnline ? online.me : session.game?.players.find(p => p.type === 'human')?.id;
  // En ligne, les autres joueurs humains se jouent ailleurs : l'affichage les traite comme des robots
  // (actions désactivées pendant leur tour) ; les vrais types restent dans realGame
  const game = useMemo(() => (realGame && isOnline
    ? { ...realGame, players: realGame.players.map(p => (p.id !== me && p.type === 'human' ? { ...p, type: 'robot' as const } : p)) }
    : realGame), [realGame, isOnline, me]);
  // Joueurs humains d'autres écrans (en ligne) : liste gardée tant que la partie ne change pas (plateau mémoïsé)
  const remoteHumanIds = useMemo(
    () => (isOnline && realGame ? realGame.players.filter(p => p.type === 'human' && p.id !== me).map(p => p.id) : undefined),
    [isOnline, realGame, me],
  );
  return {
    session, online, isOnline, realGame, game, me, remoteHumanIds,
    gameRef: isOnline ? online.gameRef : session.gameRef,
    historyLog: isOnline ? online.state.entries : session.historyLog,
  };
}

export type DisplayedGame = ReturnType<typeof useDisplayedGame>;
