import { expect, test, type Browser, type Page } from '@playwright/test';

/** Read-only debug view the client exposes for the tests (see client/src/debug.ts). */
interface CrossfireDebug {
  phase: string;
  paused: boolean;
  me: { x: number; z: number; status: string; hero: string } | null;
  zones: number;
  combos: number;
  lastCombo: { kind: string; shape: string } | null;
  cue: string;
  holdScreen: { x: number; y: number };
}

async function debugState(page: Page): Promise<CrossfireDebug> {
  return page.evaluate(() => (globalThis as unknown as { __crossfire: CrossfireDebug }).__crossfire);
}

const opened: Page[] = [];
test.afterEach(async () => {
  await Promise.all(opened.splice(0).map((p) => p.close()));
});

interface Pair {
  host: Page;
  ann: Page;
  bo: Page;
}

/** Ann (Ember) and Bo (Tide) in one room; the host starts the run. */
async function startPair(browser: Browser): Promise<Pair> {
  const host = await browser.newPage();
  opened.push(host);
  await host.goto('/host');
  const codeEl = host.locator('#host-code');
  await expect(codeEl).toHaveText(/^[A-HJ-NP-Z]{4}$/);
  const code = (await codeEl.textContent())!;
  const pages: Page[] = [];
  for (const [name, hero] of [
    ['Ann', 'ember'],
    ['Bo', 'tide'],
  ] as const) {
    // Two game pages on software WebGL run at about 8 fps (NOTES.md, 1c.2 build notes): small
    // views help, and every step below is timed for the 1.6 s fuse window at that rate.
    const p = await browser.newPage({ viewport: { width: 800, height: 450 } });
    opened.push(p);
    await p.goto(`/?code=${code}&gfx=low`);
    await p.locator('#join-name').fill(name);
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
  }
  const [ann, bo] = pages as [Page, Page];
  for (const p of [ann, bo]) {
    await aimAtHold(p);
    await p.locator('#game-canvas').focus();
  }
  return { host, ann, bo };
}

/** Aims at the hold point (on this page's screen): a zone cast now lands there. */
async function aimAtHold(page: Page): Promise<void> {
  const box = (await page.locator('#game-canvas').boundingBox())!;
  const h = (await debugState(page)).holdScreen;
  await page.mouse.move(box.x + h.x, box.y + h.y);
}

/** Taps Q: the preview shows while it is held, the zone is cast on release. */
async function tapQ(page: Page): Promise<void> {
  await page.keyboard.down('KeyQ');
  await page.waitForTimeout(60);
  await page.keyboard.up('KeyQ');
}

/**
 * Ann casts, then Bo casts on top of her zone 0.4 s later (Ann's zone stays the older). Each
 * Playwright step on a slow page takes a while, so both hold Q first and the two releases are
 * sent side by side.
 */
async function fuse({ ann, bo }: Pair): Promise<void> {
  await ann.keyboard.down('KeyQ');
  await bo.keyboard.down('KeyQ');
  await Promise.all([
    ann.keyboard.up('KeyQ'),
    new Promise((r) => setTimeout(r, 400)).then(() => bo.keyboard.up('KeyQ')),
  ]);
}

interface CueSnap {
  cue: string;
  cls: string;
  text: string;
}

/** Waits until this page shows a cue; returns the cue, the Q slot class and "Q now" from one frame. */
async function cueSnapshot(page: Page): Promise<CueSnap> {
  const h = await page.waitForFunction(
    () => {
      const g = globalThis as unknown as {
        __crossfire: { cue: string };
        document: { getElementById(id: string): { className: string; textContent: string | null } };
      };
      const cue = g.__crossfire.cue;
      if (!cue) return false;
      return {
        cue,
        cls: g.document.getElementById('hud-slot-q').className,
        text: g.document.getElementById('hud-qcombo').textContent ?? '',
      };
    },
    null,
    { polling: 50, timeout: 1500 },
  );
  return (await h.jsonValue()) as CueSnap;
}

test('the combo-ready cue: Tide sees it on Ember’s fresh zone, Ember never on her own', async ({
  browser,
}) => {
  const pair = await startPair(browser);
  const { ann, bo } = pair;
  await expect(bo.locator('#hud-slot-q')).not.toHaveClass(/\bcombo\b/);
  await expect(bo.locator('#hud-qcombo')).toHaveText('');

  await tapQ(ann);
  const snap = await cueSnapshot(bo);
  expect(snap.cue).toBe('steam');
  expect(snap.cls).toMatch(/\bcombo\b/);
  expect(snap.text).toBe('Q now: Steam burst');
  expect((await debugState(ann)).cue).toBe('');
  await expect(ann.locator('#hud-slot-q')).not.toHaveClass(/\bcombo\b/);
  // Past the window, the cue goes away on its own.
  await expect.poll(async () => (await debugState(bo)).cue, { timeout: 5000 }).toBe('');
  await expect(bo.locator('#hud-qcombo')).toHaveText('');
});

test('Ember + Tide fuse a Steam burst line; both players see the popup', async ({ browser }) => {
  const pair = await startPair(browser);
  const { ann, bo } = pair;
  await fuse(pair);
  for (const p of [ann, bo]) {
    await expect(p.locator('#hud-combo-pop')).toBeVisible();
    await expect(p.locator('#hud-combo-pop .cn')).toHaveText('Steam burst');
    await expect.poll(async () => (await debugState(p)).lastCombo).toEqual({ kind: 'steam', shape: 'line' });
  }
  // The older zone's owner comes first. Bo casts 0.4 s after Ann, but on a loaded machine the
  // releases can land in either order, so either is right as long as both pages agree.
  await expect(ann.locator('#hud-combo-pop .cb')).toHaveText(/^(You \+ Bo|Bo \+ You) · enemies miss$/);
  const annFirst = (await ann.locator('#hud-combo-pop .cb').textContent())!.startsWith('You');
  await expect(bo.locator('#hud-combo-pop .cb')).toHaveText(
    annFirst ? 'Ann + You · enemies miss' : 'You + Ann · enemies miss',
  );
  // Both zones fused (and Bo's Q is cooling down): no cue.
  await expect.poll(async () => (await debugState(bo)).cue).toBe('');
  expect((await debugState(ann)).combos).toBeLessThanOrEqual(1);
  // The popup goes away on its own.
  await expect(ann.locator('#hud-combo-pop')).toBeHidden({ timeout: 6000 });
});

test('the combo popup freezes with the pause', async ({ browser }) => {
  const pair = await startPair(browser);
  const { host, ann } = pair;
  await fuse(pair);
  await ann.waitForFunction(
    () => (globalThis as unknown as { __crossfire: { lastCombo: unknown } }).__crossfire.lastCombo !== null,
    null,
    { polling: 50, timeout: 3000 },
  );
  // The host page pauses: it draws no 3D, so it reacts at once.
  await host.locator('#host-pause').click();
  await expect.poll(async () => (await debugState(ann)).paused).toBe(true);
  const pop = ann.locator('#hud-combo-pop');
  // The HUD sets the popup's opacity inline each frame.
  const opacity = () => pop.evaluate((el) => (el as unknown as { style: { opacity: string } }).style.opacity);
  const before = await opacity();
  expect(Number(before)).toBeGreaterThan(0);
  await ann.waitForTimeout(2500);
  // Longer than the popup's 1.7 s, but paused: still there, unchanged.
  await expect(pop).toBeVisible();
  expect(await opacity()).toBe(before);
});
