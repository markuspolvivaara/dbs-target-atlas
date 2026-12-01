import type { Locator, Page } from '@playwright/test';

/**
 * Open a folded technical part of a card (src/ui/fold.ts) by its heading, if it is closed: for a test that clicks,
 * focuses or expects to see something in its body. (A text expectation alone needs no opening: the text is in the page.)
 */
export async function openFold(scope: Page | Locator, heading: string | RegExp): Promise<void> {
  const btn = scope.locator('.fold-btn', { hasText: heading }).first();
  if (await btn.getAttribute('aria-expanded') !== 'true') await btn.click();
}
