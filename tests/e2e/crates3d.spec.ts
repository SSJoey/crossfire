import { expect, test, type Browser, type Page } from '@playwright/test';

/**
 * Stage 3d: the four new crates in the browser, with the debug keys (?debug=1 on the page;
 * Playwright's server runs with CROSSFIRE_DEBUG=1): Shift+5–8 drop a magnet, a sentry turret, a
 * rocket launcher and amphetamines at my feet (NOTES.md 2026-11-21, "Stage 3d planning").
 */
interface CrossfireDebug {
  me: {
    x: number;
    z: number;
    status: string;
    crate: string;
    armed: string;
    ammo: number;
    ampT: number;
    pullKind: number;
  } | null;
  crates: number;
  turrets: number;
  rocketBursts: number;
  holdScreen: { x: number; y: number };
  meScreen: { x: number; y: number };
}

async function debugState(page: Page): Promise<CrossfireDebug> {
  return page.evaluate(() => (globalThis as unknown as { __crossfire: CrossfireDebug }).__crossfire);
}

const opened: Page[] = [];
test.afterEach(async () => {
  await Promise.all(opened.splice(0).map((p) => p.close()));
});

async function start(browser: Browser): Promise<{ player: Page }> {
  const host = await browser.newPage();
  opened.push(host);
  await host.goto('/host');
  const codeEl = host.locator('#host-code');
  await expect(codeEl).toHaveText(/^[A-HJ-NP-Z]{4}$/);
  const code = (await codeEl.textContent())!;
  const player = await browser.newPage({ viewport: { width: 960, height: 540 } });
  opened.push(player);
  await player.goto(`/?code=${code}&gfx=low&debug=1`);
  await player.locator('#join-name').fill('Ravi');
  await player.locator('#join-btn').click();
  await player.locator('#pick-bastion').click();
  await expect(player.locator('#pick-bastion')).toHaveAttribute('aria-pressed', 'true');
  await player.locator('#lobby-ready').click();
  await expect(host.locator('#host-start')).toBeEnabled();
  await host.locator('#host-start').click();
  await expect(player.locator('#game-canvas')).toBeVisible();
  await expect.poll(async () => (await debugState(player)).me?.status).toBe('standing');
  const box = (await player.locator('#game-canvas').boundingBox())!;
  const h = (await debugState(player)).holdScreen;
  await player.mouse.move(box.x + h.x, box.y + h.y);
  await player.locator('#game-canvas').focus();
  return { player };
}

/** Drops a crate with Shift+digit (the debug key) and waits until it is in my slot. */
async function take(player: Page, key: string, kind: string): Promise<void> {
  await player.keyboard.press(`Shift+${key}`);
  await expect.poll(async () => (await debugState(player)).me?.crate, { timeout: 4000 }).toBe(kind);
}

const slot = (p: Page) => p.locator('#hud-slot-crate');

test('a sentry turret: R places it and it is drawn', async ({ browser }) => {
  const { player } = await start(browser);
  await take(player, 'Digit6', 'turret');
  await expect(slot(player)).toContainText('Sentry turret');
  await player.keyboard.press('KeyR');
  await expect.poll(async () => (await debugState(player)).turrets, { timeout: 3000 }).toBe(1);
  await expect.poll(async () => (await debugState(player)).me?.crate).toBe('');
});

test('rockets: R arms them, a click fires one and it bursts', async ({ browser }) => {
  const { player } = await start(browser);
  await take(player, 'Digit7', 'rockets');
  await player.keyboard.press('KeyR');
  await expect.poll(async () => (await debugState(player)).me?.armed, { timeout: 3000 }).toBe('rockets');
  await expect(slot(player)).toContainText('Rockets, 3 left');
  await player.mouse.down();
  await player.mouse.up();
  await expect.poll(async () => (await debugState(player)).me?.ammo, { timeout: 3000 }).toBe(2);
  await expect
    .poll(async () => (await debugState(player)).rocketBursts, { timeout: 4000 })
    .toBeGreaterThan(0);
});

test('amphetamines: R starts the timer, shown on the HUD', async ({ browser }) => {
  const { player } = await start(browser);
  await take(player, 'Digit8', 'amphetamines');
  await player.keyboard.press('KeyR');
  await expect
    .poll(async () => (await debugState(player)).me?.ampT ?? 0, { timeout: 3000 })
    .toBeGreaterThan(6);
  await expect(player.locator('#hud-flak')).toContainText('Amphetamines');
});

test('a magnet: R arms it; a click on a crate pulls it into the slot', async ({ browser }) => {
  const { player } = await start(browser);
  await take(player, 'Digit5', 'magnet');
  await player.keyboard.press('KeyR');
  await expect.poll(async () => (await debugState(player)).me?.armed, { timeout: 3000 }).toBe('magnet');
  await expect(slot(player)).toContainText('Magnet: click a target');
  // A flak crate at my feet: the armed magnet keeps my slot, so only the magnet can take it.
  await player.waitForTimeout(1100); // the debug keys share a once-a-second limit
  await player.keyboard.press('Digit8');
  await expect.poll(async () => (await debugState(player)).crates, { timeout: 3000 }).toBeGreaterThan(0);
  await player.waitForTimeout(300);
  expect((await debugState(player)).me?.crate).toBe('');
  // Click on my own feet, where it lies.
  const m = (await debugState(player)).meScreen;
  const box = (await player.locator('#game-canvas').boundingBox())!;
  await player.mouse.move(box.x + m.x, box.y + m.y);
  await player.mouse.down();
  await player.mouse.up();
  await expect.poll(async () => (await debugState(player)).me?.crate, { timeout: 4000 }).toBe('flak');
});
