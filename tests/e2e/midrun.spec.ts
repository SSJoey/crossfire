import { expect, test, type Page } from '@playwright/test';

/** Joining a run in progress (NOTES.md 2026-12-05): pick a hero, press the button, play. */
const opened: Page[] = [];
test.afterEach(async () => {
  await Promise.all(opened.splice(0).map((p) => p.close()));
});

const small = { viewport: { width: 800, height: 450 } };

async function status(p: Page): Promise<string | undefined> {
  return p.evaluate(
    () =>
      (globalThis as unknown as { __crossfire: { me: { status: string } | null } }).__crossfire.me?.status,
  );
}

test('a second player joins a running game, picks a hero and plays', async ({ browser }) => {
  const host = await browser.newPage();
  const ann = await browser.newPage(small);
  const bo = await browser.newPage(small);
  opened.push(host, ann, bo);
  const errors: string[] = [];
  bo.on('pageerror', (e) => errors.push(e.message));

  await host.goto('/host');
  await expect(host.locator('#host-code')).toHaveText(/^[A-HJ-NP-Z]{4}$/);
  const code = (await host.locator('#host-code').textContent())!;
  await ann.goto(`/?code=${code}&gfx=low`);
  await ann.locator('#join-name').fill('Ann');
  await ann.locator('#join-btn').click();
  await ann.locator('#lobby-ready').click();
  await host.locator('#host-start').click();
  await expect.poll(() => status(ann)).toBe('standing');

  await bo.goto(`/?code=${code}&gfx=low`);
  await bo.locator('#join-name').fill('Bo');
  await bo.locator('#join-btn').click();
  await expect(bo.locator('#lobby-ready')).toHaveText('Join the fight');
  await expect(host.getByText('choosing a hero')).toBeVisible();
  await bo.locator('#pick-gale').click();
  await bo.locator('#lobby-ready').click();
  await expect.poll(() => status(bo), { timeout: 20_000 }).toBe('standing');
  await expect(bo.locator('#lobby-ready')).toBeHidden();
  await expect(host.getByText('choosing a hero')).toBeHidden();
  expect(errors).toEqual([]);
});
