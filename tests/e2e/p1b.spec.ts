import { expect, test, type Page } from '@playwright/test';
import { closeTracked, track } from './pages';

/**
 * Stage P1b (NOTES.md 2026-12-07, "Stage P1b planning"): the downed alerts (grey screen, team-list
 * row, heartbeat), the citadel bar's flash on a hit, and the crates on the minimap. The rules
 * (horn limits, heartbeat timing, crate icons) are unit-tested in tests/unit/client/p1b.test.ts.
 */

interface Alerts {
  barFlashes: number;
  horns: [number, number, number];
  greyed: boolean;
  markers: number;
  heartbeats: number;
  crateIcons: number;
  pings: number;
}
interface Dbg {
  phase: string;
  crates: number;
  me: { status: string } | null;
  alerts: Alerts;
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

test('a downed hero: grey screen, red-cross row, heartbeat; then dead and in colour', async ({ browser }) => {
  test.setTimeout(150_000);
  const { player } = await startRun(browser, false, true);
  expect((await dbg(player)).alerts.greyed).toBe(false);

  // Walk out of the ring: downed.
  await player.locator('#game-canvas').click({ position: { x: 20, y: 20 } });
  await player.keyboard.down('KeyD');
  await expect.poll(async () => (await dbg(player)).me!.status, { timeout: 45_000 }).toBe('downed');
  await player.keyboard.up('KeyD');
  await expect.poll(async () => (await dbg(player)).alerts.greyed).toBe(true);
  await expect(player.locator('#team-panel li.me.downed .st')).toContainText(/Downed \d+ s/);
  // The heartbeat starts in the last 5 s of the bleed-out.
  await expect
    .poll(async () => (await dbg(player)).alerts.heartbeats, { timeout: 45_000 })
    .toBeGreaterThan(0);

  // Bled out: dead, the screen back in colour.
  await expect.poll(async () => (await dbg(player)).me!.status, { timeout: 45_000 }).toBe('dead');
  await expect.poll(async () => (await dbg(player)).alerts.greyed).toBe(false);
});

test('the citadel bar flashes on a hit, and the crate icons match the crates', async ({ browser }) => {
  test.setTimeout(180_000);
  const { player } = await startRun(browser, true);
  await expect(player.locator('#citadel-bar')).toBeVisible();
  await expect
    .poll(async () => (await dbg(player)).alerts.barFlashes, { timeout: 120_000 })
    .toBeGreaterThan(0);
  await expect(player.locator('#citadel-bar')).toHaveClass(/\bhit\b/);
  const a = (await dbg(player)).alerts;
  expect(a.horns[0] + a.horns[1] + a.horns[2]).toBeGreaterThan(0);
  // Every synced crate has one icon on the minimap (within one update).
  await expect.poll(async () => (await dbg(player)).alerts.crateIcons).toBe((await dbg(player)).crates);
});
