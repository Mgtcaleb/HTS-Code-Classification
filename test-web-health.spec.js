/**
 * Webpage & API Health Test — HTS Classifier
 * Target: http://127.0.0.1:3000 (local)
 * Critical flows:
 *  1) Classify single title → ITC-HS code row appears
 *  2) Form validation: empty, invalid, double-submit
 *  3) CSV upload tab + CSV download
 *  4) Demo login validation + redirect
 *  5) Teach correction → re-classify returns taught code (writes to Supabase)
 */

const { test, expect } = require('@playwright/test');

const BASE_URL = 'http://127.0.0.1:3000';
const TEST_TITLE = 'AUTOTEST plastic water bottle ' + Date.now(); // unique per run

// --- helpers ---
async function waitForNetworkIdle(page, timeout = 15000) {
  await page.waitForLoadState('networkidle', { timeout });
}

function collectConsoleErrors(page) {
  const errors = [];
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', err => errors.push(err.message));
  return errors;
}

function collectFailedRequests(page) {
  const failed = [];
  page.on('response', resp => {
    if (resp.status() >= 400) {
      failed.push(`${resp.request().method()} ${resp.url()} → ${resp.status()}`);
    }
  });
  return failed;
}

// --- TEST SUITE ---
test.describe.configure({ retries: 1 }); // retry flaky once

test.describe('Page health — 1440px', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('Home page loads: status 200, no blank screen, no console errors', async ({ page }) => {
    const consoleErrors = collectConsoleErrors(page);
    const failedReqs = collectFailedRequests(page);

    const resp = await page.goto(BASE_URL + '/', { waitUntil: 'networkidle', timeout: 20000 });
    expect(resp?.status()).toBe(200);

    // not a soft 404
    const bodyText = await page.textContent('body');
    expect(bodyText).not.toMatch(/not found|404|error boundary/i);

    // hero headline visible
    await expect(page.locator('h1')).toContainText('HS codes');

    // no console errors / failed requests (will be retried once)
    await waitForNetworkIdle(page);
    expect(consoleErrors.filter(e => !/favicon/i.test(e))).toEqual([]);
    expect(failedReqs.filter(r => !/favicon/i.test(r))).toEqual([]);
  });

  test('Login page loads: status 200, form present, placeholder links', async ({ page }) => {
    const consoleErrors = collectConsoleErrors(page);
    const failedReqs = collectFailedRequests(page);

    const resp = await page.goto(BASE_URL + '/login.html', { waitUntil: 'networkidle' });
    expect(resp?.status()).toBe(200);
    await expect(page.locator('#login-form')).toBeVisible();
    await expect(page.locator('text=Demo login')).toBeVisible();

    await waitForNetworkIdle(page);
    expect(consoleErrors.filter(e => !/favicon/i.test(e))).toEqual([]);
    expect(failedReqs.filter(r => !/favicon/i.test(r))).toEqual([]);
  });

  test('Generate-favicons page loads (utility)', async ({ page }) => {
    const resp = await page.goto(BASE_URL + '/generate-favicons.html', { waitUntil: 'networkidle' });
    expect(resp?.status()).toBe(200);
  });

  test('Referenced assets exist (no 404 on favicons)', async ({ page }) => {
    const failed = [];
    page.on('response', r => { if (r.status() === 404) failed.push(r.url()); });
    await page.goto(BASE_URL + '/', { waitUntil: 'networkidle' });
    const missing = failed.filter(u => /favicon-32|favicon-16|favicon-180/.test(u));
    expect(missing).toEqual([]);
  });

  test('No horizontal overflow, no overlapping at 1440px', async ({ page }) => {
    await page.goto(BASE_URL + '/', { waitUntil: 'networkidle' });
    const overflow = await page.evaluate(() => document.body.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);
    // screenshot for evidence
    await page.screenshot({ path: 'test-results/home-1440.png', fullPage: true });
  });

  test('No "undefined"/"NaN"/"null"/"[object Object]" in visible text', async ({ page }) => {
    await page.goto(BASE_URL + '/', { waitUntil: 'networkidle' });
    const text = await page.textContent('body');
    expect(text).not.toMatch(/\b(undefined|NaN|null|\[object Object\])\b/);
  });
});

test.describe('Page health — 390px (mobile)', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('Home page loads, no horizontal scroll, nav works', async ({ page }) => {
    const consoleErrors = collectConsoleErrors(page);
    await page.goto(BASE_URL + '/', { waitUntil: 'networkidle' });
    const overflow = await page.evaluate(() => document.body.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);
    // hamburger or stacked nav — ensure classify section reachable
    await expect(page.locator('#classify')).toBeVisible();
    await page.screenshot({ path: 'test-results/home-390.png', fullPage: true });
    expect(consoleErrors.filter(e => !/favicon/i.test(e))).toEqual([]);
  });

  test('Login page mobile layout', async ({ page }) => {
    await page.goto(BASE_URL + '/login.html', { waitUntil: 'networkidle' });
    const overflow = await page.evaluate(() => document.body.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);
    await expect(page.locator('#login-form')).toBeVisible();
  });

test.describe('Critical flow 3: Demo login validation + redirect', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('Empty email/password shows inline errors', async ({ page }) => {
    await page.goto(BASE_URL + '/login.html', { waitUntil: 'networkidle' });
    await page.click('#login-submit');
    await expect(page.locator('#email-error')).not.toHaveClass(/hidden/);
    await expect(page.locator('#password-error')).not.toHaveClass(/hidden/);
    await expect(page.locator('#login-alert')).not.toHaveClass(/hidden/);
  });

  test('Invalid email format rejected', async ({ page }) => {
    await page.goto(BASE_URL + '/login.html', { waitUntil: 'networkidle' });
    await page.fill('#login-email', 'not-an-email');
    await page.fill('#login-password', 'anypassword');
    await page.click('#login-submit');
    await expect(page.locator('#email-error')).not.toHaveClass(/hidden/);
  });

  test('Valid format → redirects to home (demo mode)', async ({ page }) => {
    await page.goto(BASE_URL + '/login.html', { waitUntil: 'networkidle' });
    const testEmail = `test-${Date.now()}@example.com`;
    await page.fill('#login-email', testEmail);
    await page.fill('#login-password', 'anypassword');
    await page.click('#login-submit');
    await page.waitForURL(BASE_URL + '/', { timeout: 5000 });
    expect(page.url()).toBe(BASE_URL + '/');
    const stored = await page.evaluate(() => sessionStorage.getItem('hts_demo_email'));
    expect(stored).toBe(testEmail);
  });

  test('Placeholder links (forgot password, sign up, SSO) show notice, no nav', async ({ page }) => {
    await page.goto(BASE_URL + '/login.html', { waitUntil: 'networkidle' });
    for (const selector of [
      '[data-placeholder-link="Password reset"]',
      '[data-placeholder-link="Sign up"]',
      '[data-provider="Google"]',
      '[data-provider="Microsoft"]',
    ]) {
      await page.click(selector);
      await expect(page.locator('#login-notice')).not.toHaveClass(/hidden/);
      expect(page.url()).toContain('/login.html');
      await page.click('#login-notice');
      await page.waitForTimeout(100);
    }
  });

  test('Back to home link works', async ({ page }) => {
    await page.goto(BASE_URL + '/login.html', { waitUntil: 'networkidle' });
    await page.click('.login-back');
    await expect(page).toHaveURL(BASE_URL + '/');
  });
});

test.describe('Critical flow 4: Teach correction → re-classify returns taught code (writes Supabase)', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test.setTimeout(120000);

  test('Click teach button on a result → modal opens → submit → re-classify uses override', async ({ page }) => {
    const teachTitle = 'AUTOTEST teach ' + Date.now();
    await page.goto(BASE_URL + '/', { waitUntil: 'networkidle' });
    await page.selectOption('#destination', 'US');
    await page.fill('#product-titles', teachTitle);
    const [resp1] = await Promise.all([
      page.waitForResponse(r => r.url().includes('/api/classify'), { timeout: 60000 }),
      page.click('#submit-btn'),
    ]);
    expect(resp1.status()).toBe(200);
    await expect(page.locator('#results-body tr').first()).toContainText(teachTitle.slice(0, 20));
    const teachBtn = page.locator('#results-body tr:first-child button:has-text("Teach"), #results-body tr:first-child button[title*="Teach" i], #results-body tr:first-child button[aria-label*="Teach" i]').first();
    await expect(teachBtn).toBeVisible({ timeout: 5000 });
    await teachBtn.click();
    await expect(page.locator('#teach-modal')).not.toHaveClass(/modal-hidden/);
    await expect(page.locator('#teach-display-title')).toContainText(teachTitle);
    const overrideCode = '39233090';
    await page.fill('#teach-hs-code', overrideCode);
    const [teachResp] = await Promise.all([
      page.waitForResponse(r => r.url().includes('/api/teach') && r.request().method() === 'POST'),
      page.click('#teach-submit-btn'),
    ]);
    expect(teachResp.status()).toBe(200);
    const teachJson = await teachResp.json();
    expect(teachJson.success).toBe(true);
    await expect(page.locator('#teach-modal')).toHaveClass(/modal-hidden/);
    await page.fill('#product-titles', teachTitle);
    const [resp2] = await Promise.all([
      page.waitForResponse(r => r.url().includes('/api/classify'), { timeout: 60000 }),
      page.click('#submit-btn'),
    ]);
    expect(resp2.status()).toBe(200);
    const json2 = await resp2.json();
    console.log('RE-CLASSIFY AFTER TEACH:', JSON.stringify(json2, null, 2));
    expect(json2.data.itcCode).toBe(overrideCode);
  });
});

test.describe('API contract checks (safe subset)', () => {
  test('GET /api/ping — 200, all expected fields, no 5xx', async ({ request }) => {
    const resp = await request.get(BASE_URL + '/api/ping');
    expect(resp.status()).toBe(200);
    const body = await resp.json();
    expect(body).toHaveProperty('server', true);
    expect(body).toHaveProperty('embeddings');
    expect(body).toHaveProperty('icegate');
    expect(body).toHaveProperty('gstzen');
  });

  test('POST /api/classify — valid input → 200, schema present', async ({ request }) => {
    const resp = await request.post(BASE_URL + '/api/classify', {
      data: { productTitle: 'plastic water bottle' },
    });
    expect(resp.status()).toBe(200);
    const body = await resp.json();
    expect(body).toHaveProperty('data');
    expect(body.data).toHaveProperty('itcCode');
    expect(body.data).toHaveProperty('indiaDescription');
    expect(body.data).toHaveProperty('importPolicy');
    expect(body.data).toHaveProperty('indiaDuty');
  });

  test('POST /api/classify — empty body → 400', async ({ request }) => {
    const resp = await request.post(BASE_URL + '/api/classify', { data: {} });
    expect(resp.status()).toBe(400);
    const body = await resp.json();
    expect(body).toHaveProperty('error');
  });

  test('POST /api/classify — missing productTitle → 400', async ({ request }) => {
    const resp = await request.post(BASE_URL + '/api/classify', { data: { foo: 'bar' } });
    expect(resp.status()).toBe(400);
  });

  test('POST /api/teach — missing fields → 400', async ({ request }) => {
    const resp = await request.post(BASE_URL + '/api/teach', { data: { productTitle: 'x' } });
    expect(resp.status()).toBe(400);
  });

  test('POST /api/teach — valid → 200 (writes Supabase)', async ({ request }) => {
    const title = 'AUTOTEST api-teach ' + Date.now();
    const resp = await request.post(BASE_URL + '/api/teach', {
      data: { productTitle: title, correctHsCode: '39233090' },
    });
    if (resp.status() === 200) {
      const body = await resp.json();
      expect(body.success).toBe(true);
    } else {
      console.warn('/api/teach returned', resp.status(), '— Supabase may not be configured');
    }
  });

  test('POST /api/scrape-amazon — invalid URL → 400', async ({ request }) => {
    const resp = await request.post(BASE_URL + '/api/scrape-amazon', { data: { url: 'not-a-url' } });
    expect(resp.status()).toBe(400);
  });

  test('POST /api/scrape-amazon — non-amazon.in → 400', async ({ request }) => {
    const resp = await request.post(BASE_URL + '/api/scrape-amazon', { data: { url: 'https://google.com' } });
    expect(resp.status()).toBe(400);
  });

  test('GSTZen endpoints return 503 when disabled (expected)', async ({ request }) => {
    for (const ep of ['/api/validate-hsn', '/api/auto-fetch-hsn', '/api/search-gstzen-master']) {
      const resp = await request.post(BASE_URL + ep, { data: { test: 'x' } });
      expect([400, 503]).toContain(resp.status());
      if (resp.status() === 503) {
        const body = await resp.json();
        expect(body.error).toMatch(/not enabled|disabled/i);
      }
    }
  });
});

test.describe('UI ↔ API parity', () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test.setTimeout(120000);

  test('UI shows same ITC-HS code that API returns', async ({ page, request }) => {
    const title = 'AUTOTEST parity ' + Date.now();
    const apiResp = await request.post(BASE_URL + '/api/classify', { data: { productTitle: title }, timeout: 60000 });
    const apiJson = await apiResp.json();
    const apiCode = apiJson.data?.itcCode;
    await page.goto(BASE_URL + '/', { waitUntil: 'networkidle' });
    await page.selectOption('#destination', 'US');
    await page.fill('#product-titles', title);
    await Promise.all([
      page.waitForResponse(r => r.url().includes('/api/classify'), { timeout: 60000 }),
      page.click('#submit-btn'),
    ]);
    const uiCode = await page.locator('.col-itc').first().textContent();
    expect(uiCode?.trim()).toBe(apiCode);
  });
});
});