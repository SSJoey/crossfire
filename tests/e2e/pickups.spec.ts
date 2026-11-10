import { expect, test, type Browser, type Page } from '@playwright/test';

/**
 * Power-ups and passive picks in the browser (stage 1d.2). Uses the debug keys (?debug=1 on
 * the page; Playwright's server runs with CROSSFIRE_DEBUG=1): 5–8 drop a crate at my feet,
 * 9 starts an intermission (NOTES.md 2026-11-10, 1d.2 answer 1).
 */
interface CrossfireDebug {
  phase: string;
  me: {
    x: number;
    z: number;
    status: string;
    hero: string;
    crate: string;
    armed: string;
    ammo: number;
    flakT: number;
    passives: number;
  } | null;
  crates: number;
  shells: number;
  shellsLanded: number;
  gunBolts: number;
  intermission: { seconds: number; cards: number; picked: boolean } | null;
  holdScreen: { x: number; y: number };
}

async function debugState(page: Page): Promise<CrossfireDebug> {
  return page.evaluate(() => (globalThis as unknown as { __crossfire: CrossfireDebug }).__crossfire);
}

const opened: Page[] = [];
test.afterEach(async () => {
  await Promise.all(opened.splice(0).map((p) => p.close()));
});

/** One Bastion (melee, so the gun visibly replaces the attack) in debug mode; the host starts. */
async function start(browser: Browser): Promise<{ host: Page; player: Page }> {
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
  // Aim at the hold point, a few metres from the hero.
  const box = (await player.locator('#game-canvas').boundingBox())!;
  const h = (await debugState(player)).holdScreen;
  await player.mouse.move(box.x + h.x, box.y + h.y);
  await player.locator('#game-canvas').focus();
  return { host, player };
}

const slot = (p: Page) => p.locator('#hud-slot-crate');

test('a gun crate: picked up, shown in the Crate slot, R arms it and clicks spend the shots', async ({
  browser,
}) => {
  const { player } = await start(browser);
  await expect(slot(player)).toContainText('None');
  await player.keyboard.press('Digit5');
  await expect.poll(async () => (await debugState(player)).me?.crate, { timeout: 4000 }).toBe('gun');
  await expect(slot(player)).toContainText('Gun');
  await expect(player.locator('#hud-banner')).toContainText('Press R');
  await player.keyboard.press('KeyR');
  await expect.poll(async () => (await debugState(player)).me?.armed, { timeout: 3000 }).toBe('gun');
  await expect(slot(player)).toHaveClass(/\barmed\b/);
  await expect(slot(player)).toContainText('Gun, 30 left');
  await expect(player.locator('#hud-slot-basic')).toContainText('Gun');
  // Hold the click: the shots go out as gun bolts and the count drops.
  await player.mouse.down();
  await expect.poll(async () => (await debugState(player)).me?.ammo, { timeout: 4000 }).toBeLessThan(25);
  await player.mouse.up();
  expect((await debugState(player)).gunBolts).toBeGreaterThan(0);
  await expect(slot(player)).toContainText(/Gun, \d+ left/);
});

test('a mortar crate: R arms it, a click marks the ground, three shells land', async ({ browser }) => {
  const { player } = await start(browser);
  await player.keyboard.press('Digit6');
  await expect.poll(async () => (await debugState(player)).me?.crate, { timeout: 4000 }).toBe('mortar');
  await player.keyboard.press('KeyR');
  await expect.poll(async () => (await debugState(player)).me?.armed, { timeout: 3000 }).toBe('mortar');
  await expect(slot(player)).toContainText('Mortar: click');
  await expect(player.locator('#hud-slot-basic')).toContainText('Mark target');
  await player.mouse.down();
  await player.waitForTimeout(150);
  await player.mouse.up();
  await expect.poll(async () => (await debugState(player)).shells, { timeout: 3000 }).toBe(3);
  await expect(slot(player)).toContainText('None');
  await expect.poll(async () => (await debugState(player)).shellsLanded, { timeout: 5000 }).toBe(3);
  expect((await debugState(player)).shells).toBe(0);
});

test('flak vest: R starts the timer under the HP line and frees the slot', async ({ browser }) => {
  const { player } = await start(browser);
  await player.keyboard.press('Digit8');
  await expect.poll(async () => (await debugState(player)).me?.crate, { timeout: 4000 }).toBe('flak');
  await player.keyboard.press('KeyR');
  await expect(player.locator('#hud-flak')).toHaveText(/^Flak vest [5-8] s$/, { timeout: 3000 });
  await expect(slot(player)).toContainText('None');
});

test('intermission: three cards and a countdown; key 2 picks; the next wave closes them', async ({
  browser,
}) => {
  const { host, player } = await start(browser);
  await player.keyboard.press('Digit9');
  const overlay = player.locator('#hud-inter');
  await expect(overlay).toBeVisible({ timeout: 4000 });
  await expect(overlay.locator('.pcard')).toHaveCount(3);
  await expect(player.locator('#inter-time')).toHaveText(/^1[0-5]$/);
  await expect(host.locator('#host-phase')).toContainText('Intermission: 0 / 1 picked');
  const name = (await overlay.locator('.pcard').nth(1).locator('.nm').textContent())!;
  await player.keyboard.press('Digit2');
  // One player: everyone has picked, so the next wave starts at once and the overlay closes.
  await expect(overlay).toBeHidden({ timeout: 4000 });
  await expect.poll(async () => (await debugState(player)).me?.passives).toBe(1);
  await expect(player.locator('#hud-passives')).toContainText(name);
});

test('intermission: with no pick, a random passive is given when the time runs out', async ({ browser }) => {
  const { player } = await start(browser);
  await player.keyboard.press('Digit9');
  const overlay = player.locator('#hud-inter');
  await expect(overlay).toBeVisible({ timeout: 4000 });
  await expect(overlay.locator('.pcard')).toHaveCount(3);
  await expect(overlay).toBeHidden({ timeout: 20_000 });
  await expect.poll(async () => (await debugState(player)).me?.passives).toBe(1);
  await expect(player.locator('#hud-passives')).not.toHaveText('');
});
