import { test, expect } from '@playwright/test';
import { startLocalGame } from './helpers';

test('partie en cours : une erreur propose de signaler le problème, et la fenêtre du rapport s\'ouvre', async ({ page }) => {
  await startLocalGame(page);
  await page.evaluate(() => { setTimeout(() => { throw new Error('erreur de test'); }); });
  const notice = page.locator('.seti-error-notice');
  await expect(notice).toBeVisible();
  await notice.getByRole('button', { name: 'Signaler' }).click();
  await expect(notice).toHaveCount(0);
  await expect(page.locator('.seti-report-panel')).toBeVisible();
});
