import { expect, test } from '@playwright/test';
import { dismissFirstPlayerDraw } from './helpers';

/** Écrans vérifiés : ordinateur (900 et 720 px de haut) et téléphones de 320 à 430 px de large */
const SCREENS = [[1600, 900], [1280, 720], [430, 932], [412, 915], [390, 844], [375, 667], [360, 740], [320, 568]];

test("mise en place de l'extension : agences entières dans la fenêtre et bouton Valider visible, quel que soit l'écran", async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Nouvelle Partie' }).click();
  await page.getByLabel('Extension Agences spatiales').check();
  await page.getByRole('button', { name: 'Commencer' }).click();
  await dismissFirstPlayerDraw(page);
  const setup = page.locator('.seti-choice-modal', { hasText: 'Gardez 1 agence et 2 cartes Démarrage rapide' });
  await expect(setup).toBeVisible({ timeout: 30_000 });

  for (const [width, height] of SCREENS) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(300);
    const frame = (await setup.boundingBox())!;
    const confirm = (await setup.getByRole('button', { name: 'Valider' }).boundingBox())!;
    expect(confirm.y + confirm.height, `Valider à ${width} × ${height}`).toBeLessThanOrEqual(frame.y + frame.height);
    for (const agency of await setup.locator('.seti-agency-face').all()) {
      const face = (await agency.boundingBox())!;
      expect(face.x + face.width, `agence à ${width} × ${height}`).toBeLessThanOrEqual(frame.x + frame.width);
    }
    // Rien à faire défiler sur le côté
    const hidden = await setup.locator('.seti-choice-modal-options').evaluate(e => e.scrollWidth - e.clientWidth);
    expect(hidden, `débordement à ${width} × ${height}`).toBeLessThanOrEqual(1);
  }
});
