/** Moteur du tutoriel (src/tutorial/engine), dans un morceau séparé du bundle : la plupart des parties s'en passent */
export type TutorialEngine = typeof import('../tutorial/engine');

let engine: Promise<TutorialEngine> | null = null;

/** Charge le moteur du tutoriel, une fois ; un échec (réseau) se retente à l'appel suivant */
export function loadTutorialEngine(): Promise<TutorialEngine> {
  engine ??= import('../tutorial/engine').catch(error => { engine = null; throw error; });
  return engine;
}
