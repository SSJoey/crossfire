import { expect, test, type Page } from '@playwright/test';
import { closeTracked, track } from './pages';

/**
 * Stage V1b (NOTES.md 2026-12-08): the indicator and pillar over a downed hero, kept after death,
 * and the citadel's red pulse on a hit. The looks' rules are unit-tested in
 * tests/unit/client/v1b.test.ts.
 */

interface Dbg {
  phase: string;
  me: { status: string } | null;
  downed: { shown: number; pillars: number; redraws: number };
  citadel: { pulses: number };
}

async function dbg(page: Page): Promise<Dbg> {
  return page.evaluate(() => (globalThis as unknown as { __crossfire: Dbg }).__crossfire);
}

test.afterEach(closeTracked);

async function startRun(
  browser: import('@playwright/test').Browser,
  citadel: boolean,
  bot = false,
): Promise<{ host: Page; player: Page }> {
  const host = track(await browser.newPage());
  const player = track(await browser.newPage({ viewport: { width: 1366, height: 768 } }));
  await host.goto('/host');
  const codeEl = host.locator('#host-code');
  await expect(codeEl).toHaveText(/^[A-HJ-NP-Z]{4}$/);
  await player.goto(`/?code=${(await codeEl.textContent())!}&gfx=low`);
  await player.locator('#join-name').fill('Pb');
  await player.locator('#join-btn').click();
  if (citadel) await host.locator('#host-citadel-on').click();
  // A bot stays standing, so the run goes on while I am downed.
  if (bot) {
    await host.locator('#host-bot-hero').selectOption('bastion');
    await host.locator('#host-add-bot').click();
  }
  await player.locator('#pick-bastion').click();
  await player.locator('#lobby-ready').click();
  await expect(host.locator('#host-start')).toBeEnabled();
  await host.locator('#host-start').click();
  await expect.poll(async () => (await dbg(player)).phase).toBe('running');
  return { host, player };
}

test('a downed hero gets the indicator and the pillar, and keeps both when dead', async ({ browser }) => {
  test.setTimeout(150_000);
  const { player } = await startRun(browser, false, true);
  expect((await dbg(player)).downed.shown).toBe(0);

  // Walk out of the ring: downed.
  await player.locator('#game-canvas').click({ position: { x: 20, y: 20 } });
  await player.keyboard.down('KeyD');
  await expect.poll(async () => (await dbg(player)).me!.status, { timeout: 45_000 }).toBe('downed');
  await player.keyboard.up('KeyD');
  await expect.poll(async () => (await dbg(player)).downed.shown).toBe(1);
  expect((await dbg(player)).downed.pillars).toBe(1);
  // The arc drains, so the canvas is redrawn.
  const first = (await dbg(player)).downed.redraws;
  await expect.poll(async () => (await dbg(player)).downed.redraws).toBeGreaterThan(first);

  await expect.poll(async () => (await dbg(player)).me!.status, { timeout: 45_000 }).toBe('dead');
  expect((await dbg(player)).downed).toMatchObject({ shown: 1, pillars: 1 });
});

test('a hit on the citadel raises a red pulse', async ({ browser }) => {
  test.setTimeout(180_000);
  const { player } = await startRun(browser, true);
  await expect.poll(async () => (await dbg(player)).citadel.pulses, { timeout: 120_000 }).toBeGreaterThan(0);
});
