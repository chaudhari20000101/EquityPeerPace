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

    // Check Screener Fundamentals mode toggle
    await dPage.click('[data-testid=screener-mode-fundamentals]');
    await dPage.waitForSelector('[data-testid=fundamental-screener-view]', { timeout: 10000 });
    await dPage.waitForFunction(
      () => {
        const el = document.querySelector('[data-testid=fund-screener-kpi-total]');
        if (!el) return false;
        const val = Number((el.textContent || '').trim().replace(/,/g, ''));
        return Number.isFinite(val) && val > 0;
      },
      { timeout: 15000 },
    );
    const fundTotalText = (await dPage.textContent('[data-testid=fund-screener-kpi-total]')).trim();
    const fundTotal = Number(fundTotalText.replace(/,/g, ''));
    if (!(fundTotal > 0)) {
      throw new Error(`Expected Fundamental Screener to list cached stocks, got: ${fundTotalText}`);
    }
    await dPage.click('[data-testid=fund-screener-filter-high_roce]');
    await dPage.fill('[data-testid=fund-screener-search]', 'a');
    await dPage.fill('[data-testid=fund-screener-search]', '');
    await dPage.click('[data-testid=fund-screener-filter-all]');

    // Sector dropdown + custom numeric range filters
    const industryOptCount = await dPage.locator('[data-testid=fund-screener-industry] option').count();
    await dPage.click('[data-testid=fund-screener-custom-toggle]');
    await dPage.waitForSelector('[data-testid=fund-screener-custom-panel]', { timeout: 5000 });
    await dPage.fill('[data-testid=fund-screener-min-roce]', '20');
    await dPage.fill('[data-testid=fund-screener-max-pe]', '30');
    await dPage.waitForTimeout(200);
    const filteredRangeText = (await dPage.textContent('[data-testid=fund-screener-range]')).trim();
    const filteredMatch = filteredRangeText.match(/of\s+([\d,]+)/);
    const filteredTotal = filteredMatch ? Number(filteredMatch[1].replace(/,/g, '')) : fundTotal;
    if (!(filteredTotal <= fundTotal)) {
      throw new Error(`Expected custom numeric filter count <= ${fundTotal}, got ${filteredRangeText}`);
    }
    await dPage.click('[data-testid=fund-screener-clear-filters]');
    await dPage.click('[data-testid=fund-screener-custom-toggle]');

    // Intercept peer-list POST so E2E never pollutes the shared DB
    await dPage.route('**/api/peer-lists', async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ peerList: { id: 'e2e-basket' } }),
        });
        return;
      }
      await route.continue();
    });

    // Multi-select checkboxes -> custom basket bar -> inline Save as Peer List
    const rowCheckboxes = dPage.locator('[data-testid^="fund-screener-select-"]:not([data-testid="fund-screener-select-page"]):not([data-testid^="fund-screener-select-mobile-"])');
    await rowCheckboxes.nth(0).check();
    await rowCheckboxes.nth(1).check();
    await dPage.waitForSelector('[data-testid=fund-screener-selection-bar]', { timeout: 10000 });
    const selBarText = (await dPage.textContent('[data-testid=fund-screener-selection-bar]')).trim();
    if (!selBarText.includes('2 selected')) {
      throw new Error(`Expected selection bar to show "2 selected", got: ${selBarText}`);
    }
    await dPage.click('[data-testid=fund-screener-save-basket-btn]');
    await dPage.waitForSelector('[data-testid=fund-screener-basket-name]', { timeout: 10000 });
    await dPage.fill('[data-testid=fund-screener-basket-name]', 'E2E Custom Basket');
    await dPage.click('[data-testid=fund-screener-basket-confirm]');
    await dPage.waitForSelector('[data-testid=fund-screener-saved-banner]', { timeout: 10000 });
    const savedBannerText = (await dPage.textContent('[data-testid=fund-screener-saved-banner]')).trim();
    if (!savedBannerText.includes('E2E Custom Basket')) {
      throw new Error(`Expected saved banner with basket name, got: ${savedBannerText}`);
    }

    const fundRangeText = (await dPage.textContent('[data-testid=fund-screener-range]')).trim();
    console.log('DESKTOP FUNDAMENTAL SCREENER:', {
      fundTotal,
      industryOptCount,
      filteredTotal,
      fundRangeText,
      multiSelectSaved: true,
    });
    await dPage.click('[data-testid=screener-mode-guidance]');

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

    // Intercept guidance PUTs so E2E never pollutes the live shared database
    await dPage.route('**/api/stocks/*/guidance/manual', async (route) => {
      if (route.request().method() === 'PUT') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ ok: true }),
        });
        return;
      }
      await route.continue();
    });

    // Try opening a cached multi-peer starter/public list to verify real multi-peer auto-advance
    await dPage.click('[data-testid=topbar-home-btn]');
    await dPage.waitForSelector('[data-testid=peer-study-launcher]', { timeout: 15000 });
    await dPage.waitForTimeout(800);
    let openListBtn = dPage.locator('[data-testid^="starter-template-"] button:has-text("Open")').first();
    if ((await openListBtn.count()) === 0 && (await dPage.isVisible('[data-testid=tab-public-gallery]'))) {
      await dPage.click('[data-testid=tab-public-gallery]');
      await dPage.waitForTimeout(800);
      openListBtn = dPage.locator('[data-testid=peer-study-launcher] button:has-text("Open")').first();
    }
    const hasMultiPeerStarter = (await openListBtn.count()) > 0;
    if (hasMultiPeerStarter) {
      await openListBtn.click();
    } else {
      await dPage.click('[data-testid=topbar-notes-btn]');
      await dPage.waitForSelector('[data-testid=global-notes-hub]', { timeout: 15000 });
      await dPage.locator('button:has-text("Open Study")').first().click();
    }
    await dPage.waitForSelector('[data-testid=open-llm-prompt-btn]', { timeout: 25000 });

    // Open External LLM Prompt Modal inside study and verify stay-open + auto-advance workflow
    await dPage.click('[data-testid=open-llm-prompt-btn]');
    await dPage.waitForSelector('[data-testid=external-llm-prompt-modal]', { timeout: 10000 });
    const optionTextsBefore = await dPage
      .locator('[data-testid=llm-prompt-stock-select] option')
      .allTextContents();
    const optionValuesBefore = await dPage
      .locator('[data-testid=llm-prompt-stock-select] option')
      .evaluateAll((opts) => opts.map((o) => o.value));
    const unguidedIndices = optionTextsBefore
      .map((txt, idx) => (!txt.includes('(guided)') && !txt.includes('(imported)') ? idx : -1))
      .filter((idx) => idx >= 0);

    // Select the first unguided peer (or first option if all are already guided)
    const targetIdx = unguidedIndices[0] ?? 0;
    const initialTicker = optionValuesBefore[targetIdx];
    await dPage.selectOption('[data-testid=llm-prompt-stock-select]', initialTicker);
    const optionCount = optionValuesBefore.length;
    const progressBefore = (await dPage.textContent('[data-testid=llm-guided-progress]')).trim();

    const samplePayload = JSON.stringify({
      ticker: initialTicker,
      sources: [
        {
          id: 's1',
          sourceType: 'concall',
          title: 'Q3 FY26 Concall',
          date: '2026-02-06',
          url: 'https://www.bseindia.com/xml-data/corpfiling/AttachLive/test.pdf',
        },
      ],
      entries: [
        {
          metric: 'sales',
          period: 'FY27E',
          valueType: 'growth_pct',
          low: 15,
          high: 18,
          asOf: 'Q3 FY26',
          speaker: 'MD',
          src: 's1',
          quote: 'E2E test guidance range.',
        },
      ],
    });
    await dPage.fill('[data-testid=llm-paste-json-textarea]', samplePayload);
    await dPage.waitForSelector('[data-testid=llm-json-preview]', { timeout: 10000 });
    await dPage.click('[data-testid=confirm-llm-import-btn]');

    await dPage.waitForSelector('[data-testid=llm-import-success-banner]', { timeout: 10000 });
    const modalStillOpen = await dPage.isVisible('[data-testid=external-llm-prompt-modal]');
    const afterTicker = await dPage.inputValue('[data-testid=llm-prompt-stock-select]');
    const progressAfter = (await dPage.textContent('[data-testid=llm-guided-progress]')).trim();
    const optionTexts = await dPage
      .locator('[data-testid=llm-prompt-stock-select] option')
      .allTextContents();
    const markedImported = optionTexts.some(
      (t) => t.startsWith(initialTicker) && t.includes('(imported)'),
    );
    const bannerText = (await dPage.textContent('[data-testid=llm-import-success-banner]')).trim();
    const hasBackBtn = await dPage.isVisible('[data-testid=llm-import-back-btn]');
    console.log('DESKTOP LLM MODAL:', {
      hasMultiPeerStarter,
      initialTicker,
      afterTicker,
      optionCount,
      unguidedCountBefore: unguidedIndices.length,
      progressBefore,
      progressAfter,
      modalStillOpen,
      markedImported,
      hasBackBtn,
      hasBanner: bannerText.includes(initialTicker),
    });

    if (!modalStillOpen) throw new Error('Expected LLM prompt modal to stay open after import');
    if (!markedImported) throw new Error(`Expected ${initialTicker} to be marked (imported)`);
    if (unguidedIndices.length >= 2) {
      if (afterTicker === initialTicker) {
        throw new Error(`Expected auto-advance away from ${initialTicker} to next unguided peer`);
      }
      if (!hasBackBtn) {
        throw new Error('Expected Back button when auto-advanced');
      }
    }
    await dPage.click('[data-testid=close-llm-prompt-modal-btn]');

    // Verify timeframe switching & peer visibility toggle transitions in the active study
    await dPage.waitForSelector('[data-testid=chart-pane-stack]', { timeout: 15000 });
    const paneStackClass = (await dPage.getAttribute('[data-testid=chart-pane-stack]', 'class')) || '';
    const hasFadeScaleClasses =
      paneStackClass.includes('transition-[opacity,transform]') &&
      paneStackClass.includes('motion-reduce:transition-none');
    if (!hasFadeScaleClasses) {
      throw new Error(`Expected fade/scale transition classes on chart-pane-stack, got: ${paneStackClass}`);
    }

    const tf1y = dPage.locator('div[aria-label="Chart timeframe"] button:has-text("1Y")');
    const tf3y = dPage.locator('div[aria-label="Chart timeframe"] button:has-text("3Y")');
    const tf5y = dPage.locator('div[aria-label="Chart timeframe"] button:has-text("5Y")');
    await tf1y.click();
    await dPage.waitForTimeout(260);
    const pressed1y = await tf1y.getAttribute('aria-pressed');
    await tf3y.click();
    await dPage.waitForTimeout(260);
    const pressed3y = await tf3y.getAttribute('aria-pressed');
    await tf5y.click();
    await dPage.waitForTimeout(260);
    const pressed5y = await tf5y.getAttribute('aria-pressed');
    if (pressed1y !== 'true' || pressed3y !== 'true' || pressed5y !== 'true') {
      throw new Error(`Timeframe toggle aria-pressed mismatch: 1Y=${pressed1y}, 3Y=${pressed3y}, 5Y=${pressed5y}`);
    }

    // Peer visibility toggle chip (only when 2+ peers are visible in the legend toolbar)
    const legendToggleBtns = dPage.locator('button[title^="Toggle "][title$=" visibility on charts"]');
    const legendBtnCount = await legendToggleBtns.count();
    let peerToggleFlipped = false;
    if (legendBtnCount >= 2) {
      const firstToggle = legendToggleBtns.first();
      const beforePressed = await firstToggle.getAttribute('aria-pressed');
      await firstToggle.click();
      await dPage.waitForTimeout(260);
      const midPressed = await firstToggle.getAttribute('aria-pressed');
      await firstToggle.click();
      await dPage.waitForTimeout(260);
      const afterPressed = await firstToggle.getAttribute('aria-pressed');
      peerToggleFlipped =
        beforePressed === 'true' && midPressed === 'false' && afterPressed === 'true';
      if (!peerToggleFlipped) {
        throw new Error(
          `Expected peer visibility toggle to flip aria-pressed true->false->true, got ${beforePressed}->${midPressed}->${afterPressed}`,
        );
      }
    }
    console.log('DESKTOP CHART TRANSITIONS:', {
      hasFadeScaleClasses,
      timeframeCycleOk: true,
      legendBtnCount,
      peerToggleFlipped,
    });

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
    await mPage.click('[data-testid=screener-mode-fundamentals]');
    await mPage.waitForSelector('[data-testid=fundamental-screener-view]', { timeout: 10000 });
    await mPage.click('[data-testid=fund-screener-custom-toggle]');
    await mPage.waitForSelector('[data-testid=fund-screener-custom-panel]', { timeout: 5000 });
    const mobileCheckbox = mPage.locator('[data-testid^="fund-screener-select-mobile-"]').first();
    if ((await mobileCheckbox.count()) > 0) {
      await mobileCheckbox.check();
      await mPage.waitForSelector('[data-testid=fund-screener-selection-bar]', { timeout: 10000 });
    }
    const overflowScreenerFund = await mPage.evaluate(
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
      overflowScreenerFund,
      overflowNotes,
      overflowStudy,
      thesisTabActive,
    });

    if (
      overflowHome ||
      overflowScreener ||
      overflowScreenerFund ||
      overflowNotes ||
      overflowStudy
    ) {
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
