import { expect, test, type Page } from '@playwright/test';
import { closeTracked, track } from './pages';

/**
 * Stage 3f (NOTES.md 2026-11-25): the camera option. Overview from the settings panel is kept
 * after a reload and centres the hold point; aim still lands on the ground point under the
 * mouse; V flips the camera in game and is saved. The camera math is unit-tested.
 */

interface CrossfireDebug {
  phase: string;
  me: { x: number; z: number; status: string } | null;
  holdScreen: { x: number; y: number };
  meScreen: { x: number; y: number };
  camera: { mode: string; fitRadius: number; dist: number; reserve: number; aimX: number; aimZ: number };
}

async function debugState(page: Page): Promise<CrossfireDebug> {
  return page.evaluate(() => (globalThis as unknown as { __crossfire: CrossfireDebug }).__crossfire);
}

test.afterEach(closeTracked);

test('Overview: remembered, centred on the hold point, aim on the ground; V flips it', async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const host = track(await browser.newPage());
  const player = track(await browser.newPage({ viewport: { width: 1366, height: 768 } }));
  await host.goto('/host');
  const codeEl = host.locator('#host-code');
  await expect(codeEl).toHaveText(/^[A-HJ-NP-Z]{4}$/);
  const code = (await codeEl.textContent())!;

  await player.goto(`/?code=${code}&gfx=low`);
  expect((await debugState(player)).camera.mode).toBe('close');
  // Overview from the settings panel, then a reload: still Overview.
  await player.locator('#settings-btn').click();
  await expect(player.locator('#set-camera')).toHaveValue('close');
  await player.locator('#set-camera').selectOption('overview');
  await player.locator('#settings-close').click();
  expect((await debugState(player)).camera.mode).toBe('overview');
  await player.reload();
  expect((await debugState(player)).camera.mode).toBe('overview');
  await player.locator('#settings-btn').click();
  await expect(player.locator('#set-camera')).toHaveValue('overview');
  await player.locator('#settings-close').click();

  await player.locator('#join-name').fill('Vi');
  await player.locator('#join-btn').click();
  await player.locator('#pick-bastion').click();
  await player.locator('#lobby-ready').click();
  await expect(host.locator('#host-start')).toBeEnabled();
  await host.locator('#host-start').click();
  await expect.poll(async () => (await debugState(player)).me?.status).toBe('standing');

  // The hold point sits at the centre of the band above the HUD (kit bar, controls list).
  const box = (await player.locator('#game-canvas').boundingBox())!;
  await expect
    .poll(async () => {
      const d = await debugState(player);
      const h = d.holdScreen;
      return d.camera.reserve > 0
        ? Math.hypot(h.x - box.width / 2, h.y - ((1 - d.camera.reserve) / 2) * box.height)
        : 99;
    })
    .toBeLessThan(2);
  // The kit bar sits below the ring's near edge: the band covers it.
  const kit = await player.locator('.hud.panel.bar').first().boundingBox();
  if (kit)
    expect(kit.y - box.y).toBeGreaterThanOrEqual(
      (1 - (await debugState(player)).camera.reserve) * box.height - 2,
    );
  const s = await debugState(player);
  // 3l round 2: 75% of the ring plus its margin (16.5 m in normal mode).
  expect(s.camera.fitRadius).toBeGreaterThanOrEqual(16.5 - 1e-6);

  // Aim projects onto the ground: the mouse on the hold point aims at (0, 0), on my hero at me.
  await player.mouse.move(box.x + s.holdScreen.x, box.y + s.holdScreen.y);
  await expect
    .poll(async () => {
      const c = (await debugState(player)).camera;
      return Math.hypot(c.aimX, c.aimZ);
    })
    .toBeLessThan(0.3);
  const me = await debugState(player);
  await player.mouse.move(box.x + me.meScreen.x, box.y + me.meScreen.y);
  await expect
    .poll(async () => {
      const d = await debugState(player);
      return Math.hypot(d.camera.aimX - d.me!.x, d.camera.aimZ - d.me!.z);
    })
    .toBeLessThan(0.5);

  // V flips the camera in game, and the choice is saved.
  await player.locator('#game-canvas').focus();
  await player.keyboard.press('KeyV');
  await expect.poll(async () => (await debugState(player)).camera.mode).toBe('close');
  const saved = await player.evaluate(() => localStorage.getItem('crossfire.settings'));
  expect(JSON.parse(saved!)).toMatchObject({ camera: 'close' });
  await player.keyboard.press('KeyV');
  await expect.poll(async () => (await debugState(player)).camera.mode).toBe('overview');
});
