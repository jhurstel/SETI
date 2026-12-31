/**
 * Feuilles de style de l'interface, dans un ordre fixe : à priorité égale, la dernière l'emporte, et certaines règles en
 * dépendent (curseurs, bordures des cartes, disposition sur mobile). Importé en premier par main.tsx : sans lui, l'ordre
 * suivrait le découpage du code en morceaux (écran de jeu chargé à la demande). Une nouvelle feuille s'ajoute ici.
 */
import './styles/tokens.css';
import './styles/buttons.css';
import './components/AmoebaBoard.css';
import './components/CardFace.css';
import './components/CardBack.css';
import './components/ArkhosBoard.css';
import './TechnologyBoardUI.css';
import './HistoryBoardUI.css';
import './components/AgencyFace.css';
import './components/HistoryProgressBar.css';
import './components/PlayerKindIcon.css';
import './components/BoardTooltips.css';
import './SolarSystemBoardUI.css';
import './components/PlayerComputer.css';
import './modals/HandModal.css';
import './PlayerBoardUI.css';
import './components/Announcement.css';
import './HomeScreen.css';
import './components/FirstPlayerDraw.css';
import './ObjectiveBoardUI.css';
import './CardRowUI.css';
import './components/TranslationBoard.css';
import './AlienBoardUI.css';
import './components/CentaurienMessageTile.css';
import './modals/SettingsModal.css';
import './modals/NewGameModal.css';
import './components/TutorialOverlay.css';
import './PlanetBoardUI.css';
import './BoardUI.css';
import './modals/BugReportModal.css';
