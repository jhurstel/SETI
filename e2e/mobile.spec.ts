import { test, expect, Page } from '@playwright/test';
import { anyAvailableAction, availableAction, probesOnBoard, startLocalGame } from './helpers';

// Téléphone : écran étroit et tactile
test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

/** Boutons visibles sans nom accessible (ni texte, ni aria-label) : un lecteur d'écran ne pourrait pas les annoncer */
const unnamedButtons = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('button, [role="button"]')]
  .filter(el => el.offsetParent !== null && !el.innerText.trim() && !el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby'))
  .map(el => el.outerHTML.slice(0, 120)));

/** La page ne défile pas de côté : rien ne dépasse de l'écran */
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test('téléphone : nouvelle partie, premier tour et message entier, sans rien qui dépasse', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Nouvelle Partie' })).toBeVisible();
  expect(await unnamedButtons(page)).toEqual([]);
  expect(await overflow(page)).toBeLessThanOrEqual(0);

  await startLocalGame(page);
  await expect(anyAvailableAction(page).first()).toBeVisible();
  expect(await unnamedButtons(page)).toEqual([]);
  expect(await overflow(page)).toBeLessThanOrEqual(0);

  // Le message du haut tient en entier, à la hauteur d'une ligne d'onglets
  const toast = page.locator('.seti-toast');
  await expect(toast).toHaveText('Choisissez une action principale ou gratuite.');
  expect(await toast.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight + 1)).toBe(true);

  const probes = await probesOnBoard(page).count();
  await availableAction(page, 'Lancer une sonde').tap();
  await expect(probesOnBoard(page)).toHaveCount(probes + 1);
});
