import type { Page } from '@playwright/test';

/**
 * Pages a test opened, closed after it even when it fails (NOTES.md 2026-11-20). Playwright's
 * `browser` lives for the whole run, so an unclosed game or lobby page keeps rendering and slows
 * every later test. Use: `track(await browser.newPage())`, and `test.afterEach(closeTracked)`.
 */
const opened: Page[] = [];

export function track(page: Page): Page {
  opened.push(page);
  return page;
}

export async function closeTracked(): Promise<void> {
  await Promise.all(opened.splice(0).map((p) => p.close().catch(() => undefined)));
}
