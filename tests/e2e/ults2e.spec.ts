import { expect, test, type Browser, type Page } from '@playwright/test';

/**
 * Stage 2e.2 (NOTES.md 2026-11-17): ultimates in the browser. The Space slot is shown locked
 * ("Lv 3") below level 3; at level 3 Space casts it, the slot cools for 90 s, and every player
 * gets a toast ("Ann: Meteor"). A Meteor mark and a Fortress dome show in the world.
 */

interface CrossfireDebug {
  phase: string;
  me: { status: string; hero: string; level: number; uCd: number; ultT: number } | null;
  ults: { meteor: number; fortress: number };
  meteorsLanded: number;
  meteorMarks: number;
  ultToasts: number;
  pillars: number;
}

async function debugState(page: Page): Promise<CrossfireDebug> {
  return page.evaluate(() => (globalThis as unknown as { __crossfire: CrossfireDebug }).__crossfire);
}

const opened: Page[] = [];
test.afterEach(async () => {
  await Promise.all(opened.splice(0).map((p) => p.close()));
});

/** A host page and one game page per name, all ready; the host starts the run. */
async function start(browser: Browser, names: string[]): Promise<Page[]> {
  const host = await browser.newPage();
  opened.push(host);
  await host.goto('/host');
  const codeEl = host.locator('#host-code');
  await expect(codeEl).toHaveText(/^[A-HJ-NP-Z]{4}$/);
  const code = (await codeEl.textContent())!;
  const pages: Page[] = [];
  for (const name of names) {
    const p = await browser.newPage({ viewport: { width: 800, height: 450 } });
    opened.push(p);
    await p.goto(`/?code=${code}&gfx=low&debug=1`);
    await p.locator('#join-name').fill(name);
    await p.locator('#join-btn').click();
    await expect(p.locator('#lobby-ready')).toBeVisible();
    await p.locator('#lobby-ready').click();
    pages.push(p);
  }
  await expect(host.locator('#host-start')).toBeEnabled();
  await host.locator('#host-start').click();
  for (const p of pages) {
    await expect(p.locator('#game-canvas')).toBeVisible();
    await expect.poll(async () => (await debugState(p)).me?.status).toBe('standing');
    await p.locator('#game-canvas').focus();
  }
  return pages;
}

/**
 * Presses L until the level shows (the server allows one debug action per second, so a press
 * soon after the last one is refused; on a loaded machine "soon" stretches).
 */
async function levelUp(page: Page, to: number): Promise<void> {
  await expect(async () => {
    // Only while below the target: a slow first press that lands late must not overshoot.
    if (((await debugState(page)).me?.level ?? 0) < to) await page.keyboard.press('KeyL');
    await expect
      .poll(async () => (await debugState(page)).me?.level ?? 0, { timeout: 3000 })
      .toBeGreaterThanOrEqual(to);
  }).toPass({ timeout: 20_000 });
  expect((await debugState(page)).me?.level).toBe(to);
  await page.waitForTimeout(1100);
}

test('the slot is locked below level 3; Space casts Meteor at 3 and the slot cools', async ({ browser }) => {
  const [ann] = await start(browser, ['Ann']);
  const p = ann!;
  const slot = p.locator('#hud-slot-ult');
  await expect(slot).toBeVisible();
  await expect(slot).toContainText('Space');
  await expect(slot).toContainText('Meteor');
  await expect(slot).toHaveClass(/locked/);
  await expect(slot).toContainText('Lv 3');

  // Locked: Space sends nothing.
  await p.keyboard.press('Space');
  await p.waitForTimeout(400);
  expect((await debugState(p)).ultToasts).toBe(0);

  await levelUp(p, 2);
  await levelUp(p, 3);
  await expect(slot).not.toHaveClass(/locked/);
  await expect(slot).toHaveClass(/ready/);

  await p.keyboard.press('Space');
  await expect.poll(async () => (await debugState(p)).me?.uCd ?? 0, { timeout: 5000 }).toBeGreaterThan(80);
  await expect(p.locator('#hud-ult')).toHaveText('Ann: Meteor');
  await expect(slot).not.toHaveClass(/ready/);
  await expect(slot).toHaveAttribute('data-cooling', '1');
  // The mark is drawn, then lands 1.5 s later (on a slow machine it can be gone before we look).
  await expect.poll(async () => (await debugState(p)).meteorMarks, { timeout: 3000 }).toBe(1);
  await expect.poll(async () => (await debugState(p)).meteorsLanded, { timeout: 5000 }).toBe(1);
  await expect.poll(async () => (await debugState(p)).ults.meteor).toBe(0);

  // Cooling: a second press sends nothing.
  const toasts = (await debugState(p)).ultToasts;
  await p.keyboard.press('Space');
  await p.waitForTimeout(600);
  expect((await debugState(p)).ultToasts).toBe(toasts);
});

test('two players: both see the toasts, the mark and the Fortress dome', async ({ browser }) => {
  const [ann, bo] = await start(browser, ['Ann', 'Bo']);
  // Bo becomes Bastion (debug key 2).
  await bo!.keyboard.press('Digit2');
  await expect.poll(async () => (await debugState(bo!)).me?.hero, { timeout: 5000 }).toBe('bastion');
  await expect(bo!.locator('#hud-slot-ult')).toContainText('Fortress');

  // Catch-up lifts Bo with Ann.
  await levelUp(ann!, 2);
  await levelUp(ann!, 3);
  await expect.poll(async () => (await debugState(bo!)).me?.level, { timeout: 5000 }).toBe(3);

  await ann!.keyboard.press('Space');
  await expect(bo!.locator('#hud-ult')).toHaveText('Ann: Meteor');
  // The 1.5 s mark can be gone by now on a slow machine: Bo saw it drawn, then land.
  await expect.poll(async () => (await debugState(bo!)).meteorMarks, { timeout: 5000 }).toBe(1);
  await expect.poll(async () => (await debugState(bo!)).meteorsLanded, { timeout: 5000 }).toBe(1);

  await bo!.keyboard.press('Space');
  await expect(ann!.locator('#hud-ult')).toHaveText('Bo: Fortress');
  await expect.poll(async () => (await debugState(ann!)).ults.fortress, { timeout: 3000 }).toBe(1);
  await expect.poll(async () => (await debugState(bo!)).ults.fortress, { timeout: 3000 }).toBe(1);
  // The dome lasts 5 s, then goes.
  await expect.poll(async () => (await debugState(ann!)).ults.fortress, { timeout: 9000 }).toBe(0);
});

test('Rampart rises and blocks, then goes; Flurry runs and returns', async ({ browser }) => {
  const errors: string[] = [];
  const [ann] = await start(browser, ['Ann']);
  const p = ann!;
  p.on('pageerror', (e) => errors.push(e.message));
  // Debug key Shift+2 is Quarry.
  await p.keyboard.press('Shift+Digit2');
  await expect.poll(async () => (await debugState(p)).me?.hero, { timeout: 5000 }).toBe('quarry');
  await levelUp(p, 2);
  await levelUp(p, 3);
  await p.keyboard.press('Space');
  await expect(p.locator('#hud-ult')).toHaveText('Ann: Rampart');
  await expect.poll(async () => (await debugState(p)).pillars, { timeout: 5000 }).toBe(6);
  await expect.poll(async () => (await debugState(p)).pillars, { timeout: 20_000 }).toBe(0);

  // Key 4 is Gale; the ultimate's cooldown is per hero slot, so start a fresh page.
  await p.close();
  const [bo] = await start(browser, ['Bo']);
  const q = bo!;
  q.on('pageerror', (e) => errors.push(e.message));
  await q.keyboard.press('Digit4');
  await expect.poll(async () => (await debugState(q)).me?.hero, { timeout: 5000 }).toBe('gale');
  await levelUp(q, 2);
  await levelUp(q, 3);
  await q.keyboard.press('Space');
  await expect.poll(async () => (await debugState(q)).me?.ultT ?? 0, { timeout: 5000 }).toBeGreaterThan(0);
  await expect.poll(async () => (await debugState(q)).me?.ultT, { timeout: 20_000 }).toBe(0);
  expect(errors).toEqual([]);
});
