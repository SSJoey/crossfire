import { expect, test, type Browser, type Page } from '@playwright/test';

/**
 * Stage 2c.3 (NOTES.md 2026-11-15): the four new heroes in the browser. Each can be picked, its
 * Q lays its own zone (by zone id) and its E shows: Charge moves, Spike line bursts, Tidal guard
 * shows a bubble, Wind wall stands. With ?debug=1, Shift+1–4 switch to them.
 */

interface CrossfireDebug {
  phase: string;
  me: { x: number; z: number; status: string; hero: string; eCd: number; shield: number } | null;
  zones: number;
  zoneIds: string[];
  walls: number;
  shieldBubble: boolean;
  spikeBursts: number;
}

async function debugState(page: Page): Promise<CrossfireDebug> {
  return page.evaluate(() => (globalThis as unknown as { __crossfire: CrossfireDebug }).__crossfire);
}

async function openHost(page: Page): Promise<string> {
  await page.goto('/host');
  const code = page.locator('#host-code');
  await expect(code).toHaveText(/^[A-HJ-NP-Z]{4}$/);
  return (await code.textContent())!;
}

const opened: Page[] = [];
test.afterEach(async () => {
  await Promise.all(opened.splice(0).map((p) => p.close()));
});

/** Joins, picks a hero (if given), gets ready and lets the host start the run. */
async function startAs(browser: Browser, name: string, hero: string | null, extra = ''): Promise<Page> {
  const hostPage = await browser.newPage();
  const player = await browser.newPage();
  opened.push(hostPage, player);
  const code = await openHost(hostPage);
  await player.goto(`/?code=${code}&gfx=low${extra}`);
  await player.locator('#join-name').fill(name);
  await player.locator('#join-btn').click();
  await expect(player.locator('#lobby-ready')).toBeVisible();
  if (hero) {
    const card = player.locator(`#pick-${hero}`);
    await card.click();
    await expect(card).toHaveAttribute('aria-pressed', 'true');
  }
  await player.locator('#lobby-ready').click();
  await expect(hostPage.locator('#host-start')).toBeEnabled();
  await hostPage.locator('#host-start').click();
  await expect(player.locator('#game-canvas')).toBeVisible();
  await expect.poll(async () => (await debugState(player)).me?.status).toBe('standing');
  return player;
}

/** Points the mouse away from the hold point, so a dash has open ground. */
async function aimOutward(page: Page, frac = 0.3): Promise<void> {
  const me = (await debugState(page)).me!;
  const len = Math.hypot(me.x, me.z) || 1;
  const box = (await page.locator('#game-canvas').boundingBox())!;
  const x = box.x + box.width / 2 + (me.x / len) * box.width * frac;
  const y = box.y + box.height / 2 + (me.z / len) * box.height * frac;
  await page.mouse.move(x, y);
  await page.locator('#game-canvas').focus();
}

async function castQ(page: Page): Promise<void> {
  await page.keyboard.down('KeyQ');
  await page.waitForTimeout(100);
  await page.keyboard.up('KeyQ');
}

test('the lobby shows all eight pick cards', async ({ browser }) => {
  const hostPage = await browser.newPage();
  const player = await browser.newPage();
  opened.push(hostPage, player);
  const code = await openHost(hostPage);
  await player.goto(`/?code=${code}&gfx=low`);
  await player.locator('#join-name').fill('Ivy');
  await player.locator('#join-btn').click();
  await expect(player.locator('#lobby-heroes .hero-card')).toHaveCount(8);
  for (const id of ['brand', 'quarry', 'surge', 'zephyr'])
    await expect(player.locator(`#pick-${id}`)).toBeVisible();
});

const KITS = [
  { id: 'brand', name: 'Brand', q: 'Flashpoint', e: 'Charge', zone: 'flashpoint' },
  { id: 'quarry', name: 'Quarry', q: 'Rockfall', e: 'Spike line', zone: 'rockfall' },
  { id: 'surge', name: 'Surge', q: 'Healing rain', e: 'Tidal guard', zone: 'rain' },
  { id: 'zephyr', name: 'Zephyr', q: 'Storm cell', e: 'Wind wall', zone: 'storm' },
] as const;

for (const k of KITS) {
  test(`${k.name}: the HUD shows the kit, Q lays a ${k.zone} zone and E works`, async ({ browser }) => {
    const player = await startAs(browser, `P${k.name}`, k.id);
    await expect(player.locator('#hud-hero-name')).toContainText(k.name);
    await expect(player.locator('#hud-slot-q')).toContainText(k.q);
    await expect(player.locator('#hud-slot-e')).toContainText(k.e);

    await aimOutward(player);
    await castQ(player);
    await expect.poll(async () => (await debugState(player)).zoneIds, { timeout: 2000 }).toContain(k.zone);

    const start = (await debugState(player)).me!;
    await player.keyboard.press('KeyE');
    await expect(player.locator('#hud-slot-e')).toHaveAttribute('data-cooling', '1');
    if (k.id === 'brand') {
      await expect
        .poll(
          async () => {
            const me = (await debugState(player)).me!;
            return Math.hypot(me.x - start.x, me.z - start.z);
          },
          { timeout: 1000 },
        )
        .toBeGreaterThan(4);
    } else if (k.id === 'quarry') {
      await expect
        .poll(async () => (await debugState(player)).spikeBursts, { timeout: 2000 })
        .toBeGreaterThan(0);
    } else if (k.id === 'surge') {
      await expect
        .poll(async () => (await debugState(player)).me?.shield ?? 0, { timeout: 2000 })
        .toBeGreaterThan(0);
      await expect.poll(async () => (await debugState(player)).shieldBubble).toBe(true);
    } else {
      await expect.poll(async () => (await debugState(player)).walls, { timeout: 2000 }).toBe(1);
    }
  });
}

test('with ?debug=1, Shift+1 to 4 switch to Brand, Quarry, Surge and Zephyr', async ({ browser }) => {
  const player = await startAs(browser, 'Dev', null, '&debug=1');
  await player.locator('#game-canvas').focus();
  const keys = [
    ['Shift+Digit1', 'brand', 'Brand'],
    ['Shift+Digit2', 'quarry', 'Quarry'],
    ['Shift+Digit3', 'surge', 'Surge'],
    ['Shift+Digit4', 'zephyr', 'Zephyr'],
  ] as const;
  for (const [key, id, name] of keys) {
    // The server allows one hero switch per second (TUNING.heroSwitchSec).
    await player.waitForTimeout(1100);
    await player.keyboard.press(key);
    await expect.poll(async () => (await debugState(player)).me?.hero, { timeout: 3000 }).toBe(id);
    await expect(player.locator('#hud-hero-name')).toContainText(name);
  }
  // Plain 1 still goes back to Ember.
  await player.waitForTimeout(1100);
  await player.keyboard.press('Digit1');
  await expect.poll(async () => (await debugState(player)).me?.hero, { timeout: 3000 }).toBe('ember');
});

test('the host page offers all eight heroes for bots and adds a Zephyr bot', async ({ page }) => {
  await page.goto('/host');
  await expect(page.locator('#host-code')).toHaveText(/^[A-HJ-NP-Z]{4}$/);
  const choice = page.locator('#host-bot-hero');
  // 'random' plus the eight heroes.
  await expect(choice.locator('option')).toHaveCount(9);
  await choice.selectOption('zephyr');
  await page.locator('#host-add-bot').click();
  const row = page.locator('#host-players li', { hasText: 'Bot 1' });
  await expect(row).toBeVisible({ timeout: 15_000 });
  await expect(row.locator('select.bot-hero')).toHaveValue('zephyr');
});
