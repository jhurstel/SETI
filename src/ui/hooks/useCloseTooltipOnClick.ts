import { useEffect, useRef } from 'react';
import { hasActiveTooltip } from '../tooltipStore';

/*
 * Infobulles sur écran tactile (téléphone, tablette). Un appui simule le survol (l'infobulle s'ouvre) puis le clic,
 * qui la refermait aussitôt.
 * - Appui simple sur un élément marqué `data-tap-tooltip` (cartes, planètes, objets du système solaire, ressources) :
 *   l'infobulle reste ouverte ; un nouvel appui sur le même élément la referme, un appui ailleurs aussi.
 * - Appui long sur n'importe quel élément qui a une infobulle : elle s'ouvre (survol simulé) et reste ouverte, sans
 *   déclencher le clic ni le menu du navigateur.
 * - Bouton, grisé ou non (actions, annuler, Jouer et Défausser d'une carte…), ou élément marqué
 *   `data-long-press-tooltip` (cercle de mission à recouvrir) : un appui simple ne fait que le clic, sans infobulle (ni
 *   la sienne ni celle de la carte qui le contient) ; seul un appui long l'ouvre.
 */
const LONG_PRESS_MS = 450;
const LONG_PRESS_TOLERANCE = 10;

let lastPointerType = 'mouse';
/** Élément `data-tap-tooltip` dont l'infobulle a été gardée ouverte par le dernier appui */
let tapAnchor: Element | null = null;
/** Décision prise pour le clic en cours (une fois pour tous les écouteurs) : garder l'infobulle ouverte */
let decidedClick: Event | null = null;
let keepOnThisClick = false;
/** Appui long en cours ou déclenché : le clic qui le suit éventuellement est ignoré */
let longPressTimer: ReturnType<typeof setTimeout> | null = null;
let longPressStart: { x: number; y: number; target: Element } | null = null;
let longPressFired = false;
/** Élément survolé (survol réel ou simulé) depuis le dernier appui */
let hoveredSincePress: Element | null = null;

const isTouch = () => lastPointerType === 'touch' || lastPointerType === 'pen';

function cancelLongPress() {
  if (longPressTimer) clearTimeout(longPressTimer);
  longPressTimer = null;
  longPressStart = null;
}

/** Survol simulé en cours (appui long) : il passe même sur un élément à infobulle sur appui long */
let simulating = false;

/** Survol simulé de l'élément pressé : ouvre son infobulle (onMouseEnter de React, comme à la souris) */
function simulateHover(target: Element) {
  simulating = true;
  try {
    target.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, cancelable: true, view: window }));
  } finally {
    simulating = false;
  }
}

/** Une infobulle est affichée : celle du jeu (tooltipStore) ou une infobulle locale (HoverTooltip, fenêtres de choix) */
const tooltipShown = () => hasActiveTooltip() || (typeof document !== 'undefined' && !!document.querySelector('.seti-tooltip'));

/** Boutons du jeu : boutons, hexagones des actions */
const BUTTON_SELECTOR = 'button, [role="button"], .obs-track-slot';

/**
 * Élément dont l'infobulle ne s'ouvre que sur un appui long : marqué `data-long-press-tooltip`, ou bouton actif (pas
 * un bouton qui contient lui-même un élément à infobulle au toucher, comme une carte)
 */
function longPressOnly(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest('[data-long-press-tooltip]')) return true;
  const button = target.closest(BUTTON_SELECTOR);
  const tapElement = target.closest('[data-tap-tooltip]');
  return !!button && !(tapElement && button.contains(tapElement));
}

if (typeof document !== 'undefined') {
  // Survol (réel ou simulé) depuis le dernier appui : sans lui, l'infobulle de l'élément touché ne s'est pas ouverte
  document.addEventListener('mouseover', (e: MouseEvent) => {
    // Survol envoyé par le navigateur après un appui simple sur un élément à infobulle sur appui long : ignoré
    if (isTouch() && !simulating && longPressOnly(e.target)) { e.stopPropagation(); return; }
    hoveredSincePress = e.target instanceof Element ? e.target : null;
  }, true);

  document.addEventListener('pointerdown', (e: PointerEvent) => {
    lastPointerType = e.pointerType;
    hoveredSincePress = null;
    longPressFired = false;
    cancelLongPress();
    if (!isTouch() || !(e.target instanceof Element)) return;
    // Dans le jeu seulement (pas dans un champ de saisie)
    if (e.target.closest('input, textarea')) return;
    longPressStart = { x: e.clientX, y: e.clientY, target: e.target };
    longPressTimer = setTimeout(() => {
      const start = longPressStart;
      longPressTimer = null;
      if (!start) return;
      longPressFired = true;
      simulateHover(start.target);
      // L'infobulle ouverte ainsi reste ouverte : un nouvel appui sur le même élément la referme
      tapAnchor = start.target.closest('[data-tap-tooltip]') ?? start.target;
    }, LONG_PRESS_MS);
  }, true);

  document.addEventListener('pointermove', (e: PointerEvent) => {
    if (!longPressStart) return;
    if (Math.hypot(e.clientX - longPressStart.x, e.clientY - longPressStart.y) > LONG_PRESS_TOLERANCE) cancelLongPress();
  }, true);
  document.addEventListener('pointerup', cancelLongPress, true);
  document.addEventListener('pointercancel', cancelLongPress, true);

  // Pas de menu du navigateur après un appui long dans le jeu
  document.addEventListener('contextmenu', (e: Event) => {
    if (isTouch() && (longPressFired || longPressTimer)) e.preventDefault();
  }, true);

  // Décision du clic, avant les écouteurs des composants : ignorer le clic d'un appui long, garder ou fermer l'infobulle
  document.addEventListener('click', (e: MouseEvent) => {
    decidedClick = e;
    keepOnThisClick = false;
    if (!isTouch()) { tapAnchor = null; return; }
    if (longPressFired) {
      longPressFired = false;
      keepOnThisClick = true;
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    const target = e.target as Element | null;
    // Appui simple sur un élément à infobulle sur appui long : un clic ordinaire, qui referme les infobulles
    const anchor = longPressOnly(target) ? null : target?.closest?.('[data-tap-tooltip]') ?? null;
    if (!anchor) { tapAnchor = null; return; }
    if (anchor === tapAnchor && tooltipShown()) {
      // Nouvel appui sur l'élément dont l'infobulle est ouverte : elle se ferme
      tapAnchor = null;
      return;
    }
    // Le navigateur ne renvoie pas de survol quand on touche de nouveau l'élément déjà « survolé » (infobulle refermée
    // entre-temps : appui précédent, autre plateau, partie mise à jour) : on le simule pour la rouvrir. De même si le
    // survol reçu n'est pas celui de cet élément ou n'a ouvert aucune infobulle.
    if (target && (!tooltipShown() || !hoveredSincePress || !anchor.contains(hoveredSincePress))) simulateHover(target);
    tapAnchor = anchor;
    keepOnThisClick = true;
  }, true);
}

/** Le clic doit laisser l'infobulle ouverte (appui tactile qui vient de l'ouvrir, ou appui long) */
function keepsTooltipOpen(e: MouseEvent): boolean {
  return e === decidedClick && keepOnThisClick;
}

/**
 * Appui tactile qui vient d'ouvrir (ou de rouvrir) l'infobulle de l'élément touché, au lieu de la refermer. Une carte
 * de la main sélectionnée dont l'infobulle a été refermée (appui sur l'infobulle, ailleurs…) reste alors sélectionnée :
 * sélection et infobulle vont ensemble.
 */
export function tapOpenedTooltip(e: MouseEvent): boolean {
  return isTouch() && e === decidedClick && keepOnThisClick;
}

/**
 * Ferme une infobulle au clic. Une infobulle ne se ferme d'habitude qu'en quittant son élément, ce qui n'arrive
 * jamais quand le clic le fait disparaître ou le déplace (carte jouée ou sélectionnée, sonde posée sur une planète).
 * Le clic est traité d'abord par l'élément cliqué, puis l'infobulle se ferme (sauf sur écran tactile, voir plus haut).
 */
export function useCloseTooltipOnClick(close: () => void) {
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const handleClick = (e: MouseEvent) => { if (!keepsTooltipOpen(e)) closeRef.current(); };
    document.addEventListener('click', handleClick);
    return () => document.removeEventListener('click', handleClick);
  }, []);
}
