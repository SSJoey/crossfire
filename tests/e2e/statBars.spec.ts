import { expect, test, type Page } from '@playwright/test';

/**
 * Hero stat bars (JCCJ, NOTES.md 2026-11-19): five bars (Health, Damage, Range, Area, Speed) in
 * the pick screen's detail panel, at level 1, with the value beside each. They follow the hero
 * shown. The numbers and the scaling are unit-tested (tests/unit/client/statBars.test.ts).
 */

const opened: Page[] = [];
test.afterEach(async () => {
  await Promise.all(opened.splice(0).map((p) => p.close()));
});

async function lobby(page: Page, host: Page): Promise<void> {
  await host.goto('/host');
  const code = host.locator('#host-code');
  await expect(code).toHaveText(/^[A-HJ-NP-Z]{4}$/);
  await page.goto(`/?code=${(await code.textContent())!}&gfx=low`);
  await page.locator('#join-name').fill('Cora');
  await page.locator('#join-btn').click();
  await expect(page.locator('#lobby-ready')).toBeVisible();
}

/** A bar's width as a share of its track, once the slide has settled (same reading twice). */
async function width(page: Page, key: string): Promise<number> {
  const row = page.locator(`#hero-stats .stat[data-stat="${key}"]`);
  const read = async () => {
    const fill = (await row.locator('.fill').boundingBox())!;
    const bar = (await row.locator('.track').boundingBox())!;
    return fill.width / bar.width;
  };
  let last = -1;
  for (let i = 0; i < 40; i++) {
    const w = await read();
    if (Math.abs(w - last) < 1e-3) return w;
    last = w;
    await page.waitForTimeout(150);
  }
  return last;
}

test('five stat bars follow the hero shown', async ({ browser }) => {
  const host = await browser.newPage();
  const p = await browser.newPage({ viewport: { width: 1366, height: 820 } });
  opened.push(host, p);
  await lobby(p, host);

  const rows = p.locator('#hero-stats .stat');
  await expect(rows).toHaveCount(5);
  await expect(rows.locator('.sl')).toHaveText(['Health', 'Damage', 'Range', 'Area', 'Speed']);
  // Ember is shown on join.
  await expect(rows.locator('.sv')).toHaveText(['400', '36.4/s', '12 m', '58.8 per zone', '5.4 m/s']);
  await expect(rows.first()).toHaveAttribute('aria-label', 'Health 400');

  // Gale is the fastest of the 8: a full Speed bar.
  await p.locator('#pick-gale').click();
  await expect(p.locator('#hero-stats .stat[data-stat="speed"] .sv')).toHaveText('6.8 m/s');
  expect(await width(p, 'speed')).toBeGreaterThan(0.97);
  const galeHealth = await width(p, 'health');

  // Bastion has the most health and the shortest reach.
  await p.locator('#pick-bastion').click();
  await expect(p.locator('#hero-stats .stat[data-stat="health"] .sv')).toHaveText('480');
  const bastionHealth = await width(p, 'health');
  expect(bastionHealth).toBeGreaterThan(0.97);
  expect(bastionHealth).toBeGreaterThan(galeHealth);
  expect(await width(p, 'speed')).toBeLessThan(0.5);

  await p.screenshot({
    path: '/tmp/claude-1000/-home-joey-Documents-Projects-crossfire/9c888135-901f-4147-b195-19bebb84da35/scratchpad/statbars-1366.png',
  });
  await p.setViewportSize({ width: 390, height: 844 });
  await p.locator('#hero-stats').scrollIntoViewIfNeeded();
  await p.screenshot({
    path: '/tmp/claude-1000/-home-joey-Documents-Projects-crossfire/9c888135-901f-4147-b195-19bebb84da35/scratchpad/statbars-390.png',
  });
});
