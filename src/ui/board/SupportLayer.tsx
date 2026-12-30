import React from 'react';
import { browserEnv, buildBugReport } from '../bugReport';
import { ErrorNotice } from '../components/ErrorNotice';
import { listErrors } from '../errorLog';
import { readAutosave } from '../hooks/useAutosave';
import { BugReportModal } from '../modals/BugReportModal';
import type { DisplayedGame } from './useDisplayedGame';

/** Signaler un problème : message discret après une erreur hors de l'affichage, fenêtre du rapport (aussi ouverte par l'accueil) */
export const SupportLayer: React.FC<{ displayed: DisplayedGame; isTutorial: boolean; visible: boolean; setVisible: (visible: boolean) => void }> = ({ displayed: { session, online, isOnline }, isTutorial, visible, setVisible }) => {
  // Rapport construit au téléchargement (partie affichée, sinon autosauvegarde)
  const buildReport = (comment: string) => {
    const seat = online.state.seat;
    return buildBugReport({
      comment,
      mode: isOnline ? 'online' : isTutorial ? 'tutorial' : session.game ? 'solo' : 'none',
      game: isOnline ? null : session.game,
      historyLog: session.historyLog,
      autosave: isOnline || session.game ? null : readAutosave(),
      // Code et joueur seulement : le jeton de la place n'est jamais recopié
      online: isOnline && seat ? { code: seat.code, playerId: seat.playerId, game: online.game, entries: online.state.entries } : undefined,
      errors: listErrors(),
      env: browserEnv(),
    });
  };
  return (
    <>
      <ErrorNotice hidden={visible} onReport={() => setVisible(true)} />
      {visible && <BugReportModal buildReport={buildReport} onClose={() => setVisible(false)} />}
    </>
  );
};
