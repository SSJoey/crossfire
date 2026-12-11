import { expect, test, type Page } from '@playwright/test';

/**
 * Stage 6a: the host picks Plateau, the lobby names it, a run starts on it with its roads. Stage
 * 6b2: walking to the edge, my aura's edge is drawn over both levels.
 */

interface CrossfireDebug {
  phase: string;
  arena: { map: string; roads: boolean };
  height: { me: number; look: number };
  plateau: { terrainEdges: number; falls: number };
}

async function debugState(page: Page): Promise<CrossfireDebug> {
  return page.evaluate(() => (globalThis as unknown as { __crossfire: CrossfireDebug }).__crossfire);
}

const opened: Page[] = [];
test.afterEach(async () => {
  await Promise.all(opened.splice(0).map((p) => p.close()));
});

test('Plateau: picked on the host page, named in the lobby, played with no page errors', async ({
  browser,
}) => {
  const host = await browser.newPage();
  const player = await browser.newPage();
  opened.push(host, player);
  const errors: string[] = [];
  player.on('pageerror', (e) => errors.push(e.message));
  await host.goto('/host');
  const code = host.locator('#host-code');
  await expect(code).toHaveText(/^[A-HJ-NP-Z]{4}$/);
  await player.goto(`/?code=${(await code.textContent())!}&gfx=low`);
  await player.locator('#join-name').fill('Mo');
  await player.locator('#join-btn').click();

  const plateau = host.locator('#host-map-plateau');
  await plateau.click();
  await expect(plateau).toHaveAttribute('aria-pressed', 'true');
  await expect(player.locator('#lobby-map')).toHaveText('Map: Plateau');

  await player.locator('#lobby-ready').click();
  await expect(host.locator('#host-start')).toBeEnabled();
  await host.locator('#host-start').click();
  await expect.poll(async () => (await debugState(player)).phase).toBe('running');
  await expect.poll(async () => (await debugState(player)).arena.map).toBe('plateau');
  expect((await debugState(player)).arena.roads).toBe(true);
  // Stage 6b1: the run starts on the raised top, drawn 2 m up, and the camera looks at it.
  await expect.poll(async () => (await debugState(player)).height.me).toBeCloseTo(2, 1);
  expect((await debugState(player)).height.look).toBeCloseTo(2, 1);
  await player.screenshot({ path: 'test-results/plateau-6b1-top.png' });
  // Walk south until the hero drops off the edge: the drawn height falls to the low ground.
  await player.keyboard.down('s');
  // Stage 6b2: on the way, my aura crosses the cliff and its edge follows both levels.
  await expect
    .poll(async () => (await debugState(player)).plateau.terrainEdges, { timeout: 15000, intervals: [100] })
    .toBeGreaterThan(0);
  await player.screenshot({ path: 'test-results/plateau-6b2-edge.png' });
  await expect.poll(async () => (await debugState(player)).height.me, { timeout: 15000 }).toBeLessThan(0.05);
  await player.waitForTimeout(1500);
  await player.keyboard.up('s');
  await expect.poll(async () => (await debugState(player)).height.look, { timeout: 5000 }).toBeLessThan(0.3);
  await player.screenshot({ path: 'test-results/plateau-6a.png' });
  expect(errors).toEqual([]);
  await host.locator('#host-restart').click();
});
