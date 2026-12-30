import React, { useEffect, useState } from 'react';
import { AIDifficulty } from '../../core/types';
import { readPlayerName, writePlayerName } from '../playerName';
import { PlayerNameField, SeatChoice, SeatList } from './SetupFields';
import './SettingsModal.css';
import './NewGameModal.css';

interface NewGameModalProps {
  visible: boolean;
  /**
   * Nom du joueur, niveau de chaque robot (dans l'ordre des places), annulation stricte ; le premier joueur est tiré
   * au hasard
   */
  onConfirm: (playerName: string, robots: AIDifficulty[], strictUndo: boolean, expansion: boolean) => void;
  onCancel: () => void;
}

/** Nom du joueur s'il n'en saisit pas */
const DEFAULT_NAME = 'Joueur';

/** Nouvelle partie solo : votre nom et les robots (même liste de places que Partie en ligne › Créer une salle) */
export const NewGameModal: React.FC<NewGameModalProps> = ({ visible, onConfirm, onCancel }) => {
  const [name, setName] = useState(readPlayerName);
  // Places des robots (sans choix « Humain ») : un Expert par défaut
  const [robots, setRobots] = useState<SeatChoice[]>(['EXPERT']);
  // Annulation stricte : désactivée par défaut, fixée pour toute la partie
  const [strictUndo, setStrictUndo] = useState(false);
  const [expansion, setExpansion] = useState(false);
  // À chaque ouverture : le dernier nom saisi (il a pu changer dans la fenêtre Partie en ligne)
  useEffect(() => { if (visible) setName(readPlayerName()); }, [visible]);

  // Le nom saisi est gardé pour la prochaine partie (locale ou en ligne)
  const start = () => {
    const trimmed = name.trim();
    if (trimmed) writePlayerName(trimmed);
    onConfirm(trimmed || DEFAULT_NAME, robots.filter((r): r is AIDifficulty => r !== 'human'), strictUndo, expansion);
  };

  // Échap annule, Entrée lance la partie
  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
      else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) start();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!visible) return null;

  return (
    <div className="seti-modal-overlay seti-modal-overlay--newgame" onClick={onCancel}>
      <div className="seti-modal-content seti-newgame-modal" role="dialog" aria-modal="true" aria-labelledby="seti-newgame-title" onClick={e => e.stopPropagation()}>
        <header className="seti-newgame-header">
          <h2 id="seti-newgame-title">Nouvelle partie</h2>
          <p>Vous contre 1 à 3 robots</p>
        </header>

        <PlayerNameField id="seti-newgame-name" value={name} onChange={setName} />

        <section className="seti-newgame-section">
          <h3>Places · {robots.length + 1} joueurs</h3>
          <SeatList hostName={name.trim() || DEFAULT_NAME} seats={robots} onChange={setRobots} />
        </section>

        <section className="seti-newgame-section">
          <h3>Extension</h3>
          <label className="seti-newgame-option">
            <input type="checkbox" checked={expansion} onChange={e => setExpansion(e.target.checked)} />
            Extension Agences spatiales
          </label>
          <p className="seti-newgame-hint">
            Partie en 4 manches : chacun choisit une agence et deux cartes Démarrage rapide, avec les jetons Signal et
            les nouvelles espèces.
          </p>
        </section>

        <section className="seti-newgame-section">
          <h3>Annulation</h3>
          <label className="seti-newgame-option">
            <input type="checkbox" checked={strictUndo} onChange={e => setStrictUndo(e.target.checked)} />
            Annulation stricte
          </label>
          <p className="seti-newgame-hint">
            Une action qui révèle une information cachée (carte piochée, nouvelle carte de la rangée, pile de fin de manche…)
            ne s'annule plus, comme en ligne. Réglage fixé pour toute la partie.
          </p>
        </section>

        <div className="seti-newgame-actions">
          <button type="button" onClick={onCancel} className="seti-newgame-btn secondary">Annuler</button>
          <button type="button" onClick={start} className="seti-newgame-btn primary" autoFocus>Commencer</button>
        </div>
      </div>
    </div>
  );
};
