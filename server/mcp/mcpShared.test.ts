import assert from 'node:assert/strict';
import test from 'node:test';
import type { CompanyPeerData, FinancialRow, FinancialTable } from '../../src/types/financial.ts';
import {
  ALLOWED_DOC_KEYS,
  VALID_METRIC_KEY_SET,
  cleanTickersList,
  downsampleArray,
  errText,
  extractRecentQuarters,
  okJson,
  readSafeDocMarkdown,
  requireWriteAccess,
  summarizeLatestQuarter,
} from './mcpShared.ts';

function emptyTable(): FinancialTable {
  return { columns: [], rows: [] };
}

function makeRow(label: string, values: number[], isPercent = false): FinancialRow {
  return {
    label,
    values,
    rawValues: values.map(String),
    isStrong: false,
    isPercent,
  };
}

function makeSamplePeer(): CompanyPeerData {
  return {
    ticker: 'HDFCBANK',
    yahooSymbol: 'HDFCBANK.NS',
    companyName: 'HDFC Bank Ltd',
    latestPrice: 1700,
    dayChangePct: 0,
    currency: 'INR',
    weeklyPrices: [],
    fetchedAt: '2026-01-01T00:00:00.000Z',
    screener: {
      ticker: 'HDFCBANK',
      companyName: 'HDFC Bank Ltd',
      sourceType: 'consolidated',
      screenerUrl: 'https://example.com/HDFCBANK',
      topRatios: {
        marketCapCr: 1200000,
        currentPrice: 1700,
        high52W: 1800,
        low52W: 1400,
        stockPE: 18,
        bookValue: 600,
        dividendYieldPct: 1.2,
        rocePct: 8,
        roePct: 16,
        faceValue: 1,
      },
      quarters: {
        columns: ['Dec 2024', 'Mar 2025', 'Jun 2025', 'Sep 2025', 'Dec 2025', 'TTM'],
        rows: [
          makeRow('Sales +', [100, 110, 120, 130, 140, 500]),
          makeRow('OPM %', [20, 21, 22, 23, 24, 22], true),
          makeRow('Net Profit +', [15, 16, 17, 18, 19, 70]),
          makeRow('EPS in Rs', [10, 11, 12, 13, 14, 50]),
        ],
      },
      profitLoss: emptyTable(),
      balanceSheet: emptyTable(),
      cashFlow: emptyTable(),
      ratios: emptyTable(),
      shareholdingQuarterly: emptyTable(),
    },
  };
}

test('okJson and errText produce valid MCP tool payloads', () => {
  const ok = okJson({ count: 3 });
  assert.equal(ok.isError, undefined);
  assert.deepEqual(JSON.parse(ok.content[0].text), { count: 3 });

  const err = errText('Bad request', { code: 'INVALID' });
  assert.equal(err.isError, true);
  assert.deepEqual(JSON.parse(err.content[0].text), {
    error: 'Bad request',
    code: 'INVALID',
  });
});

test('requireWriteAccess enforces canWrite flag', () => {
  assert.equal(
    requireWriteAccess({ canWrite: true, actorLabel: 'admin', authMethod: 'stdio_local' }, 'fetch_stock'),
    null,
  );

  const denied = requireWriteAccess(
    { canWrite: false, actorLabel: 'anonymous', authMethod: 'guest' },
    'save_peer_list',
  );
  assert.ok(denied);
  assert.equal(denied.isError, true);
  const body = JSON.parse(denied.content[0].text) as { requiresAuth: boolean };
  assert.equal(body.requiresAuth, true);
});

test('cleanTickersList deduplicates, sanitizes, and respects maxCount', () => {
  assert.deepEqual(
    cleanTickersList([' tcs ', 'TCS', 'infy', 'hdfcbank', '!!!', 'wipro'], 3),
    ['TCS', 'INFY', 'HDFCBANK'],
  );
});

test('downsampleArray preserves endpoints and returns original when small', () => {
  assert.deepEqual(downsampleArray([1, 2, 3], 5), [1, 2, 3]);
  assert.deepEqual(downsampleArray([1, 2, 3, 4], 2), [1, 2, 3, 4]);

  const input = Array.from({ length: 101 }, (_, i) => i);
  const sampled = downsampleArray(input, 5);
  assert.deepEqual(sampled, [0, 25, 50, 75, 100]);
});

test('summarizeLatestQuarter and extractRecentQuarters skip non-dated columns like TTM', () => {
  const peer = makeSamplePeer();
  assert.equal(summarizeLatestQuarter(peer), 'Dec 2025');

  const recent = extractRecentQuarters(peer);
  assert.equal(recent.length, 4);
  assert.deepEqual(
    recent.map((q) => q.period),
    ['Mar 2025', 'Jun 2025', 'Sep 2025', 'Dec 2025'],
  );
  assert.deepEqual(recent[3], {
    period: 'Dec 2025',
    sales: 140,
    opmPct: 24,
    netProfit: 19,
    eps: 14,
  });
});

test('VALID_METRIC_KEY_SET includes core valuation metrics', () => {
  assert.ok(VALID_METRIC_KEY_SET.has('stock_price'));
  assert.ok(VALID_METRIC_KEY_SET.has('val_q_pe'));
  assert.ok(VALID_METRIC_KEY_SET.has('val_q_ev_ebitda'));
});

test('readSafeDocMarkdown allows whitelisted docs and rejects traversal or unknown keys', () => {
  assert.ok('RS' in ALLOWED_DOC_KEYS);
  const rs = readSafeDocMarkdown('rs');
  assert.ok(rs);
  assert.equal(rs.key, 'RS');
  assert.ok(rs.markdown.length > 50);

  assert.equal(readSafeDocMarkdown('../package.json'), null);
  assert.equal(readSafeDocMarkdown('UNKNOWN'), null);
});
