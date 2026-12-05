import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectScreenerHtmlMetadata,
  parseScreenerHtml,
  parseScreenerNumber,
  parseScreenerPeriodToDate,
  parseUploadedScreenerHtml,
  sanitizeTicker,
} from './screenerParser.ts';

test('sanitizeTicker validates NSE/BSE ticker symbols and blocks unsafe characters', () => {
  assert.equal(sanitizeTicker(' trent '), 'TRENT');
  assert.equal(sanitizeTicker('TRENT.NS'), 'TRENT');
  assert.equal(sanitizeTicker('M&M'), 'M&M');
  assert.equal(sanitizeTicker('BAJAJ-AUTO'), 'BAJAJ-AUTO');
  assert.equal(sanitizeTicker('../etc/passwd'), null);
  assert.equal(sanitizeTicker('TRENT;DROP'), null);
  assert.equal(sanitizeTicker(''), null);
});

test('parseScreenerNumber parses Indian formatted currency, commas, negatives, and percentages', () => {
  assert.equal(parseScreenerNumber('₹ 1,71,061 Cr.'), 171061);
  assert.equal(parseScreenerNumber('15.4%'), 15.4);
  assert.equal(parseScreenerNumber('-166'), -166);
  assert.equal(parseScreenerNumber('--'), null);
});

test('parseScreenerPeriodToDate converts month-year labels including (S) suffix to month-end UTC date', () => {
  const d = parseScreenerPeriodToDate('Sep 2026');
  assert.ok(d !== null);
  assert.equal(d.toISOString().slice(0, 10), '2026-09-30');
  const dStandalone = parseScreenerPeriodToDate('Sep 2026 (S)');
  assert.ok(dStandalone !== null);
  assert.equal(dStandalone.toISOString().slice(0, 10), '2026-09-30');
  assert.equal(parseScreenerPeriodToDate('TTM'), null);
});

test('parseScreenerHtml extracts strictly 1st-level rows and quarterly-only shareholding', () => {
  const sampleHtml = `
    <html>
      <body>
        <h1>Trent Ltd</h1>
        <ul id="top-ratios">
          <li><span class="name">Market Cap</span><span class="value">₹ 1,71,061 Cr.</span></li>
          <li><span class="name">Current Price</span><span class="value">₹ 3,208</span></li>
          <li><span class="name">Stock P/E</span><span class="value">89.3</span></li>
          <li><span class="name">ROCE</span><span class="value">28.3 %</span></li>
          <li><span class="name">ROE</span><span class="value">27.7 %</span></li>
        </ul>
        <section id="quarters">
          <table class="data-table">
            <thead><tr><th></th><th>Jun 2026</th><th>Sep 2026</th></tr></thead>
            <tbody>
              <tr class="stripe"><td>Sales <span class="blue-icon">+</span></td><td>4,500</td><td>5,100</td></tr>
              <tr class="stripe compact"><td>YoY Sales growth</td><td>+35%</td><td>+41%</td></tr>
              <tr data-parent="Sales"><td>Child Schedule Store Revenue</td><td>3,000</td><td>3,400</td></tr>
              <tr class="strong"><td>Operating Profit</td><td>700</td><td>816</td></tr>
              <tr><td>OPM %</td><td>16%</td><td>16%</td></tr>
              <tr class="font-size-14"><td>Raw PDF</td><td></td><td></td></tr>
            </tbody>
          </table>
        </section>
        <section id="profit-loss">
          <table class="data-table">
            <thead><tr><th></th><th>Mar 2025</th><th>Mar 2026</th><th>TTM</th></tr></thead>
            <tbody>
              <tr><td>Sales <span class="blue-icon">+</span></td><td>15,000</td><td>20,000</td><td>22,000</td></tr>
              <tr class="strong"><td>Net Profit <span class="blue-icon">+</span></td><td>1,200</td><td>1,700</td><td>1,900</td></tr>
              <tr><td>EPS in Rs</td><td>33.8</td><td>47.8</td><td>53.4</td></tr>
            </tbody>
          </table>
        </section>
        <section id="balance-sheet">
          <table class="data-table">
            <thead><tr><th></th><th>Mar 2025</th><th>Mar 2026</th></tr></thead>
            <tbody>
              <tr><td>Equity Capital</td><td>36</td><td>36</td></tr>
              <tr class="strong"><td>Total Assets</td><td>10,200</td><td>12,400</td></tr>
            </tbody>
          </table>
        </section>
        <section id="cash-flow">
          <table class="data-table">
            <thead><tr><th></th><th>Mar 2025</th><th>Mar 2026</th></tr></thead>
            <tbody>
              <tr><td>Cash from Operating Activity <span class="blue-icon">+</span></td><td>1,400</td><td>1,850</td></tr>
              <tr data-parent="Cash from Operating Activity"><td>Profit from operations</td><td>1,600</td><td>2,100</td></tr>
              <tr class="stripe sub"><td>Free Cash Flow</td><td>820</td><td>1,120</td></tr>
              <tr class="sub"><td>CFO/EBITDA <span class="tooltip">Tooltip text</span></td><td>82%</td><td>85%</td></tr>
            </tbody>
          </table>
        </section>
        <section id="ratios">
          <table class="data-table">
            <thead><tr><th></th><th>Mar 2025</th><th>Mar 2026</th></tr></thead>
            <tbody>
              <tr><td>ROCE %</td><td>26%</td><td>28%</td></tr>
            </tbody>
          </table>
        </section>
        <section id="shareholding">
          <div id="quarterly-shp">
            <table class="data-table">
              <thead><tr><th></th><th>Jun 2026</th><th>Sep 2026</th></tr></thead>
              <tbody>
                <tr><td>Promoters <span class="blue-icon">+</span></td><td>37.01%</td><td>37.01%</td></tr>
                <tr><td>FIIs <span class="blue-icon">+</span></td><td>25.50%</td><td>25.91%</td></tr>
              </tbody>
            </table>
          </div>
          <div id="yearly-shp">
            <table class="data-table">
              <thead><tr><th></th><th>Mar 2025</th><th>Mar 2026</th></tr></thead>
              <tbody>
                <tr><td>Promoters <span class="blue-icon">+</span></td><td>32.00%</td><td>35.00%</td></tr>
              </tbody>
            </table>
          </div>
        </section>
      </body>
    </html>
  `;

  const parsed = parseScreenerHtml(sampleHtml, 'TRENT', 'consolidated');
  assert.equal(parsed.companyName, 'Trent Ltd');
  assert.equal(parsed.topRatios.marketCapCr, 171061);
  assert.equal(parsed.topRatios.stockPE, 89.3);

  // Quarters should ONLY have Sales, Operating Profit, OPM % (excluding compact, data-parent child, Raw PDF)
  assert.deepEqual(
    parsed.quarters.rows.map((r) => r.label),
    ['Sales', 'Operating Profit', 'OPM %'],
  );
  assert.deepEqual(parsed.quarters.rows[0].values, [4500, 5100]);

  // Cash flow includes 1st-level Free Cash Flow & CFO/EBITDA while excluding data-parent child schedules
  assert.deepEqual(
    parsed.cashFlow.rows.map((r) => r.label),
    ['Cash from Operating Activity', 'Free Cash Flow', 'CFO/EBITDA'],
  );

  // Shareholding strictly reads #quarterly-shp (NOT #yearly-shp)
  assert.deepEqual(parsed.shareholdingQuarterly.columns, ['Jun 2026', 'Sep 2026']);
  assert.deepEqual(parsed.shareholdingQuarterly.rows[0].values, [37.01, 37.01]);
});

test('detectScreenerHtmlMetadata infers ticker and consolidated/standalone mode from canonical links or filename', () => {
  const htmlWithCanonical = `
    <html>
      <head>
        <link rel="canonical" href="https://www.screener.in/company/V2RETAIL/consolidated/" />
      </head>
      <body>
        <h1>V2 Retail Ltd</h1>
        <section id="quarters"><p class="sub">Consolidated Figures in Rs. Crores</p></section>
      </body>
    </html>
  `;
  const meta1 = detectScreenerHtmlMetadata(htmlWithCanonical, 'saved_page.html');
  assert.equal(meta1.detectedTicker, 'V2RETAIL');
  assert.equal(meta1.detectedSourceType, 'consolidated');
  assert.equal(meta1.companyName, 'V2 Retail Ltd');

  const htmlStandaloneFilename = `
    <html>
      <body>
        <h1>Style Baazar Ltd</h1>
        <section id="quarters"><p class="sub">Standalone Figures in Rs. Crores</p></section>
      </body>
    </html>
  `;
  const meta2 = detectScreenerHtmlMetadata(htmlStandaloneFilename, 'STYLEBAAZA_screener.html');
  assert.equal(meta2.detectedTicker, 'STYLEBAAZA');
  assert.equal(meta2.detectedSourceType, 'standalone');
});

test('parseUploadedScreenerHtml parses valid saved Screener HTML, supports ticker override, and rejects non-Screener pages', () => {
  const savedHtml = `
    <html>
      <head><link rel="canonical" href="https://www.screener.in/company/DMART/consolidated/" /></head>
      <body>
        <h1>Avenue Supermarts Ltd</h1>
        <ul id="top-ratios">
          <li><span class="name">Market Cap</span><span class="value">₹ 2,50,000 Cr.</span></li>
          <li><span class="name">Current Price</span><span class="value">₹ 3,850</span></li>
        </ul>
        <section id="quarters">
          <p class="sub">Consolidated Figures in Rs. Crores</p>
          <table class="data-table">
            <thead><tr><th></th><th>Jun 2025</th><th>Sep 2025</th></tr></thead>
            <tbody>
              <tr><td>Sales +</td><td>14,000</td><td>14,500</td></tr>
              <tr><td>Operating Profit</td><td>1,120</td><td>1,160</td></tr>
              <tr><td>OPM %</td><td>8%</td><td>8%</td></tr>
              <tr><td>Net Profit +</td><td>770</td><td>800</td></tr>
            </tbody>
          </table>
        </section>
      </body>
    </html>
  `;

  const autoParsed = parseUploadedScreenerHtml(savedHtml, undefined, 'page.html');
  assert.equal(autoParsed.ticker, 'DMART');
  assert.equal(autoParsed.sourceType, 'consolidated');
  assert.equal(autoParsed.companyName, 'Avenue Supermarts Ltd');
  assert.equal(autoParsed.quarters.rows.length, 4);

  const overridden = parseUploadedScreenerHtml(savedHtml, 'dmart.ns', 'page.html');
  assert.equal(overridden.ticker, 'DMART');

  assert.throws(
    () => parseUploadedScreenerHtml('<html><body><h1>Blocked 429</h1></body></html>', 'DMART', '429.html'),
    /does not appear to contain Screener\.in financial tables/i,
  );
});

test('parseScreenerHtml extracts basicIndustry from #peers market taxonomy breadcrumb links', () => {
  const htmlWithPeers = `
    <html>
      <body>
        <h1>Trent Ltd</h1>
        <section id="peers">
          <p class="sub">
            <a href="/market/IN02/" title="Broad Sector">Consumer Discretionary</a> &gt;
            <a href="/market/IN02/IN0206/" title="Sector">Consumer Services</a> &gt;
            <a href="/market/IN02/IN0206/IN020601/" title="Industry">Retailing</a> &gt;
            <a href="/market/IN02/IN0206/IN020601/IN020601001/" title="Basic Industry">Speciality Retail</a>
          </p>
        </section>
      </body>
    </html>
  `;
  const parsed = parseScreenerHtml(htmlWithPeers, 'TRENT', 'consolidated');
  assert.equal(parsed.basicIndustry, 'Speciality Retail');
});


