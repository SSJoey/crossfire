import { expect, test, type Page } from '@playwright/test';

/**
 * Hero auras in the browser (stage 1d.3, NOTES.md 2026-11-11). One player in debug mode
 * (?debug=1; Playwright's server runs with CROSSFIRE_DEBUG=1), so keys 1–4 switch hero.
 * Every hero stands in its own aura, so one page shows its ring and its chip.
 */
interface CrossfireDebug {
  phase: string;
  me: { status: string; hero: string; auras: number } | null;
  /** Aura rings drawn now, by style. */
  auraRings: string[];
}

async function debugState(page: Page): Promise<CrossfireDebug> {
  return page.evaluate(() => (globalThis as unknown as { __crossfire: CrossfireDebug }).__crossfire);
}

const opened: Page[] = [];
test.afterEach(async () => {
  await Promise.all(opened.splice(0).map((p) => p.close()));
});

test('my aura: its line under the HP, its ring, and its chip; a hero switch changes all three', async ({
  browser,
}) => {
  const host = await browser.newPage();
  opened.push(host);
  await host.goto('/host');
  const codeEl = host.locator('#host-code');
  await expect(codeEl).toHaveText(/^[A-HJ-NP-Z]{4}$/);
  const code = (await codeEl.textContent())!;
  const player = await browser.newPage({ viewport: { width: 960, height: 540 } });
  opened.push(player);
  await player.goto(`/?code=${code}&gfx=low&debug=1`);
  await player.locator('#join-name').fill('Ravi');
  await player.locator('#join-btn').click();
  await player.locator('#pick-bastion').click();
  await expect(player.locator('#pick-bastion')).toHaveAttribute('aria-pressed', 'true');
  await player.locator('#lobby-ready').click();
  await expect(host.locator('#host-start')).toBeEnabled();
  await host.locator('#host-start').click();
  await expect(player.locator('#game-canvas')).toBeVisible();
  await expect.poll(async () => (await debugState(player)).me?.status).toBe('standing');

  await expect(player.locator('#hud-aura')).toHaveText(
    'Aura: Bulwark · allies within 5 m take 20% less damage',
  );
  // Stage H2: Bulwark is for allies only, so a lone Bastion stands in no aura (no chip).
  await expect(player.locator('#hud-aura-chips')).toHaveText('', { timeout: 3000 });
  await expect.poll(async () => (await debugState(player)).auraRings).toEqual(['bulwark']);

  await player.locator('#game-canvas').focus();
  await player.keyboard.press('Digit3');
  await expect.poll(async () => (await debugState(player)).me?.hero, { timeout: 3000 }).toBe('tide');
  await expect(player.locator('#hud-aura')).toHaveText(
    'Aura: Wellspring · allies within 5 m regenerate 5 HP/s',
  );
  await expect(player.locator('#hud-aura-chips')).toHaveText('Wellspring', { timeout: 3000 });
  await expect.poll(async () => (await debugState(player)).auraRings).toEqual(['wellspring']);
});
