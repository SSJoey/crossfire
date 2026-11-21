import { expect, test, type Page } from '@playwright/test';

/**
 * Stage 3b (NOTES.md 2026-11-21, "Stage 3b planning"): with the citadel on, the lobby names the
 * team's powers; in the run Ember lights the Fire chip, the "G: Firebolts" cue shows at the start
 * spot (1 m off the wall), and G overcharges: the cue goes and the chip's ready ring with it.
 */

const opened: Page[] = [];
test.afterEach(async () => {
  await Promise.all(opened.splice(0).map((p) => p.close()));
});

test('Citadel powers: the summary, the Fire chip, the G cue and an overcharge', async ({ browser }) => {
  const host = await browser.newPage();
  const player = await browser.newPage();
  opened.push(host, player);
  await host.goto('/host');
  const code = host.locator('#host-code');
  await expect(code).toHaveText(/^[A-HJ-NP-Z]{4}$/);
  await host.locator('#host-citadel-on').click();

  await player.goto(`/?code=${(await code.textContent())!}&gfx=low`);
  await player.locator('#join-name').fill('Mo');
  await player.locator('#join-btn').click();
  await expect(player.locator('#lobby-powers')).toHaveText('Citadel powers: Firebolts (tier 1)');

  await player.locator('#lobby-ready').click();
  await expect(host.locator('#host-start')).toBeEnabled();
  await host.locator('#host-start').click();
  const fire = player.locator('#citadel-bar .power-chip.el-fire');
  await expect(fire).toBeVisible();
  await expect(fire).toHaveClass(/\blit\b/);
  await expect(fire).toHaveClass(/\bready\b/);
  await expect(player.locator('#citadel-bar .power-chip.el-water')).not.toHaveClass(/\blit\b/);
  const cue = player.locator('#overcharge-cue');
  await expect(cue).toHaveText('G: Firebolts');

  await player.keyboard.press('KeyG');
  await expect(cue).toBeHidden();
  await expect(fire).not.toHaveClass(/\bready\b/);
});
