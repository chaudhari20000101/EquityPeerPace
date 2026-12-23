import type {
  GuidanceRange,
  GuidanceRevisionDirection,
  GuidanceRevisionSnapshot,
} from '../../types/financial.ts';
import { ROUND2 } from './guidanceMeta.ts';

/**
 * Parses either structured speakerName/speakerDesignation or a legacy combined `speaker`
 * string (e.g. "P. Venkatesalu, MD & CEO" or "MD & CEO") into clean parts + formatted display.
 */
export function parseSpeakerAttribution(
  rawSpeaker?: string,
  explicitName?: string,
  explicitDesignation?: string,
): { speakerName: string; speakerDesignation: string; display: string } {
  let name = (explicitName ?? '').trim();
  let designation = (explicitDesignation ?? '').trim();
  const raw = (rawSpeaker ?? '').trim();

  if (!name && !designation && raw) {
    // Split parenthetical "Name (Designation)" or comma / dot / dash separators: "Name, Designation"
    const parenMatch = raw.match(/^(.+?)\s*\(([^()]+)\)\s*$/);
    const sepMatch = !parenMatch ? raw.match(/^([^,·—–-]+?)\s*(?:,|·|—|–|\s-\s)\s*(.+)$/) : null;
    if (parenMatch) {
      name = parenMatch[1].trim();
      designation = parenMatch[2].trim();
    } else if (sepMatch) {
      name = sepMatch[1].trim();
      designation = sepMatch[2].trim();
    } else if (
      /^(?:md|ceo|cfo|coo|cto|cio|ed|chairman|promoter|management|director|president|vp|head|investor relations)/i.test(
        raw,
      )
    ) {
      designation = raw;
    } else {
      name = raw;
    }
  }

  const display =
    name && designation
      ? `${name} · ${designation}`
      : name || designation || raw || 'Management';

  return { speakerName: name, speakerDesignation: designation, display };
}

export function formatSpeakerAttribution(
  rawSpeaker?: string,
  explicitName?: string,
  explicitDesignation?: string,
): string {
  return parseSpeakerAttribution(rawSpeaker, explicitName, explicitDesignation).display;
}

/**
 * Detects Indian fiscal half-year labels ("H1 FY26", "H2 FY27E") and maps them onto their
 * ending quarter ("Sep 2025" / 2025-09-30 for H1; "Mar 2027" / 2027-03-31 for H2).
 */
export function normalizeHalfYearPeriodLabel(
  periodLabel: string,
): {
  isHalfYear: boolean;
  normalizedLabel: string;
  periodEndDate: string;
  halfLabel: string;
} | null {
  const clean = periodLabel.trim();
  const match = clean.match(/^H([12])\s*FY\s*'?(\d{2,4})E?$/i);
  if (!match) return null;
  const half = Number.parseInt(match[1], 10);
  const rawYear = Number.parseInt(match[2], 10);
  const fyYear = rawYear < 100 ? 2000 + rawYear : rawYear;
  const periodEndDate = half === 1 ? `${fyYear - 1}-09-30` : `${fyYear}-03-31`;
  const normalizedLabel = half === 1 ? `Sep ${fyYear - 1}` : `Mar ${fyYear}`;
  return {
    isHalfYear: true,
    normalizedLabel,
    periodEndDate,
    halfLabel: `H${half} FY${String(fyYear).slice(-2)}`,
  };
}

const QUALITATIVE_PHRASE_PATTERNS: { pattern: RegExp; low: number; high: number }[] = [
  { pattern: /\blow[\s-]+single[\s-]+digit/i, low: 2, high: 4 },
  { pattern: /\bmid(?:dle)?[\s-]+single[\s-]+digit/i, low: 5, high: 7 },
  { pattern: /\bhigh(?:er)?[\s-]+single[\s-]+digit/i, low: 7, high: 9 },
  { pattern: /\bsingle[\s-]+digit/i, low: 4, high: 8 },
  { pattern: /\blow(?:er)?[\s-]+(?:double[\s-]+digit|two[\s-]+digit)/i, low: 10, high: 13 },
  { pattern: /\bmid(?:dle)?[\s-]+(?:double[\s-]+digit|two[\s-]+digit)/i, low: 14, high: 17 },
  { pattern: /\bhigh(?:er)?[\s-]+(?:double[\s-]+digit|two[\s-]+digit)/i, low: 17, high: 22 },
  { pattern: /\b(?:double[\s-]+digit|two[\s-]+digit)/i, low: 10, high: 15 },
  { pattern: /\blow(?:er)?[\s-]+teens?\b/i, low: 11, high: 13 },
  { pattern: /\bmid[\s-]+teens?\b/i, low: 14, high: 16 },
  { pattern: /\bhigh(?:er)?[\s-]+teens?\b/i, low: 17, high: 19 },
  { pattern: /\bearly[\s-]+twenties\b/i, low: 20, high: 23 },
  { pattern: /\bmid[\s-]+twenties\b/i, low: 24, high: 26 },
  { pattern: /\bhigh[\s-]+twenties\b/i, low: 27, high: 29 },
  { pattern: /\bflat(?:tish)?\b/i, low: -1, high: 1 },
];

/**
 * Normalizes a Low/Mid/High triplet so low <= mid <= high with clean 2-decimal precision.
 */
export function normalizeGuidanceRange(
  lowInput: number,
  highInput: number,
  midInput?: number | null,
  rawPhrase?: string,
): GuidanceRange {
  const low = ROUND2(Math.min(lowInput, highInput));
  const high = ROUND2(Math.max(lowInput, highInput));
  const rawMid =
    typeof midInput === 'number' && Number.isFinite(midInput)
      ? Math.max(low, Math.min(high, midInput))
      : (low + high) / 2;
  const mid = ROUND2(rawMid);
  return {
    low,
    mid,
    high,
    ...(rawPhrase && rawPhrase.trim() ? { rawPhrase: rawPhrase.trim() } : {}),
  };
}

/**
 * Transparently converts qualitative Indian corporate guidance phrasing (e.g., "low double-digit",
 * "high single-digit", "mid-teens", "20-25%", "~18%") into an editable Low/Mid/High range while
 * retaining the original verbatim phrase.
 */
export function parseQualitativeGuidancePhrase(input: string): GuidanceRange | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // 1) Explicit numeric range: "20-25%", "14.5 to 16.5%", "18 - 22"
  const rangeMatch = trimmed.match(
    /(-?\d+(?:\.\d+)?)\s*%?\s*(?:to|–|—|-)\s*(-?\d+(?:\.\d+)?)\s*%?/i,
  );
  if (rangeMatch) {
    const a = Number.parseFloat(rangeMatch[1]);
    const b = Number.parseFloat(rangeMatch[2]);
    if (Number.isFinite(a) && Number.isFinite(b)) {
      return normalizeGuidanceRange(a, b, null, trimmed);
    }
  }

  // 2) Qualitative standard phrases
  for (const entry of QUALITATIVE_PHRASE_PATTERNS) {
    if (entry.pattern.test(trimmed)) {
      return normalizeGuidanceRange(entry.low, entry.high, null, trimmed);
    }
  }

  // 3) Approximate single figure: "~20%", "around 15%", "approx 18%"
  const approxMatch = trimmed.match(/(?:~|around|approx\.?|nearly|about)\s*(-?\d+(?:\.\d+)?)\s*%?/i);
  if (approxMatch) {
    const center = Number.parseFloat(approxMatch[1]);
    if (Number.isFinite(center)) {
      const band = Math.abs(center) >= 10 ? 1 : 0.5;
      return normalizeGuidanceRange(center - band, center + band, center, trimmed);
    }
  }

  // 4) "20%+" / "at least 20%" / "above 18%"
  const floorMatch = trimmed.match(/(?:at least|above|over|min\.?)\s*(-?\d+(?:\.\d+)?)\s*%?|(-?\d+(?:\.\d+)?)\s*%\s*\+/i);
  if (floorMatch) {
    const floor = Number.parseFloat(floorMatch[1] ?? floorMatch[2]);
    if (Number.isFinite(floor)) {
      const spread = Math.abs(floor) >= 10 ? 3 : 1.5;
      return normalizeGuidanceRange(floor, floor + spread, floor + spread / 2, trimmed);
    }
  }

  // 5) Plain single number: "16%" or "16.5"
  const exactMatch = trimmed.match(/^(-?\d+(?:\.\d+)?)\s*%?$/);
  if (exactMatch) {
    const val = Number.parseFloat(exactMatch[1]);
    if (Number.isFinite(val)) {
      return normalizeGuidanceRange(val, val, val, trimmed);
    }
  }

  return null;
}

/**
 * Classifies how management revised a target range from a prior snapshot to a newer snapshot.
 */
export function classifyRevisionDirection(
  prev: Pick<GuidanceRange, 'low' | 'mid' | 'high'> | null,
  next: Pick<GuidanceRange, 'low' | 'mid' | 'high'>,
): GuidanceRevisionDirection {
  if (!prev) return 'initial';

  const midDelta = next.mid - prev.mid;
  const tol = Math.max(0.15, Math.abs(prev.mid) * 0.01);

  if (midDelta > tol) return 'raised';
  if (midDelta < -tol) return 'lowered';

  const prevSpread = Math.max(0, prev.high - prev.low);
  const nextSpread = Math.max(0, next.high - next.low);
  const spreadTol = Math.max(0.15, prevSpread * 0.08);

  if (prevSpread - nextSpread > spreadTol) return 'narrowed';
  if (nextSpread - prevSpread > spreadTol) return 'widened';
  return 'reiterated';
}

/**
 * Sorts revision snapshots chronologically and recomputes each snapshot's direction relative
 * to the immediately preceding snapshot.
 */
export function recomputeRevisionDirections(
  revisions: GuidanceRevisionSnapshot[],
): GuidanceRevisionSnapshot[] {
  const sorted = [...revisions].sort((a, b) =>
    a.reportedDate.localeCompare(b.reportedDate),
  );
  return sorted.map((rev, idx) => {
    const prev = idx > 0 ? sorted[idx - 1] : null;
    return {
      ...rev,
      direction: classifyRevisionDirection(prev, rev),
    };
  });
}
