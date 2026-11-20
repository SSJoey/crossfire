import { expect, test, type Page } from '@playwright/test';

/**
 * Stage 2a.2 in the browser (JCCJ, NOTES.md 2026-11-13): the team panel's health % and crate,
 * the controls toggle (remembered), a flare while standing, the Esc menu with "Leave game", and
 * the host page's hero column. Playwright's server runs with CROSSFIRE_DEBUG=1, so ?debug=1
 * makes key 5 drop a gun crate at my feet.
 */
interface CrossfireDebug {
  phase: string;
  me: { status: string; crate: string } | null;
  flares: number;
  team: number;
}

async function debugState(page: Page): Promise<CrossfireDebug> {
  return page.evaluate(() => (globalThis as unknown as { __crossfire: CrossfireDebug }).__crossfire);
}

const opened: Page[] = [];
test.afterEach(async () => {
  await Promise.all(opened.splice(0).map((p) => p.close()));
});

async function newPage(page: () => Promise<Page>): Promise<Page> {
  const p = await page();
  opened.push(p);
  return p;
}

async function openHost(host: Page): Promise<string> {
  await host.goto('/host');
  const code = host.locator('#host-code');
  await expect(code).toHaveText(/^[A-HJ-NP-Z]{4}$/);
  return (await code.textContent())!;
}

async function joinLobby(p: Page, code: string, name: string, hero = 'ember', extra = ''): Promise<void> {
  await p.goto(`/?code=${code}&gfx=low${extra}`);
  await p.locator('#join-name').fill(name);
  await p.locator('#join-btn').click();
  await expect(p.locator('#lobby-ready')).toBeVisible();
  await p.locator(`#pick-${hero}`).click();
  await p.locator('#lobby-ready').click();
}

async function start(host: Page, ...players: Page[]): Promise<void> {
  await expect(host.locator('#host-start')).toBeEnabled();
  await host.locator('#host-start').click();
  for (const p of players) await expect.poll(async () => (await debugState(p)).me?.status).toBe('standing');
}

test('team panel: health % and the crate held; the host page lists hero picks', async ({ browser }) => {
  const host = await newPage(() => browser.newPage());
  const p = await newPage(() => browser.newPage());
  const code = await openHost(host);
  await joinLobby(p, code, 'Ivy', 'tide', '&debug=1');
  // The host page shows a human's pick in the lobby…
  await expect(host.locator('#host-players li', { hasText: 'Ivy' }).locator('.hero')).toHaveText('Tide');
  await start(host, p);
  // …and during the run.
  await expect(host.locator('#host-players li', { hasText: 'Ivy' }).locator('.hero')).toHaveText('Tide');

  const me = p.locator('#team-panel li.me');
  await expect(me.locator('.pct')).toHaveText('100%');
  await expect(me.locator('.cr')).toHaveText('');
  await p.locator('#game-canvas').focus();
  await p.keyboard.press('Digit5');
  await expect.poll(async () => (await debugState(p)).me?.crate, { timeout: 4000 }).toBe('gun');
  await expect(me.locator('.cr')).toHaveText('Gun');
});

test('the controls list collapses, stays collapsed after a reload, and opens again', async ({ browser }) => {
  const host = await newPage(() => browser.newPage());
  const p = await newPage(() => browser.newPage());
  const code = await openHost(host);
  await joinLobby(p, code, 'Kai');
  await start(host, p);
  await expect(p.locator('#hud-help')).toBeVisible();
  await expect(p.locator('#hud-help-show')).toBeHidden();
  await p.locator('#hud-help-hide').click();
  await expect(p.locator('#hud-help')).toBeHidden();
  await expect(p.locator('#hud-help-show')).toBeVisible();

  await p.reload();
  await expect.poll(async () => (await debugState(p)).me?.status, { timeout: 20_000 }).toBe('standing');
  await expect(p.locator('#hud-help')).toBeHidden();
  await expect(p.locator('#hud-help-show')).toBeVisible();
  await p.locator('#hud-help-show').click();
  await expect(p.locator('#hud-help')).toBeVisible();
});

test('a standing player right-clicks a flare', async ({ browser }) => {
  const host = await newPage(() => browser.newPage());
  const p = await newPage(() => browser.newPage());
  const code = await openHost(host);
  await joinLobby(p, code, 'Lux');
  await start(host, p);
  await p.locator('#game-canvas').click({ button: 'right', position: { x: 400, y: 300 } });
  await expect.poll(async () => (await debugState(p)).flares).toBe(1);
  expect((await debugState(p)).me?.status).toBe('standing');
  // A second right-click inside the 10 s cooldown sends nothing and says when the next one is ready.
  await p.locator('#game-canvas').click({ button: 'right', position: { x: 420, y: 320 } });
  await expect(p.locator('#hud-pause-hint')).toContainText('Flare in');
  // Never a second flare. Not "still 1": on a slow page the first one's 6 s can run out by now.
  for (let i = 0; i < 3; i++) {
    expect((await debugState(p)).flares).toBeLessThanOrEqual(1);
    await p.waitForTimeout(100);
  }
});

test('Esc menu: Esc opens and closes it; Leave game asks first, then frees the seat', async ({ browser }) => {
  const host = await newPage(() => browser.newPage());
  const a = await newPage(() => browser.newPage());
  const b = await newPage(() => browser.newPage());
  const code = await openHost(host);
  await joinLobby(a, code, 'Ada');
  await joinLobby(b, code, 'Ben', 'bastion');
  await start(host, a, b);

  await a.locator('#game-canvas').focus();
  await a.keyboard.press('Escape');
  await expect(a.locator('#esc-menu')).toBeVisible();
  // Esc closes it again; the game was never paused.
  await a.keyboard.press('Escape');
  await expect(a.locator('#esc-menu')).toBeHidden();
  // Stage 2d retune: idle heroes no longer outlast wave 1 (both are down in about 35 s), so the
  // host pauses before the slow steps below; a wipe would end the run and close the menu.
  await host.locator('#host-pause').click();
  await expect(host.locator('#host-pause')).toHaveText('Resume');
  await a.locator('#game-canvas').focus();
  await a.keyboard.press('Escape');
  await a.locator('#menu-leave').click();
  await expect(a.locator('#menu-confirm-text')).toHaveText(
    'Leave this run? You can join again at the next run.',
  );
  // "Stay" goes back without leaving.
  await a.locator('#menu-stay').click();
  await expect(a.locator('#menu-leave')).toBeVisible();
  await a.locator('#menu-leave').click();
  await a.locator('#menu-leave-yes').click();

  await expect(a.locator('#join-btn')).toBeVisible();
  await expect(a.locator('#join-status')).toHaveText(
    'You left the run. Press Join to get in at the next run.',
  );
  await expect(host.locator('#host-players li')).toHaveCount(1);

  // Back to the lobby with Ben's menu open: Ben is still seated and the menu closes by itself.
  await b.locator('#game-canvas').focus();
  await b.keyboard.press('Escape');
  await expect(b.locator('#esc-menu')).toBeVisible();
  await host.locator('#host-restart').click();
  await expect.poll(async () => (await debugState(b)).phase).toBe('lobby');
  await expect(b.locator('#esc-menu')).toBeHidden();
});

test('the end screen greys out and marks a player who left', async ({ browser }) => {
  const host = await newPage(() => browser.newPage());
  const a = await newPage(() => browser.newPage());
  const b = await newPage(() => browser.newPage());
  const code = await openHost(host);
  await joinLobby(a, code, 'Ada');
  await joinLobby(b, code, 'Ben', 'bastion');
  await start(host, a, b);
  await a.locator('#game-canvas').focus();
  await a.keyboard.press('Escape');
  await a.locator('#menu-leave').click();
  await a.locator('#menu-leave-yes').click();
  await expect(host.locator('#host-players li')).toHaveCount(1);

  // Ben walks out of the ring and bleeds out: a wipe, with the end table. Since the 2d.1 retune
  // (enemy damage ×1.4) a lone idle hero may already be wiped, so the walk is skipped then.
  if ((await debugState(b)).phase !== 'ended') {
    await b
      .locator('#game-canvas')
      .click({ position: { x: 20, y: 20 }, timeout: 5000 })
      .catch(() => {});
    await b.keyboard.down('KeyD');
  }
  await expect.poll(async () => (await debugState(b)).phase, { timeout: 90_000 }).toBe('ended');
  await b.keyboard.up('KeyD');
  const row = b.locator('#end-table tbody tr', { hasText: 'Ada' });
  await expect(row).toHaveClass(/left/);
  await expect(row).toContainText('(left)');
});
