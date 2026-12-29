import { expect, test } from '@playwright/test';

async function openGame(page: import('@playwright/test').Page) {
  await page.addInitScript(() => { window.requestAnimationFrame = () => 0; });
  const errors: string[] = [];
  page.on('pageerror', (error) => { errors.push(error.message); console.error('[browser pageerror]', error.message); });
  page.on('console', (message) => { if (message.type() === 'error') console.error('[browser console]', message.text()); });
  page.on('requestfailed', (request) => console.error('[browser requestfailed]', request.url(), request.failure()?.errorText));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /race with a/i })).toBeVisible();
  try {
    await expect.poll(() => page.evaluate(() => window.__game?.state), { timeout: 60_000 }).toBe('title');
  } catch (error) {
    console.error('[game state]', await page.evaluate(() => ({ state: window.__game?.state, errors: window.__game?.errors(), imports: performance.getEntriesByType('resource').map((entry) => entry.name).filter((name) => name.includes('/src/')).slice(-30) })));
    throw error;
  }
  return errors;
}

test('loads the original game, starts a race, and switches direct input providers', async ({ page }) => {
  const pageErrors = await openGame(page);
  await page.getByRole('button', { name: /choose racer/i }).click();
  await expect(page.locator('.select-screen')).toHaveClass(/active/);
  await page.locator('.race-btn').click();
  await expect.poll(() => page.evaluate(() => window.__game?.world?.mode)).toBe('race');
  await expect.poll(() => page.evaluate(() => window.__game?.state)).toMatch(/intro|countdown/);
  await page.evaluate(() => window.__game?.pause());

  await page.getByRole('button', { name: /touch/i }).click();
  await expect(page.locator('.hd-touch-controls')).toBeVisible();
  await page.getByRole('button', { name: /hold to drift/i }).dispatchEvent('pointerdown', { pointerId: 2, pointerType: 'touch', buttons: 1 });
  await page.getByRole('button', { name: /use held item/i }).click();
  await expect.poll(() => page.evaluate(() => {
    const controls = window.__headdrive?.getInput(window.__game?.inputController() || null);
    return controls ? { drift: controls.drift, item: controls.item } : null;
  })).toEqual({ drift: true, item: true });
  await page.getByRole('button', { name: /hold to drift/i }).dispatchEvent('pointerup', { pointerId: 2, pointerType: 'touch', buttons: 0 });
  await page.locator('.hd-touch-pedals .gas').dispatchEvent('pointerdown', { pointerId: 1, pointerType: 'touch', buttons: 1 });
  await expect.poll(() => page.evaluate(() => window.__headdrive?.getInput(window.__game?.inputController() || null).throttle)).toBeGreaterThan(0);
  await page.locator('.hd-touch-pedals .gas').dispatchEvent('pointerup', { pointerId: 1, pointerType: 'touch', buttons: 0 });
  await page.getByRole('button', { name: /keys/i }).click();
  await expect(page.locator('.hd-touch-controls')).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});

test('denied fake webcam setup shows recovery and leaves keyboard mode available', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.removeItem('headdrive-neutral');
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { enumerateDevices: async () => [], getUserMedia: async () => { throw new DOMException('Denied', 'NotAllowedError'); } },
    });
  });
  await openGame(page);
  await page.getByRole('button', { name: /head tracking/i }).click();
  await expect(page.getByRole('heading', { name: /neutral position/i })).toBeVisible();
  await page.getByRole('button', { name: /calibrate now/i }).click();
  await expect(page.getByRole('alert')).toContainText(/permission was denied/i);
  await page.getByRole('button', { name: /use keyboard instead/i }).click();
  await expect(page.getByRole('heading', { name: /race with a/i })).toBeVisible();
});

test('starts a fake local webcam and loads the locally bundled face tracker', async ({ page }) => {
  const pageErrors = await openGame(page);
  await page.getByRole('button', { name: /head tracking/i }).click();
  await expect(page.getByRole('heading', { name: /neutral position/i })).toBeVisible();
  await page.getByRole('button', { name: /calibrate now/i }).click();
  await expect(page.locator('.hd-calibration-video.is-live')).toBeVisible();
  await expect.poll(() => page.evaluate(() => performance.getEntriesByType('resource').some((entry) => entry.name.includes('/models/face_landmarker.task') && entry.duration >= 0)), { timeout: 60_000 }).toBe(true);
  await expect.poll(() => page.locator('.hd-detection-pill').textContent(), { timeout: 30_000 }).toMatch(/FACE IN FRAME|LOOK INTO THE CAMERA/);
  expect(await page.locator('.hd-error-message').textContent()).toMatch(/face in view|face|calibration/i);
    if (await page.locator('#hd-camera-select option').count() > 1) {
      await page.locator('#hd-camera-select').selectOption({ index: 1 });
      await expect(page.locator('.hd-calibration-progress strong')).toHaveText(/\d+%/);
    }
  expect(pageErrors).toEqual([]);
});

test('renders touch controls and the race screen at a phone-sized viewport', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const errors = await openGame(page);
  await page.getByRole('button', { name: /touch screen/i }).click();
  await page.getByRole('button', { name: /choose racer/i }).click();
  await page.locator('.race-btn').click();
  await expect.poll(() => page.evaluate(() => window.__game?.world?.mode)).toBe('race');
  await page.evaluate(() => window.__game?.pause());
  await page.getByRole('button', { name: /touch/i }).click();
  await expect(page.locator('.hd-touch-controls')).toBeVisible();
  await expect(page.locator('#game-canvas')).toBeVisible();
  expect(errors).toEqual([]);
  await context.close();
});
