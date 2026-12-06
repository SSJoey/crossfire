import { expect, test } from '@playwright/test';
import { closeTracked, track } from './pages';

/**
 * Stage P1a (NOTES.md 2026-12-07, "Stage P1 planning"): the lobby's role label, the XP text, the
 * HUD switches in Settings, H hiding every panel, and no F in the controls list. The rules are
 * unit-tested.
 */

test.afterEach(closeTracked);

test('role label, XP text, HUD switches and H', async ({ browser }) => {
  test.setTimeout(120_000);
  const host = track(await browser.newPage());
  const player = track(await browser.newPage({ viewport: { width: 1366, height: 768 } }));
  await host.goto('/host');
  const codeEl = host.locator('#host-code');
  await expect(codeEl).toHaveText(/^[A-HJ-NP-Z]{4}$/);
  await player.goto(`/?code=${(await codeEl.textContent())!}&gfx=low`);
  await player.locator('#join-name').fill('Pa');
  await player.locator('#join-btn').click();
  await player.locator('#pick-bastion').click();
  await expect(player.locator('#lobby-players .role')).toHaveText('Melee · Earth');
  await player.locator('#lobby-ready').click();
  await expect(host.locator('#host-start')).toBeEnabled();
  await host.locator('#host-start').click();
  await expect(player.locator('#hud-xp')).toBeAttached();

  await expect(player.locator('#hud-xp .xp-text')).toHaveText(/^\d+ \/ \d+ XP$/);
  const help = player.locator('#hud-help');
  await expect(help).toContainText('Stand next to a fallen teammate');
  await expect(help).not.toContainText('hold near a fallen');

  // A Settings switch hides one panel; H hides all and shows them again.
  await expect(player.locator('#team-panel')).toBeVisible();
  await player.locator('#settings-btn').click();
  await player.locator('#set-hud-team').uncheck();
  await player.locator('#settings-close').click();
  await expect(player.locator('#team-panel')).toBeHidden();
  await expect(player.locator('#hud-xp')).toBeVisible();
  await player.keyboard.press('KeyH');
  await expect(player.locator('#hud-xp')).toBeHidden();
  await expect(player.locator('#minimap')).toBeHidden();
  await player.keyboard.press('KeyH');
  await expect(player.locator('#hud-xp')).toBeVisible();
  await expect(player.locator('#team-panel')).toBeHidden();
});
