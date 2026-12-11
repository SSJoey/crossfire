import { expect, test, type Browser, type Page } from '@playwright/test';

/**
 * Stage H4v (NOTES.md 2026-12-04): each of the eight ultimates draws its own look in the browser,
 * with no page errors. The pictures themselves are judged by hand.
 */
interface View {
  me: { status: string; level: number } | null;
  ultSeen: Record<string, number>;
  ultParts: string[];
}

const view = (page: Page): Promise<View> =>
  page.evaluate(() => (globalThis as unknown as { __crossfire: View }).__crossfire);

const opened: Page[] = [];
test.afterEach(async () => {
  await Promise.all(opened.splice(0).map((p) => p.close()));
});

/** A run as `hero` at level 3. */
async function startAs(browser: Browser, hero: string, gfx: string): Promise<[Page, string[]]> {
  const hostPage = await browser.newPage();
  // High (bloom, shadows) in a 1280 x 720 headless page drew a frame every few seconds on a busy
  // machine: Space reached the server after the first skeletons had downed the hero, and Meteor
  // and Freeze (High) failed (2026-12-09). The counters need no pixels, so High gets a small page.
  const player = await browser.newPage(gfx === 'high' ? { viewport: { width: 640, height: 360 } } : {});
  opened.push(hostPage, player);
  const errors: string[] = [];
  player.on('pageerror', (e) => errors.push(e.message));
  player.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await hostPage.goto('/host');
  const code = hostPage.locator('#host-code');
  await expect(code).toHaveText(/^[A-HJ-NP-Z]{4}$/);
  await player.goto(`/?code=${(await code.textContent())!}&gfx=${gfx}&debug=1`);
  await player.locator('#join-name').fill(`U${hero}`);
  await player.locator('#join-btn').click();
  await expect(player.locator('#lobby-ready')).toBeVisible();
  const card = player.locator(`#pick-${hero}`);
  await card.click();
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  await player.locator('#lobby-ready').click();
  await expect(hostPage.locator('#host-start')).toBeEnabled();
  await hostPage.locator('#host-start').click();
  await expect(player.locator('#game-canvas')).toBeVisible();
  await expect.poll(async () => (await view(player)).me?.status).toBe('standing');
  await player.locator('#game-canvas').focus();
  // The server allows one debug action a second.
  for (const to of [2, 3]) {
    await expect(async () => {
      if (((await view(player)).me?.level ?? 0) < to) await player.keyboard.press('KeyL');
      await expect
        .poll(async () => (await view(player)).me?.level ?? 0, { timeout: 3000 })
        .toBeGreaterThanOrEqual(to);
    }).toPass({ timeout: 20_000 });
    await player.waitForTimeout(1100);
  }
  return [player, errors];
}

async function cast(page: Page): Promise<void> {
  const box = (await page.locator('#game-canvas').boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.5);
  await page.locator('#game-canvas').focus();
  await page.keyboard.press('Space');
}

const seen = (page: Page, key: string, atLeast = 1, timeout = 8000) =>
  expect
    .poll(async () => (await view(page)).ultSeen[key] ?? 0, { timeout, intervals: [50] })
    .toBeGreaterThanOrEqual(atLeast);

const part = (page: Page, want: string) =>
  expect.poll(async () => (await view(page)).ultParts, { timeout: 8000, intervals: [50] }).toContain(want);

interface Case {
  hero: string;
  name: string;
  /** Wait for the first skeletons before the cast (ms). */
  wait?: number;
  check: (page: Page) => Promise<void>;
}

const CASES: Case[] = [
  {
    hero: 'ember',
    name: 'Meteor: the mark, then the impact, flash and crater',
    check: async (p) => {
      await part(p, 'meteor:ring+fill+ticks+tele+cross');
      await seen(p, 'craters');
      await seen(p, 'screen', 0.2);
    },
  },
  { hero: 'brand', name: 'Inferno: the ring of fire', check: (p) => seen(p, 'inferno') },
  {
    hero: 'bastion',
    name: 'Fortress: the dome, and sparks where it is hit',
    wait: 10_000,
    check: async (p) => {
      await part(p, 'fortress:ring+dome+shell');
      await seen(p, 'sparks');
    },
  },
  {
    hero: 'quarry',
    name: 'Rampart: pillars rise and then sink',
    check: async (p) => {
      await part(p, 'pillar:ring+pillar+rune');
      await seen(p, 'sinking', 1, 25_000);
    },
  },
  {
    hero: 'tide',
    name: 'High tide: plus signs on a hurt hero',
    wait: 11_000,
    check: (p) => seen(p, 'plus'),
  },
  {
    hero: 'surge',
    name: 'Freeze: frost and a flash',
    check: async (p) => {
      await seen(p, 'frost');
      await seen(p, 'screen', 0.2);
    },
  },
  {
    hero: 'gale',
    name: 'Flurry: the halo, the return ring and the slashes',
    wait: 10_000,
    check: async (p) => {
      await seen(p, 'flurry');
      await seen(p, 'slashes');
    },
  },
  {
    hero: 'zephyr',
    name: 'Jet stream: the beam, a swirl and a flash',
    check: async (p) => {
      await seen(p, 'columns');
      await seen(p, 'swirls');
      await seen(p, 'screen', 0.15);
    },
  },
];

for (const k of CASES) {
  for (const gfx of k.hero === 'ember' || k.hero === 'surge' ? ['low', 'high'] : ['low']) {
    test(`${k.name} (${gfx})`, async ({ browser }) => {
      const [player, errors] = await startAs(browser, k.hero, gfx);
      if (k.wait) await player.waitForTimeout(k.wait);
      await cast(player);
      await k.check(player);
      expect(errors).toEqual([]);
    });
  }
}
