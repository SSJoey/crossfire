import { expect, test, type Page } from '@playwright/test';
import { closeTracked, track } from './pages';

/**
 * Stage 1g.1 in the browser: the arena is built, the frame stays within a draw-call budget,
 * zones give off particles, the aura carries the player's motif, and nothing throws.
 */
interface ArtDebug {
  phase: string;
  me: { status: string } | null;
  myColor: number | null;
  zones: number;
  env: { props: number; flames: number };
  particles: number;
  zoneParticles: number;
  drawCalls: number;
  motifs: number[];
}

async function dbg(page: Page): Promise<ArtDebug> {
  return page.evaluate(() => (globalThis as unknown as { __crossfire: ArtDebug }).__crossfire);
}

/** Starting value (NOTES.md 2026-11-12): 48 measured on Low with one hero in the first wave; about twice that. */
const DRAW_CALL_BUDGET = 100;

test.afterEach(closeTracked);

test('the arena, the draw-call budget, zone particles and the aura motif', async ({ browser }) => {
  const host = track(await browser.newPage());
  const p = track(await browser.newPage({ viewport: { width: 800, height: 450 } }));
  const errors: string[] = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await host.goto('/host');
  const code = host.locator('#host-code');
  await expect(code).toHaveText(/^[A-HJ-NP-Z]{4}$/);
  await p.goto(`/?code=${await code.textContent()}&gfx=low`);
  await p.locator('#join-name').fill('Painter');
  await p.locator('#join-btn').click();
  await p.locator('#pick-ember').click();
  await p.locator('#lobby-ready').click();
  await expect(host.locator('#host-start')).toBeEnabled();
  await host.locator('#host-start').click();
  await expect.poll(async () => (await dbg(p)).me?.status, { timeout: 20_000 }).toBe('standing');

  const s = await dbg(p);
  expect(s.env.flames).toBe(13);
  expect(s.env.props).toBeGreaterThan(100);
  // My aura carries my colour slot's motif.
  await expect.poll(async () => (await dbg(p)).motifs).toEqual([s.myColor]);

  // Let the first wave arrive, then check the budget a few times.
  await p.waitForTimeout(8000);
  let most = 0;
  for (let i = 0; i < 10; i++) {
    most = Math.max(most, (await dbg(p)).drawCalls);
    await p.waitForTimeout(200);
  }
  expect(most).toBeGreaterThan(5);
  expect(most).toBeLessThanOrEqual(DRAW_CALL_BUDGET);
  console.log(`draw calls (Low, 1 hero, first wave): ${most}`);

  // A Q cast: the zone gives off particles.
  await p.locator('#game-canvas').click({ position: { x: 400, y: 200 } });
  const before = (await dbg(p)).zoneParticles;
  await p.mouse.move(420, 180);
  await p.keyboard.down('KeyQ');
  await p.waitForTimeout(150);
  await p.keyboard.up('KeyQ');
  await expect.poll(async () => (await dbg(p)).zones).toBeGreaterThan(0);
  await expect.poll(async () => (await dbg(p)).zoneParticles).toBeGreaterThan(before + 10);

  await p.waitForTimeout(10_000);
  expect(errors).toEqual([]);
  await p.close();
  await host.close();
});
