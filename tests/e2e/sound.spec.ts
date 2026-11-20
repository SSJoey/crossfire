import { expect, test, type Page } from '@playwright/test';
import { closeTracked, track } from './pages';

/**
 * Stage 1g.2 in the browser: the sound starts on the first gesture, my attack plays, M mutes and
 * unmutes, and the volume slider is saved. `played` counts sounds actually started.
 */
interface SoundDebug {
  me: { status: string } | null;
  sound: { state: string; volume: number; muted: boolean; played: Record<string, number> };
  settings: unknown;
}

async function dbg(page: Page): Promise<SoundDebug> {
  return page.evaluate(() => (globalThis as unknown as { __crossfire: SoundDebug }).__crossfire);
}

async function played(page: Page, name: string): Promise<number> {
  return (await dbg(page)).sound.played[name] ?? 0;
}

test.afterEach(closeTracked);

test('sound: starts on Join, my attack plays, M mutes, the volume is saved', async ({ browser }) => {
  const host = track(await browser.newPage());
  const p = track(await browser.newPage({ viewport: { width: 800, height: 450 } }));
  const errors: string[] = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await host.goto('/host');
  const code = host.locator('#host-code');
  await expect(code).toHaveText(/^[A-HJ-NP-Z]{4}$/);
  await p.goto(`/?code=${await code.textContent()}&gfx=low`);
  expect((await dbg(p)).sound.state).toBe('none');
  expect((await dbg(p)).sound.volume).toBeCloseTo(0.7, 9);
  await p.locator('#join-name').fill('Bard');
  await p.locator('#join-btn').click();
  await expect.poll(async () => (await dbg(p)).sound.state).toBe('running');
  await p.locator('#pick-ember').click();
  await p.locator('#lobby-ready').click();
  // Stage 2d retune: an idle hero alone is down (a wipe) in about 35 s, which ends the sounds. A
  // Tide bot fights and revives, so the run lasts the whole test.
  await host.locator('#host-bot-hero').selectOption('tide');
  await host.locator('#host-add-bot').click();
  await expect(host.locator('#host-players li')).toHaveCount(2);
  await expect(host.locator('#host-start')).toBeEnabled();
  await host.locator('#host-start').click();
  await expect.poll(async () => (await dbg(p)).me?.status, { timeout: 20_000 }).toBe('standing');

  // My attack: a fire bolt sound.
  const canvas = p.locator('#game-canvas');
  // Click again until a bolt fires: on a loaded machine the first click can land before the
  // hero's attack is ready.
  await expect(async () => {
    await canvas.click({ position: { x: 500, y: 200 } });
    await expect.poll(() => played(p, 'attack.fire'), { timeout: 2000 }).toBeGreaterThan(0);
  }).toPass({ timeout: 20_000 });

  // M mutes: no new sounds; the toast says so. M again: back on.
  await p.keyboard.press('KeyM');
  await expect(p.locator('#hud-sound')).toHaveText('Sound off (M)');
  expect((await dbg(p)).sound.muted).toBe(true);
  const muted = await played(p, 'attack.fire');
  for (let i = 0; i < 4; i++) {
    await canvas.click({ position: { x: 500, y: 200 } });
    await p.waitForTimeout(300);
  }
  expect(await played(p, 'attack.fire')).toBe(muted);
  await p.keyboard.press('KeyM');
  await expect(p.locator('#hud-sound')).toHaveText('Sound on (M)');
  expect((await dbg(p)).sound.muted).toBe(false);
  await canvas.click({ position: { x: 500, y: 200 } });
  await expect.poll(() => played(p, 'attack.fire')).toBeGreaterThan(muted);

  // The slider: 0 %, saved over a reload.
  await p.locator('#settings-btn').click();
  await p.locator('#set-volume').fill('0');
  await expect(p.locator('#settings output.vol')).toHaveText('0%');
  await p.locator('#settings-close').click();
  expect((await dbg(p)).sound.volume).toBe(0);
  await p.reload();
  await expect.poll(async () => (await dbg(p)).sound.volume).toBe(0);

  expect(errors).toEqual([]);
  await p.close();
  await host.close();
});
