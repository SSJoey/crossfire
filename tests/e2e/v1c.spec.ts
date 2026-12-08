import { expect, test, type Browser, type Page } from '@playwright/test';

/**
 * Stage V1c: each of the ten combos draws its own look in the browser, with no page errors. The
 * pictures themselves are judged by hand.
 */
interface Debug {
  me: { status: string } | null;
  holdScreen: { x: number; y: number };
  comboParts: string[];
  hurricaneThrows: number;
}

const debugState = (page: Page): Promise<Debug> =>
  page.evaluate(() => (globalThis as unknown as { __crossfire: Debug }).__crossfire);

const opened: Page[] = [];
test.afterEach(async () => {
  await Promise.all(opened.splice(0).map((p) => p.close()));
});

/** Two players in one room with these heroes, both aiming at the hold point. */
async function startPair(browser: Browser, heroes: [string, string]): Promise<[Page, Page, string[]]> {
  const host = await browser.newPage();
  opened.push(host);
  await host.goto('/host');
  const codeEl = host.locator('#host-code');
  await expect(codeEl).toHaveText(/^[A-HJ-NP-Z]{4}$/);
  const code = (await codeEl.textContent())!;
  const errors: string[] = [];
  const pages: Page[] = [];
  for (const [i, hero] of heroes.entries()) {
    const p = await browser.newPage({ viewport: { width: 800, height: 450 } });
    opened.push(p);
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await p.goto(`/?code=${code}&gfx=low`);
    await p.locator('#join-name').fill(`P${i}`);
    await p.locator('#join-btn').click();
    await expect(p.locator('#lobby-ready')).toBeVisible();
    const card = p.locator(`#pick-${hero}`);
    await card.click();
    await expect(card).toHaveAttribute('aria-pressed', 'true');
    await p.locator('#lobby-ready').click();
    pages.push(p);
  }
  await expect(host.locator('#host-start')).toBeEnabled();
  await host.locator('#host-start').click();
  for (const p of pages) {
    await expect(p.locator('#game-canvas')).toBeVisible();
    await expect.poll(async () => (await debugState(p)).me?.status).toBe('standing');
    const box = (await p.locator('#game-canvas').boundingBox())!;
    const h = (await debugState(p)).holdScreen;
    await p.mouse.move(box.x + h.x, box.y + h.y);
    await p.locator('#game-canvas').focus();
  }
  const [a, b] = pages as [Page, Page];
  return [a, b, errors];
}

/** Both hold Q, then release 0.4 s apart (inside the 1.6 s window; see combos.spec.ts). */
async function fuse(a: Page, b: Page): Promise<void> {
  await a.keyboard.down('KeyQ');
  await b.keyboard.down('KeyQ');
  await Promise.all([
    a.keyboard.up('KeyQ'),
    new Promise((r) => setTimeout(r, 400)).then(() => b.keyboard.up('KeyQ')),
  ]);
}

const LOOKS: { heroes: [string, string]; want: string }[] = [
  { heroes: ['ember', 'tide'], want: 'steam:band+cloud' },
  { heroes: ['bastion', 'ember'], want: 'magma:scorch+pool+cracks+bubbles' },
  { heroes: ['gale', 'ember'], want: 'firestorm:pool+spiral+funnel' },
  { heroes: ['bastion', 'tide'], want: 'mud:mud+bubbles' },
  { heroes: ['gale', 'tide'], want: 'squall:lane+chevrons' },
  { heroes: ['gale', 'bastion'], want: 'dustDevil:spiral+funnel' },
  { heroes: ['ember', 'brand'], want: 'conflagration:scorch+pool+cracks+column' },
  { heroes: ['bastion', 'quarry'], want: 'landslide:cracks+pulse+rocks' },
  { heroes: ['tide', 'surge'], want: 'deluge:pool+ripple' },
  { heroes: ['gale', 'zephyr'], want: 'hurricaneCombo:spiral+funnel+tower' },
];

for (const k of LOOKS) {
  const kind = k.want.split(':')[0]!;
  test(`${k.heroes.join(' + ')} draws ${kind}`, async ({ browser }) => {
    const [a, b, errors] = await startPair(browser, k.heroes);
    await fuse(a, b);
    await expect
      .poll(async () => (await debugState(a)).comboParts, { timeout: 3000, intervals: [50] })
      .toContain(k.want);
    // The look goes with the combo.
    await expect.poll(async () => (await debugState(a)).comboParts, { timeout: 15_000 }).toEqual([]);
    if (kind === 'hurricaneCombo') expect((await debugState(a)).hurricaneThrows).toBe(1);
    expect(errors).toEqual([]);
  });
}
