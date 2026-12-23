import type {
  GuidanceDriverReference,
  GuidanceMetric,
  GuidanceSourceCitation,
  GuidanceSourceType,
} from '../../types/financial.ts';
import { parseSpeakerAttribution } from '../guidance.ts';
import {
  coerceIsoDate,
  coerceMetric,
  coerceSectorType,
  coerceSourceType,
  isPlaceholderUrlString,
  isSafeHttpUrl,
} from './promptCoercers.ts';

/**
 * Extracts and parses a JSON payload from raw text returned by an external LLM, tolerating
 * markdown ```json ... ``` fences, conversational preamble/outro text, and UTF-8 BOMs.
 */
export function extractRawJsonFromLlmText(rawText: string): unknown {
  const cleaned = rawText.replace(/^\uFEFF/, '').trim();
  if (!cleaned) {
    throw new Error('Paste JSON output or upload a .json file first.');
  }

  // 1) Try direct JSON parse first
  try {
    return JSON.parse(cleaned) as unknown;
  } catch {
    // Fall through to resilient extraction
  }

  // 2) Try all fenced code blocks (preferring ```json blocks)
  const fenceRegex = /```(?:json)?\s*([\s\S]*?)```/gi;
  const fencedCandidates: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = fenceRegex.exec(cleaned)) !== null) {
    const inner = match[1]?.trim();
    if (inner) fencedCandidates.push(inner);
  }

  let lastParseError: string | null = null;
  for (const candidate of fencedCandidates) {
    try {
      return JSON.parse(candidate) as unknown;
    } catch (err) {
      lastParseError = err instanceof Error ? err.message : 'Invalid JSON inside code block';
    }
  }

  // 3) Slice between outermost { ... } or [ ... ]
  const firstBrace = cleaned.indexOf('{');
  const firstBracket = cleaned.indexOf('[');
  let start = -1;
  let end = -1;

  if (firstBrace !== -1 && (firstBracket === -1 || firstBrace < firstBracket)) {
    start = firstBrace;
    end = cleaned.lastIndexOf('}');
  } else if (firstBracket !== -1) {
    start = firstBracket;
    end = cleaned.lastIndexOf(']');
  }

  if (start !== -1 && end > start) {
    const sliced = cleaned.slice(start, end + 1);
    try {
      return JSON.parse(sliced) as unknown;
    } catch (err) {
      lastParseError = err instanceof Error ? err.message : 'Malformed JSON payload';
    }
  }

  throw new Error(
    lastParseError
      ? `Could not parse valid JSON (${lastParseError}). Make sure the full JSON response was copied without truncation.`
      : 'No valid JSON object was found. Copy the complete ```json ... ``` block from your LLM response.',
  );
}

export interface NormalizedSourceRef {
  id?: string;
  title: string;
  url?: string;
  sourceType?: GuidanceSourceType;
  date?: string;
  isPlaceholderUrl: boolean;
}

export function isNonHttpTemplatePlaceholder(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const lower = raw.trim().toLowerCase();
  return (
    lower === 'https://...' ||
    lower === 'http://...' ||
    lower.includes('actual_primary_source_url') ||
    lower.includes('<url>') ||
    lower.endsWith('/...')
  );
}

export function resolveSourceRefFromMap(
  rec: Record<string, unknown>,
  sourceById: Map<string, NormalizedSourceRef>,
): NormalizedSourceRef | null {
  const rawKey =
    typeof rec.src === 'string'
      ? rec.src.trim().toLowerCase()
      : typeof rec.sourceId === 'string'
        ? rec.sourceId.trim().toLowerCase()
        : '';
  if (rawKey && sourceById.has(rawKey)) {
    return sourceById.get(rawKey) ?? null;
  }
  return null;
}

export function normalizeSourcesList(rawSources: unknown): {
  sources: GuidanceSourceCitation[];
  sourceById: Map<string, NormalizedSourceRef>;
  analystSourceCount: number;
} {
  const items = Array.isArray(rawSources) ? rawSources : [];
  const seenUrls = new Set<string>();
  const sources: GuidanceSourceCitation[] = [];
  const sourceById = new Map<string, NormalizedSourceRef>();
  let analystSourceCount = 0;

  items.forEach((src, sIdx) => {
    if (!src || typeof src !== 'object') return;
    const rec = src as Record<string, unknown>;
    const rawUrl = typeof rec.url === 'string' ? rec.url.trim() : '';
    const rawId =
      typeof rec.id === 'string' && rec.id.trim()
        ? rec.id.trim().toLowerCase()
        : `s${sIdx + 1}`;
    const srcType = rec.sourceType != null ? coerceSourceType(rec.sourceType) : undefined;
    if (srcType === 'analyst') {
      analystSourceCount++;
    }
    const srcDate =
      typeof rec.date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(rec.date.trim())
        ? rec.date.trim().slice(0, 10)
        : typeof rec.reportedDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(rec.reportedDate.trim())
          ? rec.reportedDate.trim().slice(0, 10)
          : undefined;

    const validHttp = isSafeHttpUrl(rawUrl) && !isNonHttpTemplatePlaceholder(rawUrl);
    const placeholderUrl = !validHttp || isPlaceholderUrlString(rawUrl);

    if (validHttp) {
      const safeUrl = rawUrl;
      const fallbackTitle = new URL(safeUrl).hostname;
      const title =
        typeof rec.title === 'string' && rec.title.trim()
          ? rec.title.trim().slice(0, 120)
          : fallbackTitle;
      const ref: NormalizedSourceRef = {
        id: rawId,
        title,
        url: safeUrl,
        ...(srcType ? { sourceType: srcType } : {}),
        ...(srcDate ? { date: srcDate } : {}),
        isPlaceholderUrl: placeholderUrl,
      };
      sourceById.set(rawId, ref);
      if (!sourceById.has(`s${sIdx + 1}`)) {
        sourceById.set(`s${sIdx + 1}`, ref);
      }
      if (!seenUrls.has(safeUrl) && sources.length < 12) {
        seenUrls.add(safeUrl);
        sources.push({ title, url: safeUrl });
      }
    } else if (typeof rec.title === 'string' && rec.title.trim()) {
      const ref: NormalizedSourceRef = {
        id: rawId,
        title: rec.title.trim().slice(0, 120),
        ...(srcType ? { sourceType: srcType } : {}),
        ...(srcDate ? { date: srcDate } : {}),
        isPlaceholderUrl: true,
      };
      sourceById.set(rawId, ref);
    }
  });

  return { sources, sourceById, analystSourceCount };
}

export function normalizeDriversList(params: {
  rawDrivers: unknown;
  resolvedTicker: string;
  sourceById: Map<string, NormalizedSourceRef>;
  defaultSourceUrl: string | undefined;
  sourceSummary: string;
  todayIso: string;
}): {
  drivers: GuidanceDriverReference[];
  analystSourceCount: number;
} {
  const { rawDrivers, resolvedTicker, sourceById, defaultSourceUrl, sourceSummary, todayIso } = params;
  const items = Array.isArray(rawDrivers) ? rawDrivers : [];
  const drivers: GuidanceDriverReference[] = [];
  let analystSourceCount = 0;

  items.forEach((rawDrv, idx) => {
    if (!rawDrv || typeof rawDrv !== 'object') return;
    const drv = rawDrv as Record<string, unknown>;
    const driverName = String(drv.driverName ?? drv.name ?? '').trim();
    const guidedRangeText = String(
      drv.guidedRangeText ?? drv.range ?? drv.value ?? '',
    ).trim();
    if (!driverName || !guidedRangeText) return;

    const ref = resolveSourceRefFromMap(drv, sourceById);
    const rawMetrics = Array.isArray(drv.targetMetrics)
      ? drv.targetMetrics
      : typeof drv.targetMetric === 'string'
        ? [drv.targetMetric]
        : ['sales'];
    const targetMetrics = rawMetrics
      .map(coerceMetric)
      .filter((m): m is GuidanceMetric => m !== null);

    const safeUrl =
      isSafeHttpUrl(drv.sourceUrl) && !isNonHttpTemplatePlaceholder(drv.sourceUrl)
        ? drv.sourceUrl.trim()
        : ref?.url ?? defaultSourceUrl;

    const id =
      typeof drv.id === 'string' && drv.id.trim()
        ? drv.id.trim()
        : `drv-ext-${resolvedTicker}-${idx}-${driverName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 20)}`;

    const drvSpeaker = parseSpeakerAttribution(
      typeof drv.speaker === 'string' ? drv.speaker : undefined,
      typeof drv.speakerName === 'string' ? drv.speakerName : undefined,
      typeof drv.speakerDesignation === 'string' ? drv.speakerDesignation : undefined,
    );
    const resolvedSourceType =
      drv.sourceType != null
        ? coerceSourceType(drv.sourceType)
        : ref?.sourceType ?? 'concall';
    if (drv.sourceType != null && resolvedSourceType === 'analyst' && !ref) {
      analystSourceCount++;
    }

    drivers.push({
      id,
      sectorType: coerceSectorType(drv.sectorType ?? drv.sector),
      driverName: driverName.slice(0, 100),
      guidedRangeText: guidedRangeText.slice(0, 140),
      targetMetrics: targetMetrics.length > 0 ? targetMetrics : ['sales'],
      derivationNote: String(
        drv.derivationNote ?? drv.note ?? 'Operational driver supporting top-line / margin trajectory.',
      )
        .trim()
        .slice(0, 280),
      speaker: drvSpeaker.display.slice(0, 100),
      ...(drvSpeaker.speakerName ? { speakerName: drvSpeaker.speakerName.slice(0, 80) } : {}),
      ...(drvSpeaker.speakerDesignation
        ? { speakerDesignation: drvSpeaker.speakerDesignation.slice(0, 80) }
        : {}),
      sourceType: resolvedSourceType,
      sourceDate: coerceIsoDate(drv.sourceDate ?? drv.date ?? ref?.date, todayIso),
      sourceTitle: String(drv.sourceTitle ?? ref?.title ?? sourceSummary).trim().slice(0, 120),
      ...(safeUrl ? { sourceUrl: safeUrl } : {}),
    });
  });

  return { drivers, analystSourceCount };
}

export function looksLikeSingleCompanyObject(obj: Record<string, unknown>): boolean {
  return (
    Array.isArray(obj.entries) ||
    Array.isArray(obj.drivers) ||
    (obj.targets != null && typeof obj.targets === 'object') ||
    typeof obj.salesGrowthPct === 'number' ||
    typeof obj.opmPct === 'number' ||
    typeof obj.netProfitGrowthPct === 'number' ||
    typeof obj.epsTarget === 'number' ||
    Array.isArray(obj.statements)
  );
}
