import { expect, test, type Page } from '@playwright/test';

/**
 * Stage 2f.2 (NOTES.md 2026-11-18): the pick screen. 8 compact cards (name, element and style);
 * a click picks and the detail panel shows the hero: the animated preview, the name and a
 * Lv 1 / Lv 2 / Lv 3 table from the card data. The preview follows the tier and stops outside
 * the lobby.
 */

interface CrossfireDebug {
  phase: string;
  me: { status: string } | null;
  preview: { hero: string; frames: number; shadows: boolean; pixelRatio: number };
}

async function debugState(page: Page): Promise<CrossfireDebug> {
  return page.evaluate(() => (globalThis as unknown as { __crossfire: CrossfireDebug }).__crossfire);
}

const HEROES = [
  ['ember', 'Ember'],
  ['bastion', 'Bastion'],
  ['tide', 'Tide'],
  ['gale', 'Gale'],
  ['brand', 'Brand'],
  ['quarry', 'Quarry'],
  ['surge', 'Surge'],
  ['zephyr', 'Zephyr'],
] as const;

const opened: Page[] = [];
test.afterEach(async () => {
  await Promise.all(opened.splice(0).map((p) => p.close()));
});

async function lobby(page: Page, host: Page, name: string): Promise<void> {
  await host.goto('/host');
  const code = host.locator('#host-code');
  await expect(code).toHaveText(/^[A-HJ-NP-Z]{4}$/);
  await page.goto(`/?code=${(await code.textContent())!}&gfx=low`);
  await page.locator('#join-name').fill(name);
  await page.locator('#join-btn').click();
  await expect(page.locator('#lobby-ready')).toBeVisible();
}

async function frames(page: Page): Promise<number> {
  return (await debugState(page)).preview.frames;
}

test('compact cards, the detail panel and the preview for all eight', async ({ browser }) => {
  const host = await browser.newPage();
  const p = await browser.newPage();
  opened.push(host, p);
  await lobby(p, host, 'Cora');

  // Compact cards: the name and "Element, style" only.
  const cards = p.locator('#lobby-heroes .hero-card');
  await expect(cards).toHaveCount(8);
  for (const [id, name] of HEROES) {
    const card = p.locator(`#pick-${id}`);
    await expect(card.locator('span')).toHaveCount(2);
    await expect(card.locator('.hn')).toHaveText(name);
    await expect(card.locator('.hs')).toHaveText(/^[A-Z][a-z]+, [a-z]+$/);
    await expect(card).not.toContainText('Click:');
  }

  // Before any click: Ember (the default pick), dimmed, with the hint.
  const detail = p.locator('#hero-detail');
  await expect(detail).toBeVisible();
  await expect(detail).toHaveClass(/\bdim\b/);
  await expect(detail.locator('.dn')).toHaveText('Ember');
  await expect(detail.locator('.hint')).toBeVisible();
  await expect(detail.locator('.hint')).toHaveText('Click a hero to pick it');

  // The preview draws, on Low: no shadows, pixel ratio 1.
  await expect.poll(async () => (await debugState(p)).preview.hero).toBe('ember');
  await expect.poll(() => frames(p)).toBeGreaterThan(5);
  const pv = (await debugState(p)).preview;
  expect(pv.shadows).toBe(false);
  expect(pv.pixelRatio).toBe(1);

  for (const [id, name] of HEROES) {
    const card = p.locator(`#pick-${id}`);
    await card.click();
    await expect(card).toHaveAttribute('aria-pressed', 'true');
    await expect(detail).not.toHaveClass(/\bdim\b/);
    await expect(detail.locator('.hint')).toBeHidden();
    await expect(detail.locator('.dn')).toHaveText(name);
    await expect(detail.locator('thead th')).toHaveText(['', 'Lv 1', 'Lv 2', 'Lv 3']);
    await expect(detail.locator('tbody tr')).toHaveCount(7);
    const hp = detail.locator('tbody tr').first().locator('td.lv');
    await expect(hp).toHaveCount(3);
    for (let i = 0; i < 3; i++) await expect(hp.nth(i)).toHaveText(/^\d+ HP$/);
    // E and the ultimate don't scale: one cell across the three levels.
    await expect(detail.locator('tbody tr.span')).toHaveCount(2);
    await expect.poll(async () => (await debugState(p)).preview.hero).toBe(id);
    const f = await frames(p);
    await expect.poll(() => frames(p)).toBeGreaterThan(f);
  }
});

test('the preview loop stops once the run starts', async ({ browser }) => {
  const host = await browser.newPage();
  const p = await browser.newPage();
  opened.push(host, p);
  await lobby(p, host, 'Dax');
  await expect.poll(() => frames(p)).toBeGreaterThan(5);
  await p.locator('#lobby-ready').click();
  await expect(host.locator('#host-start')).toBeEnabled();
  await host.locator('#host-start').click();
  await expect(p.locator('#game-canvas')).toBeVisible();
  await expect.poll(async () => (await debugState(p)).me?.status).toBe('standing');
  await expect(p.locator('#hero-detail')).toBeHidden();
  const f = await frames(p);
  await p.waitForTimeout(800);
  expect(await frames(p)).toBe(f);
});
