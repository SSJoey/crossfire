import { expect, test, type Page } from '@playwright/test';
import { closeTracked, track } from './pages';

/**
 * Stage 1e.2 in the browser, on the real room: a new enemy shows as a telegraph mark on the
 * ground before it rises, and wave 1's rushers are drawn with their own model. The boss bar,
 * the slam and the victory screen need wave 10: they are unit-tested (tests/unit/client/enemies1e)
 * and checked in the playtest (NOTES.md 2026-11-11, 1e.2 planning).
 */
interface CrossfireDebug {
  phase: string;
  me: { status: string } | null;
  telegraphs: number;
  enemyKinds: Record<string, number>;
  enemyBolts: number;
  boss: number | null;
  result: string;
}

async function debugState(page: Page): Promise<CrossfireDebug> {
  return page.evaluate(() => (globalThis as unknown as { __crossfire: CrossfireDebug }).__crossfire);
}

test.afterEach(closeTracked);

test('telegraph marks show before wave 1’s rushers rise with their own model', async ({ browser }) => {
  const host = track(await browser.newPage());
  const player = track(await browser.newPage());
  const errors: string[] = [];
  player.on('pageerror', (e) => errors.push(e.message));
  player.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const models: string[] = [];
  player.on('response', (r) => {
    if (r.url().includes('/models/') && r.ok()) models.push(r.url().split('/models/')[1]!);
  });

  await host.goto('/host');
  const code = host.locator('#host-code');
  await expect(code).toHaveText(/^[A-HJ-NP-Z]{4}$/);
  await player.goto(`/?code=${(await code.textContent())!}&gfx=low`);
  await player.locator('#join-name').fill('Tess');
  await player.locator('#join-btn').click();
  await player.locator('#lobby-ready').click();
  await expect(host.locator('#host-start')).toBeEnabled();
  await host.locator('#host-start').click();
  await expect.poll(async () => (await debugState(player)).me?.status).toBe('standing');

  // Every skeleton kind's model loaded with the heroes.
  for (const f of ['Skeleton_Minion.glb', 'Skeleton_Warrior.glb', 'Skeleton_Mage.glb', 'Skeleton_Boss.glb'])
    expect(models, f).toContain(f);

  // The first marks appear before any rusher has risen.
  await expect
    .poll(async () => (await debugState(player)).telegraphs, { timeout: 15_000 })
    .toBeGreaterThan(0);
  // Then rushers, drawn as rushers (wave 1 is all rushers).
  await expect
    .poll(async () => (await debugState(player)).enemyKinds.rusher ?? 0, { timeout: 15_000 })
    .toBeGreaterThan(0);
  const s = await debugState(player);
  expect(s.enemyKinds.brute ?? 0).toBe(0);
  expect(s.boss).toBeNull();
  expect(s.result).toBe('');
  await expect(player.locator('#boss-bar')).toBeHidden();
  expect(errors).toEqual([]);

  await host.close();
  await player.close();
});
