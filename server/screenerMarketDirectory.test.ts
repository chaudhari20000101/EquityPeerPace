import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  MAX_MARKET_PAGE,
  parseScreenerMarketDirectoryHtml,
  parseScreenerNumber,
  validateScreenerMarketPath,
} from './screener/screenerMarketDirectory.ts';

describe('parseScreenerNumber', () => {
  it('parses numbers with commas, percent signs, and rupee symbols', () => {
    assert.equal(parseScreenerNumber('1,23,456.78'), 123456.78);
    assert.equal(parseScreenerNumber('24.5%'), 24.5);
    assert.equal(parseScreenerNumber('₹ 1,020.5'), 1020.5);
    assert.equal(parseScreenerNumber('-12.3%'), -12.3);
  });

  it('returns null for empty or placeholder values', () => {
    assert.equal(parseScreenerNumber(''), null);
    assert.equal(parseScreenerNumber('   '), null);
    assert.equal(parseScreenerNumber('-'), null);
    assert.equal(parseScreenerNumber('—'), null);
    assert.equal(parseScreenerNumber('N/A'), null);
    assert.equal(parseScreenerNumber('invalid'), null);
  });
});

describe('validateScreenerMarketPath', () => {
  it('accepts valid relative /market/ paths and canonicalizes trailing slash', () => {
    const res = validateScreenerMarketPath('/market/IN02/IN0201');
    assert.equal(res.path, '/market/IN02/IN0201/');
    assert.equal(res.canonicalUrl, 'https://www.screener.in/market/IN02/IN0201/');
    assert.equal(res.page, 1);
  });

  it('accepts full HTTPS screener.in URLs and page query params', () => {
    const res = validateScreenerMarketPath('https://screener.in/market/IN02/IN0201/?page=3');
    assert.equal(res.path, '/market/IN02/IN0201/');
    assert.equal(res.page, 3);
    assert.equal(res.canonicalUrl, 'https://www.screener.in/market/IN02/IN0201/?page=3');
  });

  it('prefers explicit rawPage argument over query string', () => {
    const res = validateScreenerMarketPath(
      'https://www.screener.in/market/IN02/?page=2',
      4,
    );
    assert.equal(res.page, 4);
    assert.equal(res.canonicalUrl, 'https://www.screener.in/market/IN02/?page=4');
  });

  it('rejects non-HTTPS, external hosts, userinfo, traversal, and invalid paths/pages', () => {
    assert.throws(() => validateScreenerMarketPath(''));
    assert.throws(() => validateScreenerMarketPath('http://www.screener.in/market/IN02/'));
    assert.throws(() => validateScreenerMarketPath('https://evil.example.com/market/IN02/'));
    assert.throws(() => validateScreenerMarketPath('https://user:pass@www.screener.in/market/IN02/'));
    assert.throws(() => validateScreenerMarketPath('//www.screener.in/market/IN02/'));
    assert.throws(() => validateScreenerMarketPath('/market/../company/TCS/'));
    assert.throws(() => validateScreenerMarketPath('/company/TCS/'));
    assert.throws(() => validateScreenerMarketPath('/market/IN02/', 0));
    assert.throws(() => validateScreenerMarketPath('/market/IN02/', MAX_MARKET_PAGE + 1));
    assert.throws(() => validateScreenerMarketPath('/market/IN02/', 'abc'));
  });
});

describe('parseScreenerMarketDirectoryHtml', () => {
  it('parses valid industry rows, deduplicates paths, and skips /market/ root or bad links', () => {
    const html = `
      <table class="data-table">
        <tr>
          <td>1.</td>
          <td><a href="/market/">All Market</a></td>
          <td>4000</td>
        </tr>
        <tr>
          <td>2.</td>
          <td><a href="/market/IN08/IN0801/IN080101/">IT - Software</a></td>
          <td>180</td>
          <td>35,00,000</td>
          <td>1,250.5</td>
          <td>26.4</td>
          <td>14.2%</td>
          <td>21.8%</td>
          <td>24.0%</td>
          <td>11.5%</td>
        </tr>
        <tr>
          <td>3.</td>
          <td><a href="/market/IN08/IN0801/IN080101/">Duplicate IT</a></td>
          <td>180</td>
        </tr>
        <tr>
          <td>4.</td>
          <td><a href="/market/../company/TCS/">Traversal</a></td>
          <td>1</td>
        </tr>
      </table>
    `;

    const industries = parseScreenerMarketDirectoryHtml(html);
    assert.equal(industries.length, 1);
    assert.deepEqual(industries[0], {
      path: '/market/IN08/IN0801/IN080101/',
      url: 'https://www.screener.in/market/IN08/IN0801/IN080101/',
      name: 'IT - Software',
      companyCount: 180,
      totalMarketCapCr: 3500000,
      medianMarketCapCr: 1250.5,
      medianPe: 26.4,
      salesGrowthPct: 14.2,
      opmPct: 21.8,
      rocePct: 24.0,
      return1yPct: 11.5,
    });
  });
});
