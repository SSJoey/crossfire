import { expect, test, type Page } from '@playwright/test';

/**
 * Stage 2b.2 in the browser (map v2, NOTES.md 2026-11-14/15): a hero walking into a solid column
 * slides around it and never through it, and the "outside the ring" banner comes at 20 m. A blocked
 * bolt has no case here (JCCJ): the client only draws the bolts the server sends, and
 * `unit/server/map2b` covers the blocking.
 */
interface Sample {
  x: number;
  z: number;
  banner: string;
}

interface CrossfireDebug {
  me: { x: number; z: number; status: string } | null;
}

const opened: Page[] = [];
test.afterEach(async () => {
  await Promise.all(opened.splice(0).map((p) => p.close()));
});

async function newPage(page: () => Promise<Page>): Promise<Page> {
  const p = await page();
  opened.push(p);
  return p;
}

async function soloRun(browser: import('@playwright/test').Browser): Promise<Page> {
  const host = await newPage(() => browser.newPage());
  await host.goto('/host');
  const code = host.locator('#host-code');
  await expect(code).toHaveText(/^[A-HJ-NP-Z]{4}$/);
  const p = await newPage(() => browser.newPage());
  await p.goto(`/?code=${(await code.textContent())!}&gfx=low`);
  await p.locator('#join-name').fill('Ivy');
  await p.locator('#join-btn').click();
  await expect(p.locator('#lobby-ready')).toBeVisible();
  await p.locator('#pick-ember').click();
  await p.locator('#lobby-ready').click();
  await expect(host.locator('#host-start')).toBeEnabled();
  await host.locator('#host-start').click();
  await expect
    .poll(() =>
      p.evaluate(() => (globalThis as unknown as { __crossfire: CrossfireDebug }).__crossfire.me?.status),
    )
    .toBe('standing');
  await p.locator('#game-canvas').click({ position: { x: 20, y: 20 } });
  return p;
}

/** Holds `key` for `ms` and samples the (server) position and the banner on every frame. */
async function walk(p: Page, key: string, ms: number): Promise<Sample[]> {
  const run = p.evaluate((dur) => {
    const g = globalThis as unknown as {
      __crossfire: CrossfireDebug;
      document: { getElementById(id: string): { hidden: boolean; textContent: string | null } | null };
      requestAnimationFrame(cb: () => void): number;
    };
    return new Promise<Sample[]>((resolve) => {
      const out: Sample[] = [];
      const t0 = performance.now();
      const tick = () => {
        const me = g.__crossfire.me;
        const b = g.document.getElementById('hud-banner');
        if (me) out.push({ x: me.x, z: me.z, banner: b && !b.hidden ? (b.textContent ?? '') : '' });
        if (performance.now() - t0 < dur) g.requestAnimationFrame(tick);
        else resolve(out);
      };
      g.requestAnimationFrame(tick);
    });
  }, ms);
  await p.keyboard.down(key);
  const samples = await run;
  await p.keyboard.up(key);
  return samples;
}

/** How far the segment a to b passes from the point c. */
function segmentDistance(a: Sample, b: Sample, c: { x: number; z: number }): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len2 = dx * dx + dz * dz;
  const u = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.z - a.z) * dz) / len2));
  return Math.hypot(a.x + dx * u - c.x, a.z + dz * u - c.z);
}

test('walking into a column slides around it, never through it', async ({ browser }) => {
  const p = await soloRun(browser);
  // The solo hero starts at (2.55, 2.55); S walks +z, 0.17 m off the centre of this column.
  const col = { x: 2.72, z: 10.14, r: 0.6 };
  const contact = col.r + 0.5;
  const s = await walk(p, 'KeyS', 3500);
  // How many frames a busy machine draws in 3.5 s varies (8 to 40 seen on 2026-12-09), so the check
  // is not a count: no sample is inside the column, and no step between two samples cuts through
  // it. A chord of length L across a circle of radius `contact` dips `contact - sqrt(contact² -
  // L²/4)` inside it, which a hero sliding round the column does; a path through it goes deeper.
  expect(s.length).toBeGreaterThan(4);
  for (const q of s) expect(Math.hypot(q.x - col.x, q.z - col.z)).toBeGreaterThanOrEqual(contact - 0.05);
  for (let i = 1; i < s.length; i++) {
    const L = Math.hypot(s[i]!.x - s[i - 1]!.x, s[i]!.z - s[i - 1]!.z);
    expect(L, 'a step this long could skip over the column unseen').toBeLessThan(2 * contact);
    const floor = Math.sqrt(Math.max(0, (contact - 0.05) ** 2 - (L / 2) ** 2));
    expect(segmentDistance(s[i - 1]!, s[i]!, col)).toBeGreaterThanOrEqual(floor - 0.01);
  }
  // It got past the column, and was well off to the side as it passed.
  expect(Math.max(...s.map((q) => q.z))).toBeGreaterThan(col.z + 1);
  const passing = s.reduce((a, q) => (Math.abs(q.z - col.z) < Math.abs(a.z - col.z) ? q : a));
  expect(Math.abs(passing.x - col.x)).toBeGreaterThanOrEqual(1);
});

test('the outside-the-ring banner comes at 20 m, not before', async ({ browser }) => {
  const p = await soloRun(browser);
  // D walks +x, the open side of the map. The banner follows the predicted position, which runs
  // a tick or two ahead of the server's in the debug view, hence the 1 m margin each side.
  // 6.5 s: a crate picked up on the way shows its "Press R" message for 1.2 s, and the HUD ranks
  // it above the ring warning (hud.ts), so those samples are skipped and the walk runs on until
  // the warning shows (a crate in the way made this test fail, 2026-12-09).
  const s = await walk(p, 'KeyD', 6500);
  const outside = /Outside the ring/;
  const pickup = /Press R\.$/;
  let warned = 0;
  for (const q of s) {
    const d = Math.hypot(q.x, q.z);
    if (d < 19) expect(q.banner, `at ${d.toFixed(2)} m`).not.toMatch(outside);
    if (d > 21 && !pickup.test(q.banner)) {
      expect(q.banner, `at ${d.toFixed(2)} m`).toMatch(outside);
      warned++;
    }
  }
  expect(warned).toBeGreaterThan(5);
  expect(Math.max(...s.map((q) => Math.hypot(q.x, q.z)))).toBeGreaterThan(21.5);
});
