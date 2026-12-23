import type { CompanyPeerData, ManagementGuidance } from '../../types/financial.ts';
import { normalizeManagementGuidance } from '../guidance.ts';
import {
  isValidTickerToken,
  sanitizeTickerToken,
  toFiniteNumberOrNull,
} from './promptCoercers.ts';
import { normalizeGuidanceEntries } from './promptEntryNormalizer.ts';
import {
  extractRawJsonFromLlmText,
  looksLikeSingleCompanyObject,
  normalizeDriversList,
  normalizeSourcesList,
} from './promptJsonExtract.ts';
import type {
  ParsedCompanyGuidanceSummary,
  ParsedExternalGuidanceResult,
} from './promptTypes.ts';

export { extractRawJsonFromLlmText };

function normalizeExternalCompanyObject(
  rawObj: Record<string, unknown>,
  resolvedTicker: string,
  matchedPeer: CompanyPeerData | undefined,
  warnings: string[],
): {
  guidance: ManagementGuidance;
  verifiedCitationCount: number;
  unverifiedCitationCount: number;
  analystSourceCount: number;
} {
  const todayIso = new Date().toISOString().slice(0, 10);
  const companyName =
    typeof rawObj.companyName === 'string' && rawObj.companyName.trim()
      ? rawObj.companyName.trim().slice(0, 120)
      : matchedPeer?.companyName || resolvedTicker;

  const {
    sources,
    sourceById,
    analystSourceCount: srcAnalystCount,
  } = normalizeSourcesList(rawObj.sources);

  const defaultSourceUrl = sources[0]?.url;
  const sourceSummary =
    typeof rawObj.sourceSummary === 'string' && rawObj.sourceSummary.trim()
      ? rawObj.sourceSummary.trim().slice(0, 220)
      : 'Imported via External LLM Research';

  const { drivers, analystSourceCount: drvAnalystCount } = normalizeDriversList({
    rawDrivers: rawObj.drivers,
    resolvedTicker,
    sourceById,
    defaultSourceUrl,
    sourceSummary,
    todayIso,
  });

  const {
    entries,
    verifiedCitationCount,
    unverifiedCitationCount,
    analystSourceCount: entryAnalystCount,
  } = normalizeGuidanceEntries({
    rawEntries: rawObj.entries,
    resolvedTicker,
    matchedPeer,
    drivers,
    sourceById,
    defaultSourceUrl,
    sourceSummary,
    todayIso,
    warnings,
  });

  const analystSourceCount = srcAnalystCount + drvAnalystCount + entryAnalystCount;

  if (analystSourceCount > 0) {
    warnings.push(
      `${resolvedTicker}: ${analystSourceCount} analyst/third-party source reference(s) flagged — prefer primary NSE/BSE filings, investor PPTs, or earnings concalls.`,
    );
  }
  if (entries.length > 0 && unverifiedCitationCount > 0) {
    warnings.push(
      `${resolvedTicker}: ${unverifiedCitationCount} snapshot(s) lack a verified primary source URL or verbatim quote.`,
    );
  }

  const statements = Array.isArray(rawObj.statements)
    ? rawObj.statements
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .map((s) => s.trim())
        .slice(0, 8)
    : [];

  const rawTargets =
    rawObj.targets && typeof rawObj.targets === 'object'
      ? (rawObj.targets as Record<string, unknown>)
      : rawObj;

  const fallbackHorizonLabel =
    entries.find((e) => !e.isHistorical && e.frequency === 'yearly')?.periodLabel ||
    matchedPeer?.screener.profitLoss.columns.slice(-1)[0]?.replace(/\s*\([^)]*\)$/, '').trim() ||
    'FY27E';

  const guidance = normalizeManagementGuidance({
    ticker: resolvedTicker,
    companyName,
    horizonLabel:
      typeof rawObj.horizonLabel === 'string' && rawObj.horizonLabel.trim()
        ? rawObj.horizonLabel.trim().slice(0, 32)
        : fallbackHorizonLabel,
    targets: {
      salesGrowthPct: toFiniteNumberOrNull(rawTargets.salesGrowthPct),
      opmPct: toFiniteNumberOrNull(rawTargets.opmPct),
      netProfitGrowthPct: toFiniteNumberOrNull(rawTargets.netProfitGrowthPct),
      epsTarget: toFiniteNumberOrNull(rawTargets.epsTarget),
    },
    entries,
    drivers,
    statements,
    sources,
    sourceSummary,
    extractedAt:
      typeof rawObj.extractedAt === 'string' && rawObj.extractedAt.trim()
        ? rawObj.extractedAt.trim()
        : new Date().toISOString(),
    isUserCustomized: true,
  });

  return {
    guidance,
    verifiedCitationCount,
    unverifiedCitationCount,
    analystSourceCount,
  };
}

/**
 * Parses and normalizes guidance output pasted from an external web-search LLM or uploaded as a
 * JSON file. Resiliently handles:
 *  1) Compact or PeerLens v2 bundle (`{ guidanceByTicker: { TRENT: {...} } }`)
 *  2) Direct ticker map (`{ TRENT: {...}, VMART: {...} }`)
 *  3) Single-stock object (`{ ticker: "TRENT", sources: [...], entries: [...], drivers: [...] }`)
 *  4) Array of company objects (`[ { ticker: "TRENT", ... }, ... ]`)
 */
export function parseExternalLlmGuidanceText(
  rawText: string,
  options?: {
    fallbackTicker?: string;
    peers?: CompanyPeerData[];
  },
): ParsedExternalGuidanceResult {
  const parsed = extractRawJsonFromLlmText(rawText);
  const peersByTicker = new Map<string, CompanyPeerData>(
    (options?.peers ?? []).map((p) => [p.ticker.toUpperCase(), p]),
  );
  const fallbackTicker = options?.fallbackTicker
    ? sanitizeTickerToken(options.fallbackTicker)
    : '';

  const warnings: string[] = [];
  const rawPairs: Array<{ ticker: string; obj: Record<string, unknown> }> = [];

  if (Array.isArray(parsed)) {
    parsed.forEach((item, idx) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return;
      const rec = item as Record<string, unknown>;
      const ticker = sanitizeTickerToken(rec.ticker || (parsed.length === 1 ? fallbackTicker : ''));
      if (!isValidTickerToken(ticker)) {
        warnings.push(`Skipped array item #${idx + 1}: missing valid NSE/BSE ticker.`);
        return;
      }
      rawPairs.push({ ticker, obj: rec });
    });
  } else if (parsed && typeof parsed === 'object') {
    const root = parsed as Record<string, unknown>;
    if (
      root.guidanceByTicker &&
      typeof root.guidanceByTicker === 'object' &&
      !Array.isArray(root.guidanceByTicker)
    ) {
      for (const [key, val] of Object.entries(root.guidanceByTicker as Record<string, unknown>)) {
        if (!val || typeof val !== 'object' || Array.isArray(val)) continue;
        const rec = val as Record<string, unknown>;
        const ticker = sanitizeTickerToken(rec.ticker || key);
        if (!isValidTickerToken(ticker)) continue;
        rawPairs.push({ ticker, obj: rec });
      }
    } else if (looksLikeSingleCompanyObject(root)) {
      const ticker = sanitizeTickerToken(root.ticker || fallbackTicker);
      if (!isValidTickerToken(ticker)) {
        throw new Error(
          'Single-company JSON is missing a valid "ticker" field (e.g. "TRENT"). Add "ticker" or select a target stock on the left.',
        );
      }
      if (!root.ticker && fallbackTicker) {
        warnings.push(`Root "ticker" was omitted — mapped automatically to ${ticker}.`);
      }
      rawPairs.push({ ticker, obj: root });
    } else {
      // Direct ticker map: { "TRENT": { ... }, "VMART": { ... } }
      for (const [key, val] of Object.entries(root)) {
        if (!val || typeof val !== 'object' || Array.isArray(val)) continue;
        const rec = val as Record<string, unknown>;
        if (!looksLikeSingleCompanyObject(rec)) continue;
        const ticker = sanitizeTickerToken(rec.ticker || key);
        if (!isValidTickerToken(ticker)) continue;
        rawPairs.push({ ticker, obj: rec });
      }
    }
  } else {
    throw new Error('Invalid JSON structure: expected an object or array of company guidance records.');
  }

  const guidanceByTicker: Record<string, ManagementGuidance> = {};
  const summaries: ParsedCompanyGuidanceSummary[] = [];

  for (const { ticker, obj } of rawPairs) {
    const matchedPeer = peersByTicker.get(ticker);
    const {
      guidance: normalized,
      verifiedCitationCount,
      unverifiedCitationCount,
      analystSourceCount,
    } = normalizeExternalCompanyObject(obj, ticker, matchedPeer, warnings);

    const hasContent =
      normalized.entries.length > 0 ||
      normalized.drivers.length > 0 ||
      normalized.statements.length > 0 ||
      normalized.targets.salesGrowthPct !== null ||
      normalized.targets.opmPct !== null ||
      normalized.targets.netProfitGrowthPct !== null ||
      normalized.targets.epsTarget !== null;

    if (!hasContent) {
      warnings.push(`${ticker}: record contained no usable guidance ranges, drivers, or targets.`);
      continue;
    }

    guidanceByTicker[ticker] = normalized;
    const historicalEntryCount = normalized.entries.filter((e) => e.isHistorical).length;
    const forwardEntryCount = normalized.entries.filter((e) => !e.isHistorical).length;
    const revisionCount = normalized.entries.reduce((acc, e) => acc + e.revisions.length, 0);
    const directCount = normalized.entries.filter(
      (e) => (e.guidanceBasis ?? 'direct') === 'direct',
    ).length;
    const estimatedCount = normalized.entries.length - directCount;

    summaries.push({
      ticker,
      companyName: normalized.companyName,
      matchedLoadedPeer: Boolean(matchedPeer),
      historicalEntryCount,
      forwardEntryCount,
      revisionCount,
      driverCount: normalized.drivers.length,
      sourceCount: normalized.sources.length,
      directCount,
      estimatedCount,
      verifiedCitationCount,
      unverifiedCitationCount,
      analystSourceCount,
      horizonLabel: normalized.horizonLabel,
    });
  }

  const importedCount = Object.keys(guidanceByTicker).length;
  if (importedCount === 0) {
    throw new Error(
      'No valid company guidance records were found. Ensure the JSON contains "entries", "drivers", or "targets" under a valid ticker.',
    );
  }

  return {
    guidanceByTicker,
    importedCount,
    summaries,
    warnings,
  };
}
