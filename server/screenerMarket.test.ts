import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseScreenerIndustryCompaniesHtml,
  parseScreenerMarketDirectoryHtml,
  parseUploadedScreenerMarketHtml,
  validateScreenerMarketPath,
} from './screenerMarket.ts';

test('validateScreenerMarketPath accepts valid Screener /market/ paths and HTTPS URLs', () => {
  const fromPath = validateScreenerMarketPath('/market/IN02/IN0201/IN020101/IN020101002/');
  assert.equal(fromPath.path, '/market/IN02/IN0201/IN020101/IN020101002/');
  assert.equal(
    fromPath.canonicalUrl,
    'https://www.screener.in/market/IN02/IN0201/IN020101/IN020101002/',
  );
  assert.equal(fromPath.page, 1);

  const fromUrl = validateScreenerMarketPath(
    'https://www.screener.in/market/IN02/IN0201/IN020101/IN020101002?page=2',
  );
  assert.equal(fromUrl.path, '/market/IN02/IN0201/IN020101/IN020101002/');
  assert.equal(fromUrl.page, 2);
  assert.equal(
    fromUrl.canonicalUrl,
    'https://www.screener.in/market/IN02/IN0201/IN020101/IN020101002/?page=2',
  );

  const withExplicitPage = validateScreenerMarketPath('/market/IN02/', 3);
  assert.equal(withExplicitPage.page, 3);
});

test('validateScreenerMarketPath blocks SSRF, non-Screener hosts, traversal, and bad schemes', () => {
  const invalidInputs = [
    '',
    'http://www.screener.in/market/IN02/',
    'https://evil.example.com/market/IN02/',
    'http://127.0.0.1:3000/market/IN02/',
    'https://169.254.169.254/latest/meta-data/',
    'https://www.screener.in/company/TRENT/',
    '/market/../company/TRENT/',
    '//evil.com/market/IN02/',
    'javascript:alert(1)',
    'https://user:pass@www.screener.in/market/IN02/',
  ];

  for (const bad of invalidInputs) {
    assert.throws(() => validateScreenerMarketPath(bad), `Expected rejection for ${bad}`);
  }

  assert.throws(() => validateScreenerMarketPath('/market/IN02/', 0));
  assert.throws(() => validateScreenerMarketPath('/market/IN02/', 99));
});

test('parseScreenerMarketDirectoryHtml extracts industry rows and Indian formatted metrics', () => {
  const sampleHtml = `
    <html>
      <body>
        <table class="data-table">
          <tr>
            <th>S.No.</th><th>Industry</th><th>No. of Companies</th>
            <th>Total Market Cap.</th><th>Median Market Cap.</th><th>Median P/E</th>
            <th>Sales Growth</th><th>OPM</th><th>Wtd. Avg ROCE</th><th>Median 1Y Return</th>
          </tr>
          <tr>
            <td>1.</td>
            <td><a href="/market/IN02/IN0201/IN020101/IN020101002/">2/3 Wheelers</a></td>
            <td>9</td>
            <td>9,31,221</td>
            <td>74,991</td>
            <td>29</td>
            <td>34%</td>
            <td>16%</td>
            <td>22%</td>
            <td>13%</td>
          </tr>
          <tr>
            <td>2.</td>
            <td><a href="/market/IN02/IN0206/IN020602/IN020602006/">Diversified Retail</a></td>
            <td>14</td>
            <td>2,84,500</td>
            <td>5,412</td>
            <td>64.5</td>
            <td>21%</td>
            <td>11.5%</td>
            <td>18%</td>
            <td>-4%</td>
          </tr>
        </table>
      </body>
    </html>
  `;

  const industries = parseScreenerMarketDirectoryHtml(sampleHtml);
  assert.equal(industries.length, 2);
  assert.equal(industries[0].name, '2/3 Wheelers');
  assert.equal(industries[0].path, '/market/IN02/IN0201/IN020101/IN020101002/');
  assert.equal(industries[0].companyCount, 9);
  assert.equal(industries[0].totalMarketCapCr, 931221);
  assert.equal(industries[0].medianMarketCapCr, 74991);
  assert.equal(industries[0].medianPe, 29);
  assert.equal(industries[0].salesGrowthPct, 34);
  assert.equal(industries[0].opmPct, 16);
  assert.equal(industries[0].rocePct, 22);
  assert.equal(industries[0].return1yPct, 13);
  assert.equal(industries[1].return1yPct, -4);
});

test('parseScreenerIndustryCompaniesHtml extracts companies, tickers, BSE numeric codes, breadcrumbs, and pagination', () => {
  const sampleHtml = `
    <html>
      <body>
        <div class="sub">
          <a href="/market/">Industries</a> &rsaquo;
          <a href="/market/IN02/">Consumer Discretionary</a> &rsaquo;
          <a href="/market/IN02/IN0201/IN020101/">Automobiles</a>
        </div>
        <h1>2/3 Wheelers Companies</h1>
        <table class="data-table">
          <tr>
            <th>S.No.</th><th>Company</th><th>CMP Rs.</th><th>P/E</th>
            <th>Mar Cap Rs.Cr.</th><th>Div Yld %</th><th>NP Qtr Rs.Cr.</th>
            <th>Qtr Profit Var %</th><th>Sales Qtr Rs.Cr.</th><th>Qtr Sales Var %</th><th>ROCE %</th>
          </tr>
          <tr>
            <td>1.</td>
            <td><a href="/company/BAJAJ-AUTO/consolidated/">Bajaj Auto</a></td>
            <td>9,450.25</td>
            <td>31.4</td>
            <td>2,64,120</td>
            <td>2.20</td>
            <td>2,310</td>
            <td>14.5</td>
            <td>13,200</td>
            <td>16.2</td>
            <td>36.1</td>
          </tr>
          <tr>
            <td>2.</td>
            <td><a href="/company/544563/">Tiny Scooter Ltd</a></td>
            <td>142.00</td>
            <td>-</td>
            <td>185.5</td>
            <td>0.00</td>
            <td>-4.2</td>
            <td>-</td>
            <td>32.0</td>
            <td>8.0</td>
            <td>-2.1</td>
          </tr>
        </table>
        <div class="pagination">
          <a href="?page=1">1</a>
          <a href="?page=2">2</a>
        </div>
      </body>
    </html>
  `;

  const detail = parseScreenerIndustryCompaniesHtml(
    sampleHtml,
    '/market/IN02/IN0201/IN020101/IN020101002/',
    1,
  );
  assert.equal(detail.industryName, '2/3 Wheelers');
  assert.equal(detail.breadcrumbs.length, 3);
  assert.equal(detail.totalPages, 2);
  assert.equal(detail.companies.length, 2);

  assert.equal(detail.companies[0].ticker, 'BAJAJ-AUTO');
  assert.equal(detail.companies[0].isConsolidated, true);
  assert.equal(detail.companies[0].isBseNumericCode, false);
  assert.equal(detail.companies[0].marketCapCr, 264120);
  assert.equal(detail.companies[0].rocePct, 36.1);

  assert.equal(detail.companies[1].ticker, '544563');
  assert.equal(detail.companies[1].isConsolidated, false);
  assert.equal(detail.companies[1].isBseNumericCode, true);
  assert.equal(detail.companies[1].pe, null);
  assert.equal(detail.companies[1].npQtrCr, -4.2);

  const uploaded = parseUploadedScreenerMarketHtml(sampleHtml);
  assert.equal(uploaded.kind, 'industry');
});
