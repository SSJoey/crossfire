import { expect, test, type Page } from '@playwright/test';

/**
 * Stage 1f.2 in the browser: reconnect after a reload, late joiners, a frozen host tab, the
 * settings panel, the QR-link timing, name tags, the team panel, spectate and the flare.
 * The 31 s reconnect refusal and the Wi-Fi drop are server tests (tests/integration/reconnect*).
 */
interface CrossfireDebug {
  phase: string;
  me: { x: number; z: number; status: string; hero: string } | null;
  myColor: number | null;
  tags: number;
  team: number;
  spectating: string;
  flares: number;
  dropped: boolean;
  settings: { tier: string; assist: boolean; autoFire: boolean; shake: boolean };
}

async function debugState(page: Page): Promise<CrossfireDebug> {
  return page.evaluate(() => (globalThis as unknown as { __crossfire: CrossfireDebug }).__crossfire);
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

async function openHost(host: Page): Promise<string> {
  await host.goto('/host');
  const code = host.locator('#host-code');
  await expect(code).toHaveText(/^[A-HJ-NP-Z]{4}$/);
  return (await code.textContent())!;
}

async function joinLobby(p: Page, code: string, name: string, hero = 'ember'): Promise<void> {
  await p.goto(`/?code=${code}&gfx=low`);
  await p.locator('#join-name').fill(name);
  await p.locator('#join-btn').click();
  await expect(p.locator('#lobby-ready')).toBeVisible();
  await p.locator(`#pick-${hero}`).click();
  await p.locator('#lobby-ready').click();
}

async function start(host: Page, ...players: Page[]): Promise<void> {
  await expect(host.locator('#host-start')).toBeEnabled();
  await host.locator('#host-start').click();
  for (const p of players) await expect.poll(async () => (await debugState(p)).me?.status).toBe('standing');
}

const small = { viewport: { width: 800, height: 450 } };

test('a reloaded page comes back into the same run with the same hero', async ({ browser }) => {
  const host = await newPage(() => browser.newPage());
  const p = await newPage(() => browser.newPage(small));
  const errors: string[] = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const code = await openHost(host);
  await joinLobby(p, code, 'Rhea', 'tide');
  await start(host, p);
  const color = (await debugState(p)).myColor;
  expect(color).not.toBeNull();

  await p.reload();
  // No join form: straight back into the game.
  await expect.poll(async () => (await debugState(p)).me?.status, { timeout: 20_000 }).toBe('standing');
  await expect(p.locator('#join-btn')).toBeHidden();
  const s = await debugState(p);
  expect(s.phase).toBe('running');
  expect(s.me!.hero).toBe('tide');
  expect(s.myColor).toBe(color);
  await expect(host.locator('#host-count')).toHaveText('1 / 8');
  expect(errors).toEqual([]);
});

test('a stale or foreign reload token shows the normal join form', async ({ browser }) => {
  const host = await newPage(() => browser.newPage());
  const code = await openHost(host);
  const p = await newPage(() => browser.newPage(small));
  await p.goto(`/?code=${code}&gfx=low`);
  await p.evaluate(
    ([c]) =>
      localStorage.setItem(
        'crossfire.resume',
        JSON.stringify({ code: c, token: 'XXXX:bogus', savedAt: Date.now() }),
      ),
    [code],
  );
  await p.reload();
  await expect(p.locator('#join-btn')).toBeVisible();
  await expect(p.locator('#join-error')).toHaveText('');
  expect(await p.evaluate(() => localStorage.getItem('crossfire.resume'))).toBeNull();
});

test('a late joiner cannot enter mid-run', async ({ browser }) => {
  const host = await newPage(() => browser.newPage());
  const p = await newPage(() => browser.newPage(small));
  const code = await openHost(host);
  await joinLobby(p, code, 'Early');
  await start(host, p);
  const late = await newPage(() => browser.newPage(small));
  await late.goto(`/?code=${code}&gfx=low`);
  await late.locator('#join-name').fill('Late');
  await late.locator('#join-btn').click();
  await expect(late.locator('#join-error')).toHaveText("Run in progress, you'll get in when it ends.");
  await expect(late.locator('#lobby-ready')).toBeHidden();
  await expect(host.locator('#host-count')).toHaveText('1 / 8');
});

test('the run goes on while the host tab is frozen in the background', async ({ browser }) => {
  const host = await newPage(() => browser.newPage());
  const p = await newPage(() => browser.newPage(small));
  const code = await openHost(host);
  await joinLobby(p, code, 'Solo', 'bastion');
  await start(host, p);

  const cdp = await host.context().newCDPSession(host);
  await cdp.send('Page.setWebLifecycleState', { state: 'frozen' });
  await p.waitForTimeout(25_000);
  // The server still moves my hero: D walks right (positions in the debug view are the server's).
  const x0 = (await debugState(p)).me!.x;
  await p.locator('#game-canvas').click({ position: { x: 20, y: 20 } });
  await p.keyboard.down('KeyD');
  await expect.poll(async () => (await debugState(p)).me!.x, { timeout: 5000 }).toBeGreaterThan(x0 + 2);
  await p.keyboard.up('KeyD');
  expect((await debugState(p)).phase).toBe('running');
  await cdp.send('Page.setWebLifecycleState', { state: 'active' });
  await expect(host.locator('#host-phase')).toHaveText(/Run in progress/);
});

test('settings: the gear opens the panel, changes apply and survive a reload', async ({ browser }) => {
  const host = await newPage(() => browser.newPage());
  const code = await openHost(host);
  const p = await newPage(() => browser.newPage(small));
  await p.goto(`/?code=${code}`);
  // The graphics picker moved from the join form into the panel.
  await expect(p.locator('#join-tier')).toHaveCount(0);
  await p.locator('#settings-btn').click();
  await expect(p.locator('#settings')).toBeVisible();
  await p.locator('#set-assist').uncheck();
  await p.locator('#set-autofire').check();
  await p.locator('#set-shake').uncheck();
  await p.locator('#set-tier').selectOption('low');
  await p.locator('#settings-close').click();
  await expect(p.locator('#settings')).toBeHidden();
  expect((await debugState(p)).settings).toEqual({
    tier: 'low',
    assist: false,
    autoFire: true,
    shake: false,
    damageNumbers: true,
  });

  await p.reload();
  expect((await debugState(p)).settings).toEqual({
    tier: 'low',
    assist: false,
    autoFire: true,
    shake: false,
    damageNumbers: true,
  });
  // The panel also opens in the lobby and in the game.
  await p.locator('#join-name').fill('Set');
  await p.locator('#join-btn').click();
  await expect(p.locator('#lobby-ready')).toBeVisible();
  await expect(p.locator('#settings-btn')).toBeVisible();
  await p.locator('#lobby-ready').click();
  await start(host, p);
  await expect(p.locator('#settings-btn')).toBeVisible();
  await p.locator('#settings-btn').click();
  await expect(p.locator('#settings')).toBeVisible();
  await p.locator('#set-assist').check();
  await p.keyboard.press('Escape');
  await expect(p.locator('#settings')).toBeHidden();
  expect((await debugState(p)).settings.assist).toBe(true);
});

test('from the QR link to the lobby in under 5 s on localhost', async ({ browser }) => {
  const host = await newPage(() => browser.newPage());
  const code = await openHost(host);
  const p = await newPage(() => browser.newPage(small));
  const t0 = Date.now();
  await p.goto(`/?code=${code}`);
  // The code is filled in and hidden; the name field has the focus.
  await expect(p.locator('#join-code')).toBeHidden();
  await expect(p.locator('#join-name')).toBeFocused();
  await p.keyboard.type('Quick');
  await p.keyboard.press('Enter');
  await expect(p.locator('#lobby-ready')).toBeVisible();
  expect(Date.now() - t0).toBeLessThan(5000);

  // Next time the name is remembered and Join has the focus.
  // (The same page again: the remembered name lives in this browser context.)
  await p.goto(`/?code=${code}`);
  await expect(p.locator('#join-name')).toHaveValue('Quick');
  await expect(p.locator('#join-btn')).toBeFocused();
});

test('name tags, colour rings and the team panel; a dead player spectates and flares', async ({
  browser,
}) => {
  const host = await newPage(() => browser.newPage());
  const p = await newPage(() => browser.newPage(small));
  const code = await openHost(host);
  await joinLobby(p, code, 'Ghost', 'gale');
  await host.locator('#host-bot-hero').selectOption('bastion');
  await host.locator('#host-add-bot').click();
  await expect(host.locator('#host-players li')).toHaveCount(2);
  // Every player has a colour dot on the host page.
  await expect(host.locator('#host-players li .dot')).toHaveCount(2);
  await start(host, p);

  await expect.poll(async () => (await debugState(p)).team).toBe(2);
  await expect(p.locator('#team-panel li:not([hidden])')).toHaveCount(2);
  await expect(p.locator('#team-panel li.me .nm')).toHaveText('Ghost');
  await expect.poll(async () => (await debugState(p)).tags).toBe(2);
  await expect(p.locator('.name-tag', { hasText: 'Ghost' })).toBeVisible();

  // Walk out of the ring: downed (own view), then dead (spectating the bot).
  await p.locator('#game-canvas').click({ position: { x: 20, y: 20 } });
  await p.keyboard.down('KeyD');
  await expect.poll(async () => (await debugState(p)).me!.status, { timeout: 45_000 }).toBe('downed');
  await p.keyboard.up('KeyD');
  expect((await debugState(p)).spectating).toBe('');
  await expect.poll(async () => (await debugState(p)).me!.status, { timeout: 45_000 }).toBe('dead');
  await expect.poll(async () => (await debugState(p)).spectating).toMatch(/^Bot/);
  await expect(p.locator('#hud-spectate')).toContainText('Spectating');
  await expect(p.locator('#team-panel li.me')).toContainText('Dead');

  // Right-click: one flare, seen by the server (in the synced state) and drawn.
  await p.locator('#game-canvas').click({ button: 'right', position: { x: 400, y: 200 } });
  await expect.poll(async () => (await debugState(p)).flares).toBe(1);
  await expect(p.locator('#hud-spectate')).toContainText('flare recharging');
});
