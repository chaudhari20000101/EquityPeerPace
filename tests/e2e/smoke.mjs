import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(
  process.env.PLAYWRIGHT_PATH || '/usr/local/share/bun-global/node_modules/playwright-core',
);

const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:3000';

function findExecutablePath() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }
  const candidates = [
    '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell',
    '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell',
  ];
  for (const path of candidates) {
    if (fs.existsSync(path)) return path;
  }
  return undefined;
}

async function run() {
  const executablePath = findExecutablePath();
  const browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const errors = [];
  const attach = (page, label) => {
    page.on('pageerror', (err) => errors.push(`[${label} pageerror] ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (text.includes('WebSocket') || text.includes('favicon')) return;
        errors.push(`[${label} console] ${text}`);
      }
    });
  };

  try {
    // 1. Desktop flow (1440x900)
    const dCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const dPage = await dCtx.newPage();
    attach(dPage, 'desktop');
    await dPage.goto(`${BASE_URL}/`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await dPage.waitForSelector('[data-testid=topbar-screener-btn]', { timeout: 20000 });
    await dPage.waitForSelector('[data-testid=topbar-notes-btn]', { timeout: 20000 });
    await dPage.waitForTimeout(2500);

    // Check Screener tab
    await dPage.click('[data-testid=topbar-screener-btn]');
    await dPage.waitForSelector('[data-testid=guidance-screener-hub]', { timeout: 15000 });
    await dPage.waitForTimeout(1500);
    await dPage.click('[data-testid=screener-filter-raised]');
    await dPage.click('[data-testid=screener-filter-high_hit]');
    await dPage.click('[data-testid=screener-filter-all]');
    const screenerTotal = (await dPage.textContent('[data-testid=screener-kpi-total]')).trim();
    const screenerRaised = (await dPage.textContent('[data-testid=screener-kpi-raised]')).trim();
    const screenerHighHit = (await dPage.textContent('[data-testid=screener-kpi-high-hit]')).trim();
    console.log('DESKTOP SCREENER:', { screenerTotal, screenerRaised, screenerHighHit });

    // Check Global Notes Hub
    await dPage.click('[data-testid=topbar-notes-btn]');
    await dPage.waitForSelector('[data-testid=global-notes-hub]', { timeout: 15000 });
    await dPage.click('[data-testid=notes-hub-add-stock-btn]');
    await dPage.waitForSelector('[data-testid=notes-hub-stock-picker]', { timeout: 10000 });
    const firstChip = dPage
      .locator('[data-testid=notes-hub-stock-picker] button:has(span.font-mono)')
      .first();
    const pickedTicker = (await firstChip.locator('span.font-mono').textContent()).trim();
    await firstChip.click();

    await dPage.waitForSelector('[data-testid=notes-hub-thesis-textarea]', { timeout: 10000 });
    await dPage.fill('[data-testid=notes-hub-thesis-textarea]', 'E2E smoke test compounding thesis.');
    await dPage.fill('#hub-buy-input', '999999');
    await dPage.waitForTimeout(400);

    const kpiTotal = (await dPage.textContent('[data-testid=notes-hub-kpi-total]')).trim();
    const kpiBuyZone = (await dPage.textContent('[data-testid=notes-hub-kpi-buy-zone]')).trim();
    const badge = (await dPage.textContent('[data-testid=topbar-notes-badge]')).trim();
    const csvEnabled = await dPage.isEnabled('[data-testid=notes-hub-export-csv-btn]');
    const mobileBarHiddenOnDesktop = !(await dPage.isVisible('[data-testid=mobile-bottom-bar]'));
    console.log('DESKTOP NOTES:', {
      pickedTicker,
      kpiTotal,
      kpiBuyZone,
      badge,
      csvEnabled,
      mobileBarHiddenOnDesktop,
    });

    if (!csvEnabled) throw new Error('Expected Export CSV button to be enabled');
    if (!mobileBarHiddenOnDesktop) throw new Error('Mobile bottom bar should be hidden on desktop');

    // Open in Study -> verify Thesis sync & Correlation Matrix
    await dPage.locator('button:has-text("Study")').first().click();
    await dPage.waitForSelector('#comparison', { timeout: 25000 });
    await dPage.waitForTimeout(800);
    await dPage.click('#peer-matrix-tab-thesis');
    await dPage.waitForTimeout(900);
    const matrixBody = await dPage.textContent('#peer-matrix-panel-thesis');
    if (!matrixBody || !matrixBody.includes('E2E smoke test compounding thesis.')) {
      throw new Error('Notes edit did not sync into Peer Matrix Thesis & Memo');
    }

    await dPage.click('#peer-matrix-tab-correlation');
    await dPage.waitForTimeout(1200);
    const corrText = await dPage.textContent('#peer-matrix-panel-correlation');
    console.log('DESKTOP STUDY:', { thesisSynced: true, corrLoaded: (corrText || '').length > 40 });
    await dCtx.close();

    // 2. Mobile flow (390x844)
    const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mPage = await mCtx.newPage();
    attach(mPage, 'mobile');
    await mPage.goto(`${BASE_URL}/`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await mPage.waitForSelector('[data-testid=mobile-bottom-bar]', { timeout: 20000 });
    await mPage.waitForTimeout(2000);

    const overflowHome = await mPage.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );

    await mPage.click('[data-testid=mobile-nav-screener]');
    await mPage.waitForSelector('[data-testid=guidance-screener-hub]', { timeout: 15000 });
    const overflowScreener = await mPage.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );

    await mPage.click('[data-testid=mobile-nav-notes]');
    await mPage.waitForSelector('[data-testid=global-notes-hub]', { timeout: 15000 });
    const overflowNotes = await mPage.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );

    await mPage.click('[data-testid=notes-hub-add-stock-btn]');
    await mPage.waitForSelector('[data-testid=notes-hub-stock-picker]', { timeout: 10000 });
    await mPage
      .locator('[data-testid=notes-hub-stock-picker] button:has(span.font-mono)')
      .first()
      .click();
    await mPage.waitForSelector('[data-testid=notes-hub-thesis-textarea]', { timeout: 10000 });
    await mPage.locator('button:has-text("Study")').first().click();
    await mPage.waitForSelector('#comparison', { timeout: 25000 });
    await mPage.waitForTimeout(800);

    const overflowStudy = await mPage.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    await mPage.click('[data-testid=mobile-nav-notes]');
    await mPage.waitForTimeout(800);
    const thesisTabActive = await mPage.getAttribute('#peer-matrix-tab-thesis', 'aria-selected');
    console.log('MOBILE:', {
      overflowHome,
      overflowScreener,
      overflowNotes,
      overflowStudy,
      thesisTabActive,
    });

    if (overflowHome || overflowScreener || overflowNotes || overflowStudy) {
      throw new Error('Detected horizontal overflow on mobile viewport');
    }
    if (thesisTabActive !== 'true') {
      throw new Error('Expected mobile Notes button inside study to select Thesis & Memo tab');
    }

    await mCtx.close();

    console.log('TOTAL ERRORS:', errors.length);
    if (errors.length > 0) {
      console.error(errors.join('\n'));
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
