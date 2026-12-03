import { expect, test, type Browser, type Page } from '@playwright/test';

/**
 * Stage H3v (NOTES.md 2026-12-04): each of the eight Qs draws its own look in the browser, with no
 * page errors. The pictures themselves are judged by hand.
 */
interface Looks {
  me: { x: number; z: number; status: string } | null;
  looks: { parts: string[]; starsSeen: number; chevrons: number; waves: number };
}

const debugState = (page: Page): Promise<Looks> =>
  page.evaluate(() => (globalThis as unknown as { __crossfire: Looks }).__crossfire);

const opened: Page[] = [];
test.afterEach(async () => {
  await Promise.all(opened.splice(0).map((p) => p.close()));
});

async function startAs(browser: Browser, hero: string, gfx: string): Promise<[Page, string[]]> {
  const hostPage = await browser.newPage();
  const player = await browser.newPage();
  opened.push(hostPage, player);
  const errors: string[] = [];
  player.on('pageerror', (e) => errors.push(e.message));
  player.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await hostPage.goto('/host');
  const code = hostPage.locator('#host-code');
  await expect(code).toHaveText(/^[A-HJ-NP-Z]{4}$/);
  await player.goto(`/?code=${(await code.textContent())!}&gfx=${gfx}`);
  await player.locator('#join-name').fill(`Q${hero}`);
  await player.locator('#join-btn').click();
  await expect(player.locator('#lobby-ready')).toBeVisible();
  const card = player.locator(`#pick-${hero}`);
  await card.click();
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  await player.locator('#lobby-ready').click();
  await expect(hostPage.locator('#host-start')).toBeEnabled();
  await hostPage.locator('#host-start').click();
  await expect(player.locator('#game-canvas')).toBeVisible();
  await expect.poll(async () => (await debugState(player)).me?.status).toBe('standing');
  return [player, errors];
}

async function castQ(page: Page, aim = 0.75): Promise<void> {
  const box = (await page.locator('#game-canvas').boundingBox())!;
  await page.mouse.move(box.x + box.width * aim, box.y + box.height * 0.5);
  await page.locator('#game-canvas').focus();
  await page.keyboard.down('KeyQ');
  await page.waitForTimeout(100);
  await page.keyboard.up('KeyQ');
}

const LOOKS = [
  { hero: 'ember', want: 'fire:scorch+heat+cracks' },
  { hero: 'brand', want: 'flashpoint:scorch+cracks' },
  { hero: 'bastion', want: 'earth:dust+cracks' },
  { hero: 'quarry', want: 'rockfall:rocks+shadows' },
  { hero: 'tide', want: 'water:ripple' },
  { hero: 'surge', want: 'rain:ripple+plus' },
  { hero: 'gale', want: 'air:spiral+funnel' },
  { hero: 'zephyr', want: 'storm:cloud' },
];

for (const k of LOOKS) {
  for (const gfx of k.hero === 'ember' || k.hero === 'tide' ? ['low', 'high'] : ['low']) {
    test(`${k.hero}'s Q draws its look (${gfx})`, async ({ browser }) => {
      const [player, errors] = await startAs(browser, k.hero, gfx);
      await castQ(player);
      await expect
        .poll(async () => (await debugState(player)).looks.parts, { timeout: 3000 })
        .toContain(k.want);
      if (k.hero === 'tide')
        await expect.poll(async () => (await debugState(player)).looks.waves).toBeGreaterThan(0);
      // The look goes with the zone.
      await expect.poll(async () => (await debugState(player)).looks.parts, { timeout: 8000 }).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
}

// The marks come from the server's status bits, so they need enemies inside the zone.
for (const k of [
  { hero: 'bastion', mark: 'starsSeen' },
  { hero: 'quarry', mark: 'chevrons' },
] as const) {
  test(`${k.hero}'s Q puts ${k.mark === 'starsSeen' ? 'stars' : k.mark} over the enemies it hits`, async ({
    browser,
  }) => {
    const [player] = await startAs(browser, k.hero, 'low');
    // The first skeletons reach the hero, who stands still (Bastion and Quarry outlast it).
    await player.waitForTimeout(10_000);
    await castQ(player, 0.53);
    await expect
      .poll(async () => (await debugState(player)).looks[k.mark], { timeout: 3000, intervals: [50] })
      .toBeGreaterThan(0);
  });
}
