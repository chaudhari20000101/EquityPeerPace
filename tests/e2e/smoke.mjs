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
    const dCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    const dPage = await dCtx.newPage();
    attach(dPage, 'desktop');
    await dPage.goto(`${BASE_URL}/`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await dPage.waitForSelector('[data-testid=topbar-screener-btn]', { timeout: 20000 });
    await dPage.waitForSelector('[data-testid=topbar-notes-btn]', { timeout: 20000 });
    await dPage.waitForTimeout(2500);

    // v3.4: Keyboard Shortcuts Help Modal via topbar button, footer button, and '?' key
    await dPage.click('[data-testid=topbar-shortcuts-btn]');
    await dPage.waitForSelector('[data-testid=keyboard-shortcuts-modal]', { timeout: 5000 });
    const scRole = await dPage.getAttribute('[data-testid=keyboard-shortcuts-modal]', 'role');
    const scModal = await dPage.getAttribute('[data-testid=keyboard-shortcuts-modal]', 'aria-modal');
    if (scRole !== 'dialog' || scModal !== 'true') {
      throw new Error(`Shortcuts modal a11y mismatch: role=${scRole}, aria-modal=${scModal}`);
    }
    await dPage.keyboard.press('Escape');
    await dPage.waitForSelector('[data-testid=keyboard-shortcuts-modal]', {
      state: 'detached',
      timeout: 5000,
    });
    await dPage.click('[data-testid=footer-shortcuts-btn]');
    await dPage.waitForSelector('[data-testid=keyboard-shortcuts-modal]', { timeout: 5000 });
    await dPage.click('[data-testid=close-shortcuts-modal-btn]');
    await dPage.waitForSelector('[data-testid=keyboard-shortcuts-modal]', {
      state: 'detached',
      timeout: 5000,
    });
    await dPage.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    });
    await dPage.keyboard.press('?');
    await dPage.waitForSelector('[data-testid=keyboard-shortcuts-modal]', { timeout: 5000 });
    await dPage.keyboard.press('Escape');
    await dPage.waitForSelector('[data-testid=keyboard-shortcuts-modal]', {
      state: 'detached',
      timeout: 5000,
    });
    console.log('DESKTOP SHORTCUTS MODAL:', { topbarBtn: true, footerBtn: true, keyToggle: true });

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
    const ariaSortHeaderCount = await dPage
      .locator('[data-testid=fundamental-screener-view] th[aria-sort]')
      .count();
    if (ariaSortHeaderCount < 1) {
      throw new Error('Expected Fundamental Screener table headers to expose aria-sort');
    }
    console.log('DESKTOP FUNDAMENTAL SCREENER:', {
      fundTotal,
      industryOptCount,
      filteredTotal,
      fundRangeText,
      ariaSortHeaderCount,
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
    const notesSyncLive = await dPage.getAttribute('[data-testid=notes-hub-sync-status]', 'aria-live');
    const notesFilterPressed = await dPage.getAttribute(
      '[data-testid=notes-hub-filter-all]',
      'aria-pressed',
    );
    if (notesSyncLive !== 'polite' || notesFilterPressed !== 'true') {
      throw new Error(
        `Notes Hub a11y mismatch: aria-live=${notesSyncLive}, filter-all aria-pressed=${notesFilterPressed}`,
      );
    }
    console.log('DESKTOP NOTES:', {
      pickedTicker,
      kpiTotal,
      kpiBuyZone,
      badge,
      csvEnabled,
      mobileBarHiddenOnDesktop,
      notesSyncLive,
      notesFilterPressed,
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

    // v3.4: Roving tablist ArrowRight keyboard navigation on Peer Matrix tabs
    await dPage.focus('#peer-matrix-tab-correlation');
    await dPage.keyboard.press('ArrowRight');
    await dPage.waitForTimeout(250);
    const focusedTabAfterArrow = await dPage.evaluate(() => document.activeElement?.id || '');
    console.log('DESKTOP STUDY:', {
      thesisSynced: true,
      corrLoaded: (corrText || '').length > 40,
      focusedTabAfterArrow,
    });
    if (!focusedTabAfterArrow.startsWith('peer-matrix-tab-') || focusedTabAfterArrow === 'peer-matrix-tab-correlation') {
      throw new Error(`Expected ArrowRight to move focus to next Peer Matrix tab, got: ${focusedTabAfterArrow}`);
    }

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

    // v3.5: Quick-Open Recent Studies strip persists opened study on Home launcher
    await dPage.waitForSelector('[data-testid=recent-studies-strip]', { timeout: 10000 });
    const recentCountBefore = await dPage.locator('[data-testid^="recent-study-open-"]').count();
    if (recentCountBefore < 1) {
      throw new Error(`Expected at least 1 recent study card on Home launcher, got ${recentCountBefore}`);
    }
    console.log('DESKTOP RECENT STUDIES:', { recentCountBefore });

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
      await dPage.click('[data-testid=recent-study-open-0]');
    }
    await dPage.waitForSelector('[data-testid=open-llm-prompt-btn]', { timeout: 25000 });

    // Verify Guidance overview toggle aria-pressed state
    const guidanceCardsPressed = await dPage.getAttribute(
      '[data-testid=guidance-view-cards-btn]',
      'aria-pressed',
    );
    const guidanceScorecardPressed = await dPage.getAttribute(
      '[data-testid=guidance-view-scorecard-btn]',
      'aria-pressed',
    );
    if (guidanceCardsPressed !== 'true' || guidanceScorecardPressed !== 'false') {
      throw new Error(
        `Guidance view toggle aria-pressed mismatch: cards=${guidanceCardsPressed}, scorecard=${guidanceScorecardPressed}`,
      );
    }

    // Open External LLM Prompt Modal inside study and verify stay-open + auto-advance workflow
    await dPage.click('[data-testid=open-llm-prompt-btn]');
    await dPage.waitForSelector('[data-testid=external-llm-prompt-modal]', { timeout: 10000 });
    const modalRole = await dPage.getAttribute('[data-testid=external-llm-prompt-modal]', 'role');
    const modalAriaModal = await dPage.getAttribute(
      '[data-testid=external-llm-prompt-modal]',
      'aria-modal',
    );
    const progressLive = await dPage.getAttribute('[data-testid=llm-guided-progress]', 'aria-live');
    if (modalRole !== 'dialog' || modalAriaModal !== 'true' || progressLive !== 'polite') {
      throw new Error(
        `LLM modal a11y mismatch: role=${modalRole}, aria-modal=${modalAriaModal}, progress aria-live=${progressLive}`,
      );
    }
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
    await dPage.keyboard.press('Escape');
    await dPage.waitForSelector('[data-testid=external-llm-prompt-modal]', {
      state: 'detached',
      timeout: 5000,
    });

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

    // v4.3: Roving ArrowLeft/ArrowRight keyboard navigation on Chart timeframe
    await tf5y.focus();
    await dPage.keyboard.press('ArrowLeft');
    await dPage.waitForTimeout(200);
    const arrow3y = await tf3y.getAttribute('aria-pressed');
    await dPage.keyboard.press('ArrowRight');
    await dPage.waitForTimeout(200);
    const arrow5y = await tf5y.getAttribute('aria-pressed');
    if (arrow3y !== 'true' || arrow5y !== 'true') {
      throw new Error(`Timeframe arrow navigation mismatch: left->3Y=${arrow3y}, right->5Y=${arrow5y}`);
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

    // Verify Financial Statements table Std / Compact density toggle
    await dPage.waitForSelector('[data-testid=screener-density-toggle]', { timeout: 15000 });
    await dPage.click('[data-testid=screener-density-compact-btn]');
    await dPage.waitForSelector('table[data-density="compact"]', { timeout: 5000 });
    const compactPressed = await dPage.getAttribute(
      '[data-testid=screener-density-compact-btn]',
      'aria-pressed',
    );
    await dPage.click('[data-testid=screener-density-comfortable-btn]');
    await dPage.waitForSelector('table[data-density="comfortable"]', { timeout: 5000 });
    const stdPressed = await dPage.getAttribute(
      '[data-testid=screener-density-comfortable-btn]',
      'aria-pressed',
    );
    console.log('DESKTOP STATEMENT DENSITY:', { compactPressed, stdPressed });
    if (compactPressed !== 'true' || stdPressed !== 'true') {
      throw new Error(
        `Statement density toggle aria-pressed mismatch: compact=${compactPressed}, std=${stdPressed}`,
      );
    }

    // v3.6: Side-by-side 3Y & 5Y EPS CAGR Comparison Pane
    await dPage.waitForSelector('[data-testid=eps-cagr-comparison-pane]', { timeout: 15000 });
    const med3yText = (await dPage.textContent('[data-testid=eps-cagr-median-3y]') || '').trim();
    const med5yText = (await dPage.textContent('[data-testid=eps-cagr-median-5y]') || '').trim();
    const jumpCagrVisible = await dPage.isVisible('[data-testid=jump-eps-cagr-btn]');
    await dPage.click('[data-testid=eps-cagr-sort-cagr5y_desc]');
    const sort5yPressed = await dPage.getAttribute(
      '[data-testid=eps-cagr-sort-cagr5y_desc]',
      'aria-pressed',
    );
    console.log('DESKTOP EPS CAGR PANE:', {
      med3yText,
      med5yText,
      jumpCagrVisible,
      sort5yPressed,
    });
    if (!jumpCagrVisible || sort5yPressed !== 'true' || !med3yText.includes('Med 3Y:') || !med5yText.includes('Med 5Y:')) {
      throw new Error(
        `EPS CAGR pane check failed: jump=${jumpCagrVisible}, sort5yPressed=${sort5yPressed}, med3y=${med3yText}, med5y=${med5yText}`,
      );
    }

    // v3.7: Side-by-side 3Y & 5Y Revenue / PAT CAGR Comparison Pane
    await dPage.waitForSelector('[data-testid=rev-pat-cagr-comparison-pane]', { timeout: 15000 });
    const rpMed3y = (await dPage.textContent('[data-testid=rev-pat-cagr-median-3y]') || '').trim();
    const rpMed5y = (await dPage.textContent('[data-testid=rev-pat-cagr-median-5y]') || '').trim();
    const jumpRpVisible = await dPage.isVisible('[data-testid=jump-rev-pat-cagr-btn]');
    await dPage.click('[data-testid=rev-pat-cagr-metric-pat]');
    const patPressed = await dPage.getAttribute(
      '[data-testid=rev-pat-cagr-metric-pat]',
      'aria-pressed',
    );
    await dPage.click('[data-testid=rev-pat-cagr-sort-cagr5y_desc]');
    const rpSort5yPressed = await dPage.getAttribute(
      '[data-testid=rev-pat-cagr-sort-cagr5y_desc]',
      'aria-pressed',
    );
    console.log('DESKTOP REV/PAT CAGR PANE:', {
      rpMed3y,
      rpMed5y,
      jumpRpVisible,
      patPressed,
      rpSort5yPressed,
    });
    if (
      !jumpRpVisible ||
      patPressed !== 'true' ||
      rpSort5yPressed !== 'true' ||
      !rpMed3y.includes('Med 3Y:') ||
      !rpMed5y.includes('Med 5Y:')
    ) {
      throw new Error(
        `Rev/PAT CAGR pane check failed: jump=${jumpRpVisible}, patPressed=${patPressed}, sort5y=${rpSort5yPressed}, med3y=${rpMed3y}, med5y=${rpMed5y}`,
      );
    }

    // v4.0: Shareholding Pattern Promoter & FII/DII Trend Pane
    await dPage.waitForSelector('[data-testid=shareholding-trend-pane]', { timeout: 15000 });
    const jumpShareholdingVisible = await dPage.isVisible('[data-testid=jump-shareholding-btn]');
    await dPage.click('[data-testid=shareholding-mode-composition]');
    const compPressed = await dPage.getAttribute(
      '[data-testid=shareholding-mode-composition]',
      'aria-pressed',
    );
    await dPage.click('[data-testid=shareholding-mode-trend]');
    const trendPressed = await dPage.getAttribute(
      '[data-testid=shareholding-mode-trend]',
      'aria-pressed',
    );
    await dPage.click('[data-testid=shareholding-cat-fii]');
    const fiiPressed = await dPage.getAttribute(
      '[data-testid=shareholding-cat-fii]',
      'aria-pressed',
    );
    console.log('DESKTOP SHAREHOLDING PANE:', {
      jumpShareholdingVisible,
      compPressed,
      trendPressed,
      fiiPressed,
    });
    if (compPressed !== 'true' || trendPressed !== 'true' || fiiPressed !== 'true') {
      throw new Error(
        `Shareholding trend pane check failed: comp=${compPressed}, trend=${trendPressed}, fii=${fiiPressed}`,
      );
    }

    // v3.8: Valuation Percentile Strip inside Peer Matrix header (only renders when >= 2 peers)
    if (legendBtnCount >= 2) {
      await dPage.waitForSelector('[data-testid=valuation-percentile-strip]', { timeout: 10000 });
      const pctFocal = (
        (await dPage.textContent('[data-testid=valuation-percentile-focal-ticker]')) || ''
      ).trim();
      const pctChipCount = await dPage.locator('[data-testid^="val-pct-chip-"]').count();
      if (pctChipCount < 1) {
        throw new Error('Expected at least 1 valuation percentile chip inside Peer Matrix header');
      }
      if (await dPage.isVisible('[data-testid=val-pct-chip-stockPE]')) {
        await dPage.click('[data-testid=val-pct-chip-stockPE]');
        await dPage.waitForSelector('[data-testid=relative-valuation-panel]', { timeout: 15000 });
        const relSelected = await dPage.getAttribute('#peer-matrix-tab-relative', 'aria-selected');
        if (relSelected !== 'true') {
          throw new Error(
            `Expected clicking P/E percentile chip to select Relative Ratio tab, got aria-selected=${relSelected}`,
          );
        }
        const peMetricPressed = await dPage.getAttribute(
          '[data-testid=rel-val-metric-val_q_pe]',
          'aria-pressed',
        );
        if (peMetricPressed !== 'true') {
          throw new Error(
            `Expected Relative Ratio P/E metric toggle aria-pressed=true, got ${peMetricPressed}`,
          );
        }
      }
      console.log('DESKTOP PERCENTILE STRIP:', { pctFocal, pctChipCount });
    }

    // v3.4: Section jump shortcuts (1-4) inside active study
    await dPage.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    });
    await dPage.keyboard.press('2');
    await dPage.waitForTimeout(200);
    await dPage.keyboard.press('1');
    await dPage.waitForTimeout(200);

    // v4.1 (TC-33): ROE & ROCE multi-year trend comparison pane
    await dPage.waitForSelector('[data-testid=jump-capital-return-btn]', { timeout: 10000 });
    await dPage.click('[data-testid=jump-capital-return-btn]');
    await dPage.waitForSelector('[data-testid=capital-return-trend-pane]', { timeout: 15000 });
    const hasRoceMedian = await dPage.locator('[data-testid=capital-return-median-roce]').count();
    const hasRoeMedian = await dPage.locator('[data-testid=capital-return-median-roe]').count();
    await dPage.click('[data-testid=capital-return-mode-compare]');
    const comparePressed = await dPage.getAttribute(
      '[data-testid=capital-return-mode-compare]',
      'aria-pressed',
    );
    if (comparePressed !== 'true') {
      throw new Error(`Expected capital-return-mode-compare aria-pressed=true, got ${comparePressed}`);
    }
    await dPage.click('[data-testid=capital-return-mode-trend]');
    await dPage.click('[data-testid=capital-return-metric-roe]');
    const roePressed = await dPage.getAttribute(
      '[data-testid=capital-return-metric-roe]',
      'aria-pressed',
    );
    if (roePressed !== 'true') {
      throw new Error(`Expected capital-return-metric-roe aria-pressed=true, got ${roePressed}`);
    }
    console.log('DESKTOP CAPITAL RETURN PANE (TC-33):', {
      hasRoceMedian,
      hasRoeMedian,
      comparePressed,
      roePressed,
    });

    // v4.2 (TC-34): Accessible chart region + Peer Radar mode toggle aria-pressed
    const chartRegionRole = await dPage.getAttribute('[data-testid=pane-chart-surface-0]', 'role');
    const chartRegionLabel = await dPage.getAttribute(
      '[data-testid=pane-chart-surface-0]',
      'aria-label',
    );
    if (chartRegionRole !== 'region' || !chartRegionLabel) {
      throw new Error(
        `Chart surface a11y mismatch: role=${chartRegionRole}, aria-label=${chartRegionLabel}`,
      );
    }
    let radarAllPressed = null;
    let radarFocalPressed = null;
    if (legendBtnCount >= 2) {
      if (await dPage.isVisible('#peer-matrix-tab-metrics')) {
        await dPage.click('#peer-matrix-tab-metrics');
      }
      await dPage.waitForSelector('[data-testid=peer-radar-panel]', { timeout: 10000 });
      await dPage.click('[data-testid=radar-mode-all-peers]');
      radarAllPressed = await dPage.getAttribute(
        '[data-testid=radar-mode-all-peers]',
        'aria-pressed',
      );
      await dPage.click('[data-testid=radar-mode-focal-vs-avg]');
      radarFocalPressed = await dPage.getAttribute(
        '[data-testid=radar-mode-focal-vs-avg]',
        'aria-pressed',
      );
      if (radarAllPressed !== 'true' || radarFocalPressed !== 'true') {
        throw new Error(
          `Radar mode aria-pressed mismatch: all=${radarAllPressed}, focal=${radarFocalPressed}`,
        );
      }
    }
    console.log('DESKTOP CHART A11Y & RADAR (TC-34):', {
      chartRegionRole,
      chartRegionLabel,
      radarAllPressed,
      radarFocalPressed,
    });

    // TC-35: Multi-Axis Peer Radar Matrix tab (Grid, 7 Sub-Metrics, Overlay, Custom Weights, PDF button)
    let radarMatrixCards = 0;
    let radarMatrixOverlayOk = false;
    let radarWeightsOk = false;
    if (await dPage.isVisible('#peer-matrix-tab-radar-matrix')) {
      await dPage.click('#peer-matrix-tab-radar-matrix');
      await dPage.waitForSelector('[data-testid=radar-matrix-grid]', { timeout: 10000 });
      await dPage.waitForSelector('[data-testid=radar-matrix-table-card]', { timeout: 10000 });
      await dPage.waitForSelector('[data-testid=radar-matrix-weights-bar]', { timeout: 10000 });
      await dPage.waitForSelector('[data-testid=export-radar-matrix-pdf-btn]', { timeout: 10000 });
      radarMatrixCards = await dPage.locator('[data-testid^=radar-matrix-card-]').count();
      if (radarMatrixCards < 1) {
        throw new Error('Expected at least 1 radar matrix card in Side-by-Side Grid');
      }

      await dPage.click('[data-testid=radar-weight-preset-value_bias]');
      const weightSummary = await dPage.textContent('[data-testid=radar-matrix-weight-summary]');
      await dPage.click('[data-testid=radar-weight-sliders-toggle]');
      const slidersVisible = await dPage.isVisible('[data-testid=radar-weight-sliders-panel]');
      await dPage.click('[data-testid=radar-weight-reset-btn]');
      const resetSummary = await dPage.textContent('[data-testid=radar-matrix-weight-summary]');
      radarWeightsOk =
        Boolean(weightSummary?.includes('Val 45%')) &&
        slidersVisible &&
        Boolean(resetSummary?.includes('Val 25%'));
      if (!radarWeightsOk) {
        throw new Error(`Expected custom weight presets & reset to update weights: ${weightSummary} -> ${resetSummary}`);
      }

      await dPage.click('[data-testid=radar-matrix-granularity-sub]');
      await dPage.click('[data-testid=radar-matrix-layout-overlay]');
      await dPage.waitForSelector('[data-testid=radar-matrix-overlay-panel]', { timeout: 10000 });
      const subPressed = await dPage.getAttribute(
        '[data-testid=radar-matrix-granularity-sub]',
        'aria-pressed',
      );
      const overlayPressed = await dPage.getAttribute(
        '[data-testid=radar-matrix-layout-overlay]',
        'aria-pressed',
      );
      radarMatrixOverlayOk = subPressed === 'true' && overlayPressed === 'true';
      if (!radarMatrixOverlayOk) {
        throw new Error(
          `Expected 7 Sub-Metrics & Overlay toggles active: sub=${subPressed}, overlay=${overlayPressed}`,
        );
      }

      // v5.1: Verify custom Radar Matrix weights persist across page reload via localStorage
      await dPage.click('[data-testid=radar-weight-preset-quality_moat]');
      const savedStorageRaw = await dPage.evaluate(() =>
        window.localStorage.getItem('equitypeerpace.radarWeights.v1'),
      );
      if (!savedStorageRaw || !savedStorageRaw.includes('"capital_return":40')) {
        throw new Error(`Expected radarWeights persisted to localStorage, got: ${savedStorageRaw}`);
      }
      await dPage.reload({ waitUntil: 'domcontentloaded', timeout: 30000 });
      await dPage.waitForSelector('[data-testid=peer-study-launcher], #peer-matrix-tab-radar-matrix', {
        timeout: 25000,
      });
      if (!(await dPage.isVisible('#peer-matrix-tab-radar-matrix'))) {
        if (await dPage.isVisible('[data-testid=recent-study-open-0]')) {
          await dPage.click('[data-testid=recent-study-open-0]');
        } else {
          const starterOpen = dPage
            .locator('[data-testid^="starter-template-"] button:has-text("Open")')
            .first();
          await starterOpen.waitFor({ state: 'visible', timeout: 10000 });
          await starterOpen.click();
        }
      }
      await dPage.waitForSelector('#peer-matrix-tab-radar-matrix', { timeout: 25000 });
      await dPage.click('#peer-matrix-tab-radar-matrix');
      await dPage.waitForSelector('[data-testid=radar-matrix-weight-summary]', { timeout: 10000 });
      const reloadedSummary = await dPage.textContent('[data-testid=radar-matrix-weight-summary]');
      if (!reloadedSummary?.includes('RoCE 40%')) {
        throw new Error(`Expected RoCE 40% radar weight to persist across reload, got: ${reloadedSummary}`);
      }
      await dPage.click('[data-testid=radar-weight-reset-btn]');
    }
    console.log('DESKTOP RADAR MATRIX (TC-35):', {
      radarMatrixCards,
      radarWeightsOk,
      radarWeightsReloadOk: true,
      radarMatrixOverlayOk,
    });

    // TC-36: Shareable URL Deep Links + Copy Link + Return Home clearing URL params
    const syncedSearch = new URL(dPage.url()).search;
    if (!syncedSearch.includes('tickers=') || !syncedSearch.includes('tab=radar_matrix')) {
      throw new Error(`Expected live URL search sync with tickers & tab=radar_matrix, got: ${syncedSearch}`);
    }
    await dPage.waitForSelector('[data-testid=copy-study-link-btn]', { timeout: 10000 });
    await dPage.click('[data-testid=copy-study-link-btn]');
    await dPage.waitForFunction(
      () => document.querySelector('[data-testid=copy-study-link-btn]')?.textContent?.includes('Copied'),
      { timeout: 5000 },
    );

    const parsedSynced = new URLSearchParams(syncedSearch);
    const activeTickersList = (parsedSynced.get('tickers') || '').split(',').filter(Boolean);
    const secondaryFocal = activeTickersList[1] || activeTickersList[0];
    const deepLinkTarget = `${BASE_URL}/?tickers=${encodeURIComponent(activeTickersList.join(',')).replace(/%2C/g, ',')}&tab=radar_matrix${secondaryFocal && secondaryFocal !== activeTickersList[0] ? `&focal=${encodeURIComponent(secondaryFocal)}` : ''}`;

    const deepPage = await dCtx.newPage();
    attach(deepPage, 'desktop-deeplink');
    await deepPage.goto(deepLinkTarget, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await deepPage.waitForSelector('[data-testid=radar-matrix-grid]', { timeout: 25000 });
    const deepRadarSelected = await deepPage.getAttribute('#peer-matrix-tab-radar-matrix', 'aria-selected');
    const launcherVisibleAfterDeepLink = await deepPage.isVisible('[data-testid=peer-study-launcher]');
    const deepFocalText = (
      await deepPage.textContent('[data-testid=valuation-percentile-focal-ticker]')
    )?.trim();
    if (deepRadarSelected !== 'true' || launcherVisibleAfterDeepLink) {
      throw new Error(
        `Deep link failed to restore radar_matrix study: selected=${deepRadarSelected}, launcherVisible=${launcherVisibleAfterDeepLink}`,
      );
    }
    if (secondaryFocal && deepFocalText !== secondaryFocal) {
      throw new Error(`Expected deep link focal=${secondaryFocal}, got ${deepFocalText}`);
    }

    await deepPage.click('[data-testid=topbar-home-btn]');
    await deepPage.waitForSelector('[data-testid=peer-study-launcher]', { timeout: 10000 });
    const clearedSearch = new URL(deepPage.url()).search;
    if (clearedSearch !== '') {
      throw new Error(`Expected returning Home to clear URL query params, got: ${clearedSearch}`);
    }

    await deepPage.goto(`${BASE_URL}/?view=notes`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await deepPage.waitForSelector('[data-testid=global-notes-hub]', { timeout: 20000 });

    // TC-37: v5.3 URL tf/fair/lag persistence, Screener/Notes/Directory upgrades, & 8-tab HTML Snapshot
    const v53Tickers = activeTickersList.join(',');
    await deepPage.goto(
      `${BASE_URL}/?tickers=${encodeURIComponent(v53Tickers).replace(/%2C/g, ',')}&tf=1y&fair=0&lag=0`,
      { waitUntil: 'domcontentloaded', timeout: 30000 },
    );
    await deepPage.waitForSelector('#comparison', { timeout: 25000 });
    await deepPage.waitForTimeout(1500);

    const deep1yPressed = await deepPage
      .locator('div[aria-label="Chart timeframe"] button:has-text("1Y")')
      .getAttribute('aria-pressed');
    const deepLagChecked = await deepPage
      .locator('button[role="switch"]:has-text("Reporting Lag")')
      .getAttribute('aria-checked');
    const deepFairChecked =
      activeTickersList.length >= 2
        ? await deepPage
            .locator('button[role="switch"]:has-text("Fair Comparison")')
            .getAttribute('aria-checked')
        : '0';
    if (
      deep1yPressed !== 'true' ||
      deepLagChecked !== 'false' ||
      (activeTickersList.length >= 2 && deepFairChecked !== 'false')
    ) {
      throw new Error(
        `URL tf/fair/lag mismatch after bootstrap: 1Y=${deep1yPressed}, lag=${deepLagChecked}, fair=${deepFairChecked}`,
      );
    }

    await deepPage.locator('div[aria-label="Chart timeframe"] button:has-text("3Y")').click();
    await deepPage.waitForTimeout(200);
    const updatedSearchAfter3y = new URL(deepPage.url()).search;
    if (updatedSearchAfter3y.includes('tf=1y') || !updatedSearchAfter3y.includes('lag=0')) {
      throw new Error(`Expected toggling 3Y to clear tf=1y and retain lag=0, got: ${updatedSearchAfter3y}`);
    }

    // Export standalone interactive HTML snapshot & verify all 8 matrix tabs work with 0 errors
    const [dl] = await Promise.all([
      deepPage.waitForEvent('download', { timeout: 15000 }),
      deepPage.click('[data-testid=share-html-snapshot-btn]'),
    ]);
    const dlPath = await dl.path();
    const snapHtml = dlPath ? fs.readFileSync(dlPath, 'utf8') : '';
    if (!snapHtml.includes('snap-matrix-tabs')) {
      throw new Error('Downloaded HTML snapshot missing snap-matrix-tabs');
    }
    const snapPage = await dCtx.newPage();
    attach(snapPage, 'snapshot-html');
    await snapPage.setContent(snapHtml, { waitUntil: 'domcontentloaded' });
    await snapPage.waitForSelector('[data-testid=snap-matrix-tabs]', { timeout: 10000 });
    const snapTabs = [
      ['metrics', '#snap-matrix-panel-metrics'],
      ['radar_matrix', '#snap-radar-matrix-panel'],
      ['scatter', '#snap-scatter-panel'],
      ['scenarios', '#snap-scenarios-panel'],
      ['relative', '#snap-relative-panel'],
      ['cash_wc', '#snap-cash-wc-panel'],
      ['thesis', '#snap-thesis-panel'],
      ['correlation', '#snap-correlation-panel'],
    ];
    for (const [tabId, panelSel] of snapTabs) {
      await snapPage.click(`#snap-tab-${tabId}`);
      const sel = await snapPage.getAttribute(`#snap-tab-${tabId}`, 'aria-selected');
      const vis = await snapPage.isVisible(panelSel);
      if (sel !== 'true' || !vis) {
        throw new Error(`Snapshot tab ${tabId} failed: aria-selected=${sel}, visible=${vis}`);
      }
    }
    // v5.4: Verify snapshot dark mode toggle & print CSS
    await snapPage.waitForSelector('[data-testid=snap-theme-toggle]', { timeout: 5000 });
    await snapPage.click('[data-testid=snap-theme-toggle]');
    const snapThemeAfterClick = await snapPage.evaluate(() =>
      document.documentElement.getAttribute('data-theme'),
    );
    await snapPage.click('[data-testid=snap-theme-toggle]');
    const snapThemeRestored = await snapPage.evaluate(() =>
      document.documentElement.getAttribute('data-theme'),
    );
    if (snapThemeAfterClick === snapThemeRestored || !snapHtml.includes('@media print')) {
      throw new Error(
        `Snapshot dark mode/print check failed: clicked=${snapThemeAfterClick}, restored=${snapThemeRestored}`,
      );
    }
    await snapPage.close();

    // Verify Screener (?view=screener&screener=fundamentals), v5.4 ratios/ranges, CSV buttons, Notes tags/quick-edit & Directory CSV
    await deepPage.goto(`${BASE_URL}/?view=screener&screener=fundamentals`, {
      waitUntil: 'domcontentloaded',
      timeout: 30000,
    });
    await deepPage.waitForSelector('[data-testid=fundamental-screener-view]', { timeout: 20000 });
    const hasFundCsv = await deepPage.isVisible('[data-testid=fundamental-screener-export-csv-btn]');
    const screenerHeaderText = await deepPage
      .locator('[data-testid=fund-screener-table] thead')
      .textContent();
    if (
      !screenerHeaderText?.includes('EV/EBITDA') ||
      !screenerHeaderText?.includes('OPM') ||
      !screenerHeaderText?.includes('3Y Rev') ||
      !screenerHeaderText?.includes('3Y PAT') ||
      !screenerHeaderText?.includes('Div Yld')
    ) {
      throw new Error(`Missing v5.4 Screener ratio columns in header: ${screenerHeaderText}`);
    }
    await deepPage.click('[data-testid=fund-screener-custom-toggle]');
    const hasNewRanges =
      (await deepPage.isVisible('[data-testid=fund-screener-min-opm]')) &&
      (await deepPage.isVisible('[data-testid=fund-screener-max-ev-ebitda]')) &&
      (await deepPage.isVisible('[data-testid=fund-screener-min-div-yield]')) &&
      (await deepPage.isVisible('[data-testid=fund-screener-min-sales-cagr]'));
    if (!hasNewRanges) {
      throw new Error('Missing v5.4 extended range inputs in Fundamental Screener');
    }
    await deepPage.click('[data-testid=screener-mode-guidance]');
    await deepPage.waitForSelector('[data-testid=guidance-screener-export-csv-btn]', { timeout: 10000 });
    const hasGuidOpenVisible = await deepPage.isVisible('[data-testid=guidance-screener-open-visible-btn]');

    // v5.5 Screener strategy presets + zero-match inline tips check
    await deepPage.goto(`${BASE_URL}/?view=screener&screener=fundamentals`, {
      waitUntil: 'domcontentloaded',
      timeout: 30000,
    });
    await deepPage.waitForSelector('[data-testid=fund-screener-preset-value]', { timeout: 15000 });
    await deepPage.click('[data-testid=fund-screener-preset-value]');
    await deepPage.waitForTimeout(200);
    const valuePresetPressed = await deepPage.getAttribute(
      '[data-testid=fund-screener-preset-value]',
      'aria-pressed',
    );
    await deepPage.click('[data-testid=fund-screener-preset-growth]');
    await deepPage.waitForTimeout(150);
    await deepPage.fill('[data-testid=fund-screener-min-opm]', '99');
    await deepPage.waitForSelector('[data-testid=fund-screener-zero-tips]', { timeout: 5000 });
    const hasZeroTips = await deepPage.isVisible('[data-testid=fund-screener-zero-tips]');
    await deepPage.click('[data-testid=fund-screener-tip-remove-range-minOpm]');
    await deepPage.waitForTimeout(150);
    await deepPage.click('[data-testid=fund-screener-clear-filters]');
    await deepPage.waitForTimeout(150);

    await deepPage.goto(`${BASE_URL}/?view=notes`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await deepPage.waitForSelector('[data-testid=notes-hub-open-visible-btn]', { timeout: 15000 });
    const hasNotesOpenVisible = await deepPage.isVisible('[data-testid=notes-hub-open-visible-btn]');

    // v5.4/v5.5 Notes Hub tags & bulk bar smoke check
    let notesTagsOk = false;
    let notesBulkOk = false;
    if (await deepPage.isVisible('[data-testid=notes-hub-tag-suggest-compounder]')) {
      await deepPage.click('[data-testid=notes-hub-tag-suggest-compounder]');
      await deepPage.waitForSelector('[data-testid=notes-hub-tag-filter-compounder]', { timeout: 5000 });
      await deepPage.click('[data-testid=notes-hub-tag-filter-compounder]');
      await deepPage.waitForTimeout(150);
      await deepPage.click('[data-testid=notes-hub-tag-filter-all]');
      notesTagsOk = true;
    }
    if (await deepPage.isVisible('[data-testid=notes-hub-select-all]')) {
      await deepPage.check('[data-testid=notes-hub-select-all]');
      await deepPage.waitForSelector('[data-testid=notes-hub-bulk-bar]', { timeout: 5000 });
      await deepPage.fill('[data-testid=notes-hub-bulk-tag-input]', 'BulkTest');
      await deepPage.click('[data-testid=notes-hub-bulk-add-tag-btn]');
      await deepPage.waitForSelector('[data-testid=notes-hub-bulk-feedback]', { timeout: 5000 });
      await deepPage.selectOption('[data-testid=notes-hub-bulk-conviction]', 'High');
      await deepPage.waitForTimeout(100);
      await deepPage.selectOption('[data-testid=notes-hub-bulk-remove-tag]', 'BulkTest');
      await deepPage.waitForTimeout(100);
      await deepPage.uncheck('[data-testid=notes-hub-select-all]');
      notesBulkOk = true;
    }

    await deepPage.click('[data-testid=topbar-home-btn]');
    await deepPage.waitForSelector('[data-testid=peer-study-launcher]', { timeout: 15000 });
    if (await deepPage.isVisible('[data-testid=tab-public-gallery]')) {
      await deepPage.click('[data-testid=tab-public-gallery]');
      await deepPage.waitForTimeout(400);
    }
    const hasDirCsv = await deepPage.isVisible('[data-testid=directory-export-csv-btn]');
    if (!hasFundCsv || !hasGuidOpenVisible || !hasNotesOpenVisible) {
      throw new Error(
        `Missing v5.3/v5.4/v5.5 screener/notes actions: fundCsv=${hasFundCsv}, guidOpen=${hasGuidOpenVisible}, notesOpen=${hasNotesOpenVisible}`,
      );
    }
    await deepPage.close();

    console.log('DESKTOP URL DEEP LINKS (TC-36..TC-39):', {
      syncedSearch,
      deepRadarSelected,
      deepFocalText,
      clearedSearch,
      viewNotesRestored: true,
      urlTogglesPersisted: true,
      snapshotAll8TabsOk: true,
      snapshotThemeToggleOk: true,
      hasFundCsv,
      hasNewRanges,
      valuePresetPressed,
      hasZeroTips,
      hasGuidOpenVisible,
      hasNotesOpenVisible,
      notesTagsOk,
      notesBulkOk,
      hasDirCsv,
    });

    await dCtx.close();

    // 2. Mobile flow (390x844) + touch-target & focus-visible accessibility audit
    const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mPage = await mCtx.newPage();
    attach(mPage, 'mobile');

    const auditMobileSurface = async (surfaceName, scopeSelector = 'body') => {
      const result = await mPage.evaluate(({ name, sel }) => {
        const overflow = document.documentElement.scrollWidth > window.innerWidth + 1;
        const root = document.querySelector(sel) || document.body;
        const nodes = root.querySelectorAll('button, select, input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="file"])');
        const violations = [];
        for (const el of nodes) {
          const rect = el.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) continue;
          const style = window.getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden') continue;
          if (rect.height < 35.5) {
            violations.push({
              tag: el.tagName.toLowerCase(),
              testId: el.getAttribute('data-testid') || '',
              label: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 40),
              w: Math.round(rect.width),
              h: Math.round(rect.height),
            });
          }
        }
        return { name, overflow, violations };
      }, { name: surfaceName, sel: scopeSelector });
      if (result.overflow) {
        throw new Error(`Detected horizontal overflow on mobile surface: ${surfaceName}`);
      }
      if (result.violations.length > 0) {
        throw new Error(
          `Detected sub-36px mobile touch targets on ${surfaceName}: ${JSON.stringify(result.violations.slice(0, 5))}`,
        );
      }
      return result;
    };

    await mPage.goto(`${BASE_URL}/`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await mPage.waitForSelector('[data-testid=mobile-bottom-bar]', { timeout: 20000 });
    await mPage.waitForTimeout(2000);
    await auditMobileSurface('home');

    // Keyboard Tab produces visible focus-visible ring
    await mPage.keyboard.press('Tab');
    const focusVisibleCheck = await mPage.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return { hasActive: false, hasRing: false };
      const st = window.getComputedStyle(el);
      const hasRing =
        (st.boxShadow && st.boxShadow !== 'none') ||
        (st.outlineStyle && st.outlineStyle !== 'none' && parseFloat(st.outlineWidth || '0') > 0);
      return {
        hasActive: true,
        tag: el.tagName.toLowerCase(),
        hasRing: Boolean(hasRing),
      };
    });
    if (!focusVisibleCheck.hasActive || !focusVisibleCheck.hasRing) {
      throw new Error(`Expected visible focus ring on Tab: ${JSON.stringify(focusVisibleCheck)}`);
    }

    // Open Feedback modal from mobile topbar trigger and verify touch targets
    await mPage.click('[data-testid=topbar-feedback-btn]');
    await mPage.waitForSelector('[data-testid=community-feedback-modal]', { timeout: 10000 });
    await auditMobileSurface('feedback-modal', '[data-testid=community-feedback-modal]');
    await mPage.keyboard.press('Escape');
    await mPage.waitForSelector('[data-testid=community-feedback-modal]', { state: 'detached', timeout: 5000 });

    await mPage.click('[data-testid=mobile-nav-screener]');
    await mPage.waitForSelector('[data-testid=guidance-screener-hub]', { timeout: 15000 });
    await auditMobileSurface('screener-guidance');

    await mPage.click('[data-testid=screener-mode-fundamentals]');
    await mPage.waitForSelector('[data-testid=fundamental-screener-view]', { timeout: 10000 });
    await mPage.click('[data-testid=fund-screener-custom-toggle]');
    await mPage.waitForSelector('[data-testid=fund-screener-custom-panel]', { timeout: 5000 });
    const mobileCheckbox = mPage.locator('[data-testid^="fund-screener-select-mobile-"]').first();
    if ((await mobileCheckbox.count()) > 0) {
      await mobileCheckbox.check();
      await mPage.waitForSelector('[data-testid=fund-screener-selection-bar]', { timeout: 10000 });
    }
    await auditMobileSurface('screener-fundamentals');

    await mPage.click('[data-testid=mobile-nav-notes]');
    await mPage.waitForSelector('[data-testid=global-notes-hub]', { timeout: 15000 });
    await auditMobileSurface('notes-hub');

    await mPage.click('[data-testid=notes-hub-add-stock-btn]');
    await mPage.waitForSelector('[data-testid=notes-hub-stock-picker]', { timeout: 10000 });
    await auditMobileSurface('notes-hub-picker');
    await mPage
      .locator('[data-testid=notes-hub-stock-picker] button:has(span.font-mono)')
      .first()
      .click();
    await mPage.waitForSelector('[data-testid=notes-hub-thesis-textarea]', { timeout: 10000 });
    await mPage.getByRole('button', { name: 'Study', exact: true }).first().click();
    await mPage.waitForSelector('#comparison', { timeout: 25000 });
    await mPage.waitForTimeout(800);
    await auditMobileSurface('study-workspace');

    await mPage.click('#peer-matrix-tab-radar-matrix');
    await mPage.waitForSelector('[data-testid=radar-matrix-grid]', { timeout: 10000 });
    await mPage.waitForTimeout(350);
    await auditMobileSurface('radar-matrix');

    await mPage.click('[data-testid=mobile-nav-notes]');
    await mPage.waitForTimeout(800);
    const thesisTabActive = await mPage.getAttribute('#peer-matrix-tab-thesis', 'aria-selected');
    console.log('MOBILE:', {
      focusVisibleCheck,
      allMobileSurfacesClean: true,
      thesisTabActive,
    });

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
