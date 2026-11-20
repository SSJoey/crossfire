import { expect, test, type Browser, type Page } from '@playwright/test';

/**
 * Stage 2d.2 (NOTES.md 2026-11-16 and 2026-11-17): hero levels in the browser. With ?debug=1,
 * L raises your hero one level (to 3 at most). Name tags and team rows show gold pips, the HUD
 * kit has a thin XP bar, and every player gets a toast ("Ann reached level 2"). With two
 * players, catch-up lifts the other to the same level.
 */

interface CrossfireDebug {
  phase: string;
  me: { status: string; level: number; xp: number } | null;
}

async function debugState(page: Page): Promise<CrossfireDebug> {
  return page.evaluate(() => (globalThis as unknown as { __crossfire: CrossfireDebug }).__crossfire);
}

const opened: Page[] = [];
test.afterEach(async () => {
  await Promise.all(opened.splice(0).map((p) => p.close()));
});

/** A host page and one game page per name, all ready; the host starts the run. */
async function start(browser: Browser, names: string[]): Promise<{ host: Page; pages: Page[] }> {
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
  return { host, pages };
}

/** Presses L and waits for the level (the server allows one debug action per second). */
async function levelUp(page: Page, to: number): Promise<void> {
  // Press again if refused: the server allows one debug action per second (NOTES.md 2026-11-20).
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

test('L levels up: pips, XP bar, toast; stops at 3', async ({ browser }) => {
  const {
    pages: [ann],
  } = await start(browser, ['Ann']);
  const p = ann!;
  expect((await debugState(p)).me?.level).toBe(1);
  await expect(p.locator('#hud-xp')).toBeAttached();
  await expect(p.locator('#team-panel li:not([hidden]) .lv')).toHaveText('●○○');

  await levelUp(p, 2);
  await expect(p.locator('#hud-level')).toHaveText('Ann reached level 2');
  await expect(p.locator('#team-panel li:not([hidden]) .lv')).toHaveText('●●○');
  await expect(p.locator('.name-tag:not([hidden]) .pips').first()).toHaveText('●●○');

  await levelUp(p, 3);
  await expect(p.locator('#hud-level')).toHaveText('Ann reached level 3');
  await expect(p.locator('#hud-xp')).toHaveClass(/max/);

  // A third press is refused at level 3.
  await p.keyboard.press('KeyL');
  await p.waitForTimeout(800);
  expect((await debugState(p)).me?.level).toBe(3);
});

test('with two players, catch-up lifts the other and both see it', async ({ browser }) => {
  const {
    pages: [ann, bo],
  } = await start(browser, ['Ann', 'Bo']);
  await levelUp(ann!, 2);
  await expect.poll(async () => (await debugState(bo!)).me?.level, { timeout: 5000 }).toBe(2);
  await expect(bo!.locator('#hud-level')).toHaveText(/reached level 2/);
  await expect(bo!.locator('#team-panel li:not([hidden]) .lv')).toHaveText(['●●○', '●●○']);
});
