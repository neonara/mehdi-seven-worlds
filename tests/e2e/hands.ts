import type { Page } from '@playwright/test';

/** Waits until Mehdi's hands have finished what they were taking: things are taken by hand, which lasts about two seconds. */
export const handsFree = (page: Page) => page.waitForFunction(() => window.__pickup!().phase === null);
