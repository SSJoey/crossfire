import { expect, test } from '@playwright/test';

// Stage 1e.3: the host page chooses a bot's hero when adding it, and can change it in the lobby.
test('host page adds a Gale bot and changes it to Tide', async ({ page }) => {
  await page.goto('/host');
  await expect(page.locator('#host-code')).toHaveText(/^[A-HJ-NP-Z]{4}$/);

  const choice = page.locator('#host-bot-hero');
  await expect(choice).toHaveValue('random');
  await choice.selectOption('gale');
  await page.locator('#host-add-bot').click();

  const row = page.locator('#host-players li', { hasText: 'Bot 1' });
  await expect(row).toBeVisible({ timeout: 15_000 });
  const rowHero = row.locator('select.bot-hero');
  await expect(rowHero).toHaveValue('gale');

  await rowHero.selectOption('tide');
  // The row is redrawn from the server's state, so this shows the server took the change.
  await expect(page.locator('#host-players li', { hasText: 'Bot 1' }).locator('select.bot-hero')).toHaveValue(
    'tide',
  );
});
