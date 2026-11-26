import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fetchGrowwWeeklyPrices,
  fetchMoneycontrolWeeklyPrices,
  parsePriceHistoryCsv,
  toCanonicalWeekFriday,
} from './yahooFinance.ts';

test('toCanonicalWeekFriday maps NSE Monday 00:00 IST (Sunday 18:30 UTC) to that exact IST week Friday', () => {
  // 2026-11-01T18:30:00Z = 2026-11-02 00:00:00 IST (Monday) -> Friday is 2026-11-06
  const mondayIstOpen = Date.UTC(2026, 10, 1, 18, 30, 0) / 1000;
  const marketCap = Date.UTC(2026, 10, 23, 9, 59, 59) / 1000;
  const res = toCanonicalWeekFriday(mondayIstOpen, marketCap);
  assert.equal(res.date, '2026-11-06');

  // 2026-11-15T18:30:00Z = 2026-11-16 00:00:00 IST (Monday) -> Friday is 2026-11-20
  const priorWeekOpen = Date.UTC(2026, 10, 15, 18, 30, 0) / 1000;
  assert.equal(toCanonicalWeekFriday(priorWeekOpen, marketCap).date, '2026-11-20');
});

test('toCanonicalWeekFriday never emits a future Friday for an in-progress week', () => {
  // Current in-progress week starting Monday 2026-11-23 IST; Friday 2026-11-27 is in the future
  const marketTime = Date.UTC(2026, 10, 23, 9, 59, 59) / 1000; // 2026-11-23 15:29:59 IST
  const currentWeekOpen = Date.UTC(2026, 10, 22, 18, 30, 0) / 1000; // 2026-11-23 00:00:00 IST

  const fromOpen = toCanonicalWeekFriday(currentWeekOpen, marketTime);
  const fromClose = toCanonicalWeekFriday(marketTime, marketTime);

  assert.equal(fromOpen.date, '2026-11-23');
  assert.equal(fromClose.date, '2026-11-23');
  assert.notEqual(fromClose.date, '2026-11-27');
});

test('parsePriceHistoryCsv parses Yahoo Finance ISO CSV and prefers Adj Close', () => {
  const csv = [
    'Date,Open,High,Low,Close,Adj Close,Volume',
    '2025-10-03,4000,4100,3950,4050.00,4040.50,120000',
    '2025-10-10,4050,4200,4020,4180.00,4175.25,135000',
    '2025-10-17,4180,4300,4150,4290.00,4290.00,141000',
  ].join('\n');

  const parsed = parsePriceHistoryCsv(csv, 'TRENT.csv');
  assert.equal(parsed.weeklyPrices.length, 3);
  assert.equal(parsed.weeklyPrices[0].date, '2025-10-03');
  assert.equal(parsed.weeklyPrices[0].close, 4040.5);
  assert.equal(parsed.weeklyPrices[1].close, 4175.25);
  assert.equal(parsed.latestPrice, 4290);
  assert.equal(parsed.dateRangeLabel, '2025-10-03 to 2025-10-17');
});

test('parsePriceHistoryCsv parses NSE DD-MMM-YYYY daily rows with quoted commas and resamples to weekly Friday closes', () => {
  const csv = [
    '\uFEFF"Date ","series ","OPEN ","HIGH ","LOW ","PREV. CLOSE ","ltp ","close ","vwap "',
    '"06-Oct-2025","EQ","3,100.00","3,150.00","3,080.00","3,090.00","3,120.00","3,120.50","3,115.00"',
    '"08-Oct-2025","EQ","3,125.00","3,200.00","3,110.00","3,120.50","3,185.00","3,180.25","3,160.00"',
    '"10-Oct-2025","EQ","3,185.00","3,260.00","3,170.00","3,180.25","3,245.00","3,250.75","3,220.00"',
    '"15-Oct-2025","EQ","3,250.00","3,310.00","3,240.00","3,250.75","3,300.00","3,305.00","3,280.00"',
    '"17-Oct-2025","EQ","3,305.00","3,350.00","3,290.00","3,305.00","3,340.00","3,340.40","3,320.00"',
  ].join('\n');

  const parsed = parsePriceHistoryCsv(csv, 'NSE_TRENT.csv');
  assert.equal(parsed.weeklyPrices.length, 2);
  assert.equal(parsed.weeklyPrices[0].date, '2025-10-10');
  assert.equal(parsed.weeklyPrices[0].close, 3250.75);
  assert.equal(parsed.weeklyPrices[1].date, '2025-10-17');
  assert.equal(parsed.weeklyPrices[1].close, 3340.4);
  assert.equal(parsed.rawRowCount, 5);
});

test('parsePriceHistoryCsv supports headerless 2-column Date,Price CSV and rejects invalid files', () => {
  const csv = [
    '2025-09-05, 1420.5',
    '2025-09-12, 1455.25',
    '2025-09-19, 1490.00',
  ].join('\n');

  const parsed = parsePriceHistoryCsv(csv, 'simple.csv');
  assert.equal(parsed.weeklyPrices.length, 3);
  assert.equal(parsed.latestPrice, 1490);

  assert.throws(
    () => parsePriceHistoryCsv('Date,Close\n2025-09-05,100', 'too-short.csv'),
    /at least 2/i,
  );
  assert.throws(
    () => parsePriceHistoryCsv('foo,bar\nbaz,qux\nabc,def', 'invalid.csv'),
    /Could not parse at least 2 valid/i,
  );
});

test('backup live price fetchers reject invalid ticker symbols before issuing network calls', async () => {
  await assert.rejects(
    () => fetchMoneycontrolWeeklyPrices('!!!', '5y'),
    /Invalid ticker symbol/i,
  );
  await assert.rejects(
    () => fetchGrowwWeeklyPrices('   ', '5y'),
    /Invalid ticker symbol/i,
  );
});

