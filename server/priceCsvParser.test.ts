import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parsePriceHistoryCsvWithNormalizer } from './yahoo/priceCsvParser.ts';

function fakeCanonicalFriday(unixSeconds: number) {
  const d = new Date(unixSeconds * 1000);
  const day = d.getUTCDay();
  const diffToFri = 5 - day;
  d.setUTCDate(d.getUTCDate() + diffToFri);
  const iso = d.toISOString().slice(0, 10);
  return { date: iso, timestamp: Math.floor(d.getTime() / 1000) };
}

describe('parsePriceHistoryCsvWithNormalizer', () => {
  it('parses Yahoo Finance CSV preferring Adj Close over Close', () => {
    const csv = [
      'Date,Open,High,Low,Close,Adj Close,Volume',
      '2025-01-06,100,105,99,104,102.5,10000',
      '2025-01-13,104,110,103,109,107.25,12000',
    ].join('\n');

    const res = parsePriceHistoryCsvWithNormalizer(csv, 'yahoo.csv', fakeCanonicalFriday);
    assert.equal(res.weeklyPrices.length, 2);
    assert.equal(res.weeklyPrices[0].close, 102.5);
    assert.equal(res.latestPrice, 107.25);
    assert.equal(res.rawRowCount, 2);
  });

  it('handles quoted commas and NSE text dates across multiple weeks', () => {
    const csv = [
      '"Date","Close"',
      '"06 Jan 2025","₹1,234.50"',
      '"13-Jan-2025","Rs. 1,290.00"',
    ].join('\n');

    const res = parsePriceHistoryCsvWithNormalizer(csv, 'nse.csv', fakeCanonicalFriday);
    assert.equal(res.weeklyPrices.length, 2);
    assert.equal(res.weeklyPrices[0].close, 1234.5);
    assert.equal(res.weeklyPrices[1].close, 1290);
  });

  it('rejects headerless single-week or empty CSV payloads', () => {
    assert.throws(
      () => parsePriceHistoryCsvWithNormalizer('   ', 'empty.csv', fakeCanonicalFriday),
      /empty/i,
    );
    assert.throws(
      () =>
        parsePriceHistoryCsvWithNormalizer(
          'Date,Close\n2025-01-06,100\n2025-01-07,102',
          'oneweek.csv',
          fakeCanonicalFriday,
        ),
      /single week/i,
    );
  });

  it('parses headerless Date,Close CSV rows directly', () => {
    const csv = ['2025-01-06,500', '2025-01-13,525.75'].join('\n');
    const res = parsePriceHistoryCsvWithNormalizer(csv, 'raw.csv', fakeCanonicalFriday);
    assert.equal(res.weeklyPrices.length, 2);
    assert.equal(res.latestPrice, 525.75);
  });
});
