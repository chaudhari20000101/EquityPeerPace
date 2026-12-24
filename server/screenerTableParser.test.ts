import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { load } from 'cheerio';
import {
  detectScreenerHtmlMetadata,
  extractFirstLevelTable,
  extractTopRatios,
  parseScreenerNumber,
  parseScreenerPeriodToDate,
  sanitizeTicker,
} from './screener/screenerTableParser.ts';

describe('screenerTableParser', () => {
  it('sanitizes valid NSE/BSE ticker symbols and strips .NS/.BO suffixes', () => {
    assert.equal(sanitizeTicker(' tcs.ns '), 'TCS');
    assert.equal(sanitizeTicker('m&m.bo'), 'M&M');
    assert.equal(sanitizeTicker('invalid ticker!'), null);
    assert.equal(sanitizeTicker(''), null);
  });

  it('parses Screener numbers and month-end period dates', () => {
    assert.equal(parseScreenerNumber('₹1,23,456 Cr.'), 123456);
    assert.equal(parseScreenerNumber('\u221212.5%'), -12.5);
    assert.equal(parseScreenerNumber('N/A'), null);
    assert.equal(parseScreenerPeriodToDate('TTM'), null);
    const marDate = parseScreenerPeriodToDate('Mar 2025');
    assert.equal(marDate?.toISOString().slice(0, 10), '2025-03-31');
  });

  it('extracts first-level table rows while filtering nested and PDF rows', () => {
    const html = `
      <table id="tbl">
        <thead><tr><th></th><th>Mar 2024</th><th>Mar 2025</th><th>Mar 2026</th></tr></thead>
        <tbody>
          <tr class="strong"><td>Sales <span class="blue-icon">+</span></td><td>100</td><td>120</td><td>150</td></tr>
          <tr class="child"><td>Domestic</td><td>80</td><td>90</td><td>110</td></tr>
          <tr><td>OPM %</td><td>15%</td><td>16%</td><td>18%</td></tr>
          <tr><td>Raw PDF</td><td></td><td></td><td></td></tr>
        </tbody>
      </table>
    `;
    const $ = load(html);
    const table = extractFirstLevelTable($, $('#tbl'), 'profit-loss');
    assert.deepEqual(table.columns, ['Mar 2024', 'Mar 2025', 'Mar 2026']);
    assert.equal(table.rows.length, 2);
    assert.equal(table.rows[0].label, 'Sales');
    assert.equal(table.rows[0].isStrong, true);
    assert.equal(table.rows[1].isPercent, true);
  });

  it('extracts top ratios and detects HTML metadata for consolidated pages', () => {
    const html = `
      <html>
        <head>
          <link rel="canonical" href="https://www.screener.in/company/TRENT/consolidated/" />
        </head>
        <body>
          <h1>Trent Ltd</h1>
          <ul id="top-ratios">
            <li><span class="name">Market Cap</span><span class="value">₹2,00,000 Cr.</span></li>
            <li><span class="name">High / Low</span><span class="value">₹8,000 / 3,500</span></li>
            <li><span class="name">Stock P/E</span><span class="value">95.2</span></li>
          </ul>
          <section id="quarters"><p class="sub">Consolidated Figures in Rs. Crores</p></section>
        </body>
      </html>
    `;
    const $ = load(html);
    const ratios = extractTopRatios($);
    assert.equal(ratios.marketCapCr, 200000);
    assert.equal(ratios.high52W, 8000);
    assert.equal(ratios.low52W, 3500);
    assert.equal(ratios.stockPE, 95.2);

    const meta = detectScreenerHtmlMetadata(html, 'fallback.html');
    assert.equal(meta.detectedTicker, 'TRENT');
    assert.equal(meta.detectedSourceType, 'consolidated');
    assert.equal(meta.companyName, 'Trent Ltd');
  });
});
