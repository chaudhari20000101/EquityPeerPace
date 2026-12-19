import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  FileCode2,
  FileDown,
  History,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  CompanyPeerData,
  GuidanceArchiveSnapshot,
  GuidanceBasis,
  GuidanceCredibilitySummary,
  GuidanceDriverReference,
  GuidanceDriverSector,
  GuidanceFrequency,
  GuidanceMetric,
  GuidancePeriodEntry,
  GuidanceRevisionDirection,
  GuidanceSourceType,
  GuidanceValueType,
  GuidanceVerdict,
  ManagementGuidance,
} from '../types/financial.ts';
import {
  ALL_GUIDANCE_METRICS,
  GUIDANCE_METRIC_META,
  GUIDANCE_SOURCE_LABELS,
  computeGuidanceDriftSeries,
  computeGuidanceReliabilityHeatmap,
  evaluateEntryPromiseVsDelivery,
  formatSpeakerAttribution,
  getGuidanceMetricLabel,
  getGuidanceMetricShortLabel,
  getGuidanceSourceLabel,
  isLowerBetterMetric,
  normalizeGuidanceRange,
  normalizeHalfYearPeriodLabel,
  parseQualitativeGuidancePhrase,
  recomputeRevisionDirections,
  resolveGuidancePeriodDate,
} from '../utils/guidance.ts';
import {
  formatCrores,
  formatCurrencyInr,
  formatIndianNumber,
  formatPercent,
  getPeerColor,
} from '../utils/formatters.ts';
import { parsePeriodEndMs } from '../utils/valuation.ts';
import {
  GuidanceReliabilityHeatmap,
  PeerGuidanceSummaryCard,
} from './GuidanceReliabilityHeatmap.tsx';
import { GuidanceScorecardMatrix } from './GuidanceScorecardMatrix.tsx';
import { GuidanceDriftChart } from './GuidanceDriftChart.tsx';
import { useTheme } from '../context/ThemeContext.tsx';

export interface NewGuidanceEntryInput {
  metric: GuidanceMetric;
  frequency: GuidanceFrequency;
  periodLabel: string;
  valueType: GuidanceValueType;
  guidanceBasis: GuidanceBasis;
  derivationBasis?: string;
  low: number;
  mid: number;
  high: number;
  rawPhrase?: string;
  asOfQuarter: string;
  reportedDate: string;
  speaker: string;
  speakerName?: string;
  speakerDesignation?: string;
  sourceType: GuidanceSourceType;
  sourceTitle: string;
  sourceUrl?: string;
  quote: string;
  derivedFromDriverIds: string[];
}

export interface NewGuidanceDriverInput {
  sectorType: GuidanceDriverSector;
  driverName: string;
  guidedRangeText: string;
  targetMetrics: GuidanceMetric[];
  derivationNote: string;
  speaker: string;
  speakerName?: string;
  speakerDesignation?: string;
  sourceType: GuidanceSourceType;
  sourceDate: string;
  sourceTitle: string;
  sourceUrl?: string;
}

interface GuidanceSectionProps {
  peers: CompanyPeerData[];
  guidanceByTicker: Record<string, ManagementGuidance>;
  credibilityByTicker: Record<string, GuidanceCredibilitySummary>;
  guidanceLoading: Record<string, boolean>;
  guidanceErrors: Record<string, string>;
  focalTicker: string | null;
  onFocusPeer: (ticker: string) => void;
  onFetchGuidance: (peer: CompanyPeerData, refresh?: boolean) => void;
  onAddGuidanceEntry: (peer: CompanyPeerData, input: NewGuidanceEntryInput) => void;
  onDeleteGuidanceEntry: (ticker: string, entryId: string) => void;
  onAddGuidanceDriver: (peer: CompanyPeerData, input: NewGuidanceDriverInput) => void;
  onDeleteGuidanceDriver: (ticker: string, driverId: string) => void;
  onOpenGuidanceTrail: (ticker: string, entryId: string) => void;
  onExportGuidanceJson: () => void;
  onExportGuidancePdf?: (
    peer: CompanyPeerData,
  ) => Promise<{ filename: string; snapshotCount: number } | void> | void;
  onImportGuidanceJson: (rawJsonText: string) => { importedCount: number };
  onOpenExternalPrompt: (ticker?: string, reason?: string) => void;
  externalNotice?: { kind: 'success' | 'error'; message: string } | null;
  onDismissExternalNotice?: () => void;
  archivedSnapshots?: GuidanceArchiveSnapshot[];
  onLoadSnapshots?: (ticker: string) => void;
  onRestoreSnapshot?: (ticker: string, snapshotId: string) => void;
  isAdmin?: boolean;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

type WorkbenchTab = 'ranges' | 'drivers' | 'revisions';
type GuidanceOverviewMode = 'cards' | 'scorecard';
type BasisFilter = 'all' | 'direct' | 'estimated';

const SECTOR_LABELS: Record<GuidanceDriverSector, string> = {
  retail: 'Retail',
  manufacturing: 'Mfg / Chem / EMS',
  it_banks: 'IT / Banks',
  general: 'General',
};

const VALUE_TYPE_LABELS: Record<GuidanceValueType, string> = {
  growth_pct: 'YoY Growth (%)',
  margin_pct: 'Rate / Margin (%)',
  absolute_cr: 'Absolute (₹ Cr)',
  eps_inr: 'EPS (₹)',
  days: 'Days',
};

const SOURCE_TYPE_OPTIONS: GuidanceSourceType[] = [
  'concall',
  'ppt',
  'business_update',
  'quarterly_report',
  'annual_report',
  'filing',
  'analyst',
];

const SECTOR_DRIVER_TEMPLATES: Record<
  GuidanceDriverSector,
  { name: string; placeholder: string; metrics: GuidanceMetric[]; note: string }[]
> = {
  retail: [
    {
      name: 'Store Additions',
      placeholder: 'e.g. 200-240 net new stores in FY27',
      metrics: ['sales'],
      note: 'Store footprint expansion drives incremental revenue runway.',
    },
    {
      name: 'SSSG % (Like-for-Like)',
      placeholder: 'e.g. high single-digit / 8-10% LFL',
      metrics: ['sales', 'opm'],
      note: 'Same-store sales growth lifts top-line and operating leverage.',
    },
    {
      name: 'Revenue per Sq.Ft',
      placeholder: 'e.g. ₹14,500–₹15,200 / sq.ft',
      metrics: ['sales'],
      note: 'Store throughput productivity multiplied by total retail area.',
    },
  ],
  manufacturing: [
    {
      name: 'Capex & Asset Turn',
      placeholder: 'e.g. ₹1,200 Cr capex at 2.0–2.2x asset turn',
      metrics: ['sales', 'opm'],
      note: 'New gross block capitalization translates into incremental revenue over 12–18 months.',
    },
    {
      name: 'Capacity Ramp-up',
      placeholder: 'e.g. 75–85% utilization by Q4 FY27',
      metrics: ['sales', 'opm'],
      note: 'Higher plant utilization improves fixed-cost absorption and EBITDA margin.',
    },
    {
      name: 'Order Book Visibility',
      placeholder: 'e.g. ₹8,500 Cr executable over 18 months',
      metrics: ['sales', 'net_profit'],
      note: 'Executable backlog anchors forward revenue growth floor.',
    },
  ],
  it_banks: [
    {
      name: 'Deal TCV / Bookings',
      placeholder: 'e.g. $2.2B–$2.5B quarterly TCV',
      metrics: ['sales'],
      note: 'Large deal ramp-ups flow directly into forward constant-currency revenue.',
    },
    {
      name: 'Credit Growth & NIM %',
      placeholder: 'e.g. 15–17% loan growth, 3.8–4.0% NIM',
      metrics: ['sales', 'opm'],
      note: 'Loan book expansion and net interest margin govern NII and core profitability.',
    },
    {
      name: 'Credit Cost (bps)',
      placeholder: 'e.g. 45–55 bps benign credit cost',
      metrics: ['net_profit', 'eps'],
      note: 'Stable provisioning directly protects PAT and ROE trajectory.',
    },
  ],
  general: [
    {
      name: 'Volume / Pricing Mix',
      placeholder: 'e.g. 12–15% volume growth, flat realizations',
      metrics: ['sales', 'opm'],
      note: 'Volume expansion with stable realizations drives revenue and margin stability.',
    },
  ],
};

function formatRangeVal(val: number, valueType: GuidanceValueType): string {
  if (valueType === 'growth_pct') return formatPercent(val, 1, true);
  if (valueType === 'margin_pct') return formatPercent(val, 1);
  if (valueType === 'eps_inr') return formatCurrencyInr(val, 1);
  if (valueType === 'days') return `${formatIndianNumber(val, 0)} d`;
  return formatCrores(val, 0);
}

function formatActualVal(val: number, metric: GuidanceMetric): string {
  if (metric === 'opm' || metric === 'gross_npa' || metric === 'net_npa') {
    return formatPercent(val, 1);
  }
  if (metric === 'eps') return formatCurrencyInr(val, 1);
  if (metric === 'inventory_days') return `${formatIndianNumber(val, 0)} days`;
  return formatCrores(val, 0);
}

function directionDisplay(
  dir: GuidanceRevisionDirection,
  metric: GuidanceMetric = 'sales',
): {
  text: string;
  className: string;
} {
  const lowerBetter = isLowerBetterMetric(metric);
  switch (dir) {
    case 'raised':
      return {
        text: '↑ Raised',
        className: lowerBetter
          ? 'text-red-700 dark:text-red-400'
          : 'text-emerald-700 dark:text-emerald-400',
      };
    case 'lowered':
      return {
        text: '↓ Lowered',
        className: lowerBetter
          ? 'text-emerald-700 dark:text-emerald-400'
          : 'text-red-700 dark:text-red-400',
      };
    case 'narrowed':
      return { text: '↔ Narrowed', className: 'text-blue-700 dark:text-blue-400' };
    case 'widened':
      return { text: '↔ Widened', className: 'text-amber-700 dark:text-amber-400' };
    case 'reiterated':
      return { text: '→ Reiterated', className: 'text-slate-600 dark:text-slate-400' };
    default:
      return { text: '• Initial', className: 'text-slate-500 dark:text-slate-400' };
  }
}

function verdictDisplay(verdict: GuidanceVerdict): { text: string; className: string } {
  switch (verdict) {
    case 'beat':
      return { text: 'Beat', className: 'text-emerald-700 dark:text-emerald-400' };
    case 'in_range':
      return { text: 'In-Range', className: 'text-blue-700 dark:text-blue-400' };
    case 'missed':
      return { text: 'Missed', className: 'text-red-700 dark:text-red-400' };
    default:
      return { text: 'Forward', className: 'text-slate-600 dark:text-slate-400' };
  }
}

export function GuidanceSection({
  peers,
  guidanceByTicker,
  credibilityByTicker,
  guidanceLoading,
  guidanceErrors,
  focalTicker,
  onFocusPeer,
  onFetchGuidance,
  onAddGuidanceEntry,
  onDeleteGuidanceEntry,
  onAddGuidanceDriver,
  onDeleteGuidanceDriver,
  onOpenGuidanceTrail,
  onExportGuidanceJson,
  onExportGuidancePdf,
  onImportGuidanceJson,
  onOpenExternalPrompt,
  externalNotice,
  onDismissExternalNotice,
  archivedSnapshots = [],
  onLoadSnapshots,
  onRestoreSnapshot,
  isAdmin = false,
  isCollapsed = false,
  onToggleCollapse,
}: GuidanceSectionProps) {
  const { isDark } = useTheme();
  const activePeer =
    peers.find((p) => p.ticker === focalTicker) ?? peers[0] ?? null;

  const [overviewMode, setOverviewMode] = useState<GuidanceOverviewMode>('cards');
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('ranges');
  const [basisFilter, setBasisFilter] = useState<BasisFilter>('all');
  const [showAddRangeForm, setShowAddRangeForm] = useState(false);
  const [showAddDriverForm, setShowAddDriverForm] = useState(false);
  const [showSnapshotsPanel, setShowSnapshotsPanel] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [importNotice, setImportNotice] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Add Guidance Range form state
  const [metric, setMetric] = useState<GuidanceMetric>('sales');
  const [frequency, setFrequency] = useState<GuidanceFrequency>('yearly');
  const [periodLabel, setPeriodLabel] = useState('FY27E');
  const [valueType, setValueType] = useState<GuidanceValueType>('growth_pct');
  const [guidanceBasis, setGuidanceBasis] = useState<GuidanceBasis>('direct');
  const [derivationBasis, setDerivationBasis] = useState('');
  const [rawPhrase, setRawPhrase] = useState('');
  const [lowStr, setLowStr] = useState('');
  const [midStr, setMidStr] = useState('');
  const [highStr, setHighStr] = useState('');
  const [asOfQuarter, setAsOfQuarter] = useState('Q1 FY27');
  const [reportedDate, setReportedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [speakerName, setSpeakerName] = useState('');
  const [speakerDesignation, setSpeakerDesignation] = useState('');
  const [sourceType, setSourceType] = useState<GuidanceSourceType>('concall');
  const [sourceTitle, setSourceTitle] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [quote, setQuote] = useState('');
  const [selectedDriverIds, setSelectedDriverIds] = useState<string[]>([]);
  const [rangeFormError, setRangeFormError] = useState<string | null>(null);

  // Add Unit Driver form state
  const [driverSector, setDriverSector] = useState<GuidanceDriverSector>('retail');
  const [driverName, setDriverName] = useState('');
  const [driverRangeText, setDriverRangeText] = useState('');
  const [driverMetrics, setDriverMetrics] = useState<GuidanceMetric[]>(['sales']);
  const [driverNote, setDriverNote] = useState('');
  const [driverSpeakerName, setDriverSpeakerName] = useState('');
  const [driverSpeakerDesignation, setDriverSpeakerDesignation] = useState('');
  const [driverSourceType, setDriverSourceType] = useState<GuidanceSourceType>('concall');
  const [driverSourceDate, setDriverSourceDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [driverSourceTitle, setDriverSourceTitle] = useState('');
  const [driverSourceUrl, setDriverSourceUrl] = useState('');
  const [driverFormError, setDriverFormError] = useState<string | null>(null);

  // Build helpful quick-period suggestions (last 4 reported quarters + next 3 FYs)
  const periodSuggestions = useMemo(() => {
    if (!activePeer) return { quarters: [] as string[], years: ['FY26E', 'FY27E', 'FY28E'] };
    const qCols = activePeer.screener.quarters.columns
      .filter((c) => parsePeriodEndMs(c) !== null)
      .slice(-4);

    const fyCols = activePeer.screener.profitLoss.columns
      .map((c) => parsePeriodEndMs(c))
      .filter((ms): ms is number => ms !== null);
    const maxFyYear =
      fyCols.length > 0
        ? new Date(Math.max(...fyCols)).getUTCFullYear()
        : new Date().getUTCFullYear();
    const shortYr = (y: number) => `FY${String(y).slice(-2)}E`;
    return {
      quarters: qCols,
      years: [shortYr(maxFyYear + 1), shortYr(maxFyYear + 2), shortYr(maxFyYear + 3)],
    };
  }, [activePeer]);

  const activeGuidance = activePeer ? guidanceByTicker[activePeer.ticker] ?? null : null;
  const activeCredibility = activePeer ? credibilityByTicker[activePeer.ticker] ?? null : null;
  const isFetching = activePeer ? Boolean(guidanceLoading[activePeer.ticker]) : false;
  const errorMsg = activePeer ? guidanceErrors[activePeer.ticker] ?? null : null;

  const heatmapByTicker = useMemo(() => {
    const map: Record<string, ReturnType<typeof computeGuidanceReliabilityHeatmap>> = {};
    for (const peer of peers) {
      map[peer.ticker] = computeGuidanceReliabilityHeatmap(
        peer,
        guidanceByTicker[peer.ticker] ?? null,
      );
    }
    return map;
  }, [peers, guidanceByTicker]);

  const activeHeatmap = activePeer ? heatmapByTicker[activePeer.ticker] ?? null : null;

  const activeDrift = useMemo(() => {
    if (!activePeer) return null;
    return computeGuidanceDriftSeries(
      activePeer,
      guidanceByTicker[activePeer.ticker] ?? null,
    );
  }, [activePeer, guidanceByTicker]);

  const entries: GuidancePeriodEntry[] = useMemo(() => {
    if (!activeGuidance) return [];
    return [...activeGuidance.entries].sort((a, b) =>
      a.periodEndDate.localeCompare(b.periodEndDate),
    );
  }, [activeGuidance]);

  const drivers: GuidanceDriverReference[] = activeGuidance?.drivers ?? [];

  // Build ordered unique "As-Of Quarter" columns for the Q1 -> Q4 Revision Trail Matrix tab
  const revisionMatrixColumns = useMemo(() => {
    const colOrder = new Map<string, string>();
    for (const entry of entries) {
      const revs = recomputeRevisionDirections(entry.revisions);
      for (const rev of revs) {
        const existingDate = colOrder.get(rev.asOfQuarter);
        if (!existingDate || rev.reportedDate < existingDate) {
          colOrder.set(rev.asOfQuarter, rev.reportedDate);
        }
      }
    }
    return Array.from(colOrder.entries())
      .sort((a, b) => a[1].localeCompare(b[1]))
      .map(([quarter]) => quarter);
  }, [entries]);

  if (!activePeer) return null;

  const handleMetricChange = (nextMetric: GuidanceMetric) => {
    setMetric(nextMetric);
    const meta = GUIDANCE_METRIC_META[nextMetric];
    setValueType(meta.defaultValueType);
    if (meta.defaultFrequency !== frequency) {
      setFrequency(meta.defaultFrequency);
      if (meta.defaultFrequency === 'quarterly' && periodSuggestions.quarters.length > 0) {
        setPeriodLabel(periodSuggestions.quarters[periodSuggestions.quarters.length - 1]);
      } else if (meta.defaultFrequency === 'yearly' && periodSuggestions.years.length > 0) {
        setPeriodLabel(periodSuggestions.years[0]);
      }
    }
  };

  const handleFrequencyChange = (nextFreq: GuidanceFrequency) => {
    setFrequency(nextFreq);
    if (nextFreq === 'quarterly' && periodSuggestions.quarters.length > 0) {
      setPeriodLabel(periodSuggestions.quarters[periodSuggestions.quarters.length - 1]);
    } else if (nextFreq === 'yearly' && periodSuggestions.years.length > 0) {
      setPeriodLabel(periodSuggestions.years[0]);
    }
  };

  const handleLogQuarterCell = (targetMetric: GuidanceMetric, targetQuarterLabel: string) => {
    setMetric(targetMetric);
    setFrequency('quarterly');
    setPeriodLabel(targetQuarterLabel);
    setValueType(GUIDANCE_METRIC_META[targetMetric].defaultValueType);
    setShowAddDriverForm(false);
    setShowAddRangeForm(true);
    setRangeFormError(null);
  };

  const handlePhraseInputChange = (val: string) => {
    setRawPhrase(val);
    const parsed = parseQualitativeGuidancePhrase(val);
    if (parsed) {
      setLowStr(String(parsed.low));
      setMidStr(String(parsed.mid));
      setHighStr(String(parsed.high));
    }
  };

  const handleRangeSubmit = (e: FormEvent) => {
    e.preventDefault();
    const lowNum = Number.parseFloat(lowStr);
    const highNum = Number.parseFloat(highStr);
    const midNum = midStr.trim() ? Number.parseFloat(midStr) : null;

    if (!periodLabel.trim()) {
      setRangeFormError('Enter a target period (e.g., Sep 2025, FY27E, FY28E).');
      return;
    }
    if (!Number.isFinite(lowNum) || !Number.isFinite(highNum)) {
      setRangeFormError('Enter numeric Low and High bounds (or type a phrase like "low double-digit").');
      return;
    }

    const halfYear = normalizeHalfYearPeriodLabel(periodLabel.trim());
    const effectivePeriodLabel = halfYear ? halfYear.normalizedLabel : periodLabel.trim();
    const effectiveFrequency: GuidanceFrequency = halfYear ? 'quarterly' : frequency;
    const effectiveBasis: GuidanceBasis = halfYear ? 'estimated' : guidanceBasis;
    const effectiveDerivation =
      derivationBasis.trim() ||
      (halfYear
        ? `Estimated for ending quarter (${halfYear.normalizedLabel}) from ${halfYear.halfLabel} guidance.`
        : undefined);

    if (effectiveBasis === 'estimated' && !effectiveDerivation) {
      setRangeFormError(
        'For Estimated / Derived guidance, briefly note how the range was derived in Derivation Basis.',
      );
      return;
    }

    const norm = normalizeGuidanceRange(lowNum, highNum, midNum, rawPhrase.trim() || undefined);
    const cleanUrl = sourceUrl.trim();
    const safeUrl = cleanUrl && /^https?:\/\//i.test(cleanUrl) ? cleanUrl : undefined;
    const formattedSpeaker = formatSpeakerAttribution(
      undefined,
      speakerName,
      speakerDesignation,
    );

    onAddGuidanceEntry(activePeer, {
      metric,
      frequency: effectiveFrequency,
      periodLabel: effectivePeriodLabel,
      valueType,
      guidanceBasis: effectiveBasis,
      ...(effectiveDerivation ? { derivationBasis: effectiveDerivation } : {}),
      low: norm.low,
      mid: norm.mid,
      high: norm.high,
      ...(norm.rawPhrase ? { rawPhrase: norm.rawPhrase } : {}),
      asOfQuarter: asOfQuarter.trim() || 'Q1',
      reportedDate: reportedDate || new Date().toISOString().slice(0, 10),
      speaker: formattedSpeaker,
      ...(speakerName.trim() ? { speakerName: speakerName.trim() } : {}),
      ...(speakerDesignation.trim()
        ? { speakerDesignation: speakerDesignation.trim() }
        : {}),
      sourceType,
      sourceTitle:
        sourceTitle.trim() ||
        `${asOfQuarter.trim() || 'Call'} ${GUIDANCE_SOURCE_LABELS[sourceType]}`,
      ...(safeUrl ? { sourceUrl: safeUrl } : {}),
      quote:
        quote.trim() ||
        norm.rawPhrase ||
        `${effectivePeriodLabel} guided ${norm.low}–${norm.high}`,
      derivedFromDriverIds: selectedDriverIds,
    });

    setRangeFormError(null);
    setRawPhrase('');
    setDerivationBasis('');
    setGuidanceBasis('direct');
    setLowStr('');
    setMidStr('');
    setHighStr('');
    setSpeakerName('');
    setSpeakerDesignation('');
    setSourceTitle('');
    setSourceUrl('');
    setQuote('');
    setSelectedDriverIds([]);
    setShowAddRangeForm(false);
    setActiveTab('ranges');
  };

  const handleDriverSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!driverName.trim() || !driverRangeText.trim()) {
      setDriverFormError('Enter both a driver name and guided range/value.');
      return;
    }

    const cleanUrl = driverSourceUrl.trim();
    const safeUrl = cleanUrl && /^https?:\/\//i.test(cleanUrl) ? cleanUrl : undefined;
    const formattedDriverSpeaker = formatSpeakerAttribution(
      undefined,
      driverSpeakerName,
      driverSpeakerDesignation,
    );

    onAddGuidanceDriver(activePeer, {
      sectorType: driverSector,
      driverName: driverName.trim(),
      guidedRangeText: driverRangeText.trim(),
      targetMetrics: driverMetrics.length > 0 ? driverMetrics : ['sales'],
      derivationNote:
        driverNote.trim() ||
        'Operational unit driver directly feeding top-line or margin guidance.',
      speaker: formattedDriverSpeaker,
      ...(driverSpeakerName.trim() ? { speakerName: driverSpeakerName.trim() } : {}),
      ...(driverSpeakerDesignation.trim()
        ? { speakerDesignation: driverSpeakerDesignation.trim() }
        : {}),
      sourceType: driverSourceType,
      sourceDate: driverSourceDate || new Date().toISOString().slice(0, 10),
      sourceTitle: driverSourceTitle.trim() || `${GUIDANCE_SOURCE_LABELS[driverSourceType]}`,
      ...(safeUrl ? { sourceUrl: safeUrl } : {}),
    });

    setDriverFormError(null);
    setDriverName('');
    setDriverRangeText('');
    setDriverNote('');
    setDriverSpeakerName('');
    setDriverSpeakerDesignation('');
    setDriverSourceTitle('');
    setDriverSourceUrl('');
    setShowAddDriverForm(false);
    setActiveTab('drivers');
  };

  const handleFileImport = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = typeof reader.result === 'string' ? reader.result : '';
        const { importedCount } = onImportGuidanceJson(text);
        setImportNotice({
          kind: 'success',
          message: `Imported guidance records for ${importedCount} ${
            importedCount === 1 ? 'company' : 'companies'
          } into local storage.`,
        });
      } catch (err) {
        setImportNotice({
          kind: 'error',
          message: err instanceof Error ? err.message : 'Unable to parse imported JSON file.',
        });
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  const metCount =
    (activeCredibility?.beatCount ?? 0) + (activeCredibility?.inRangeCount ?? 0);
  const evalCount = activeCredibility?.evaluatedCount ?? 0;

  return (
    <section
      id="guidance"
      aria-label="Management guidance range tracker and revision workbench"
      className="space-y-4 scroll-mt-28"
    >
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="flex items-start gap-2 min-w-0">
          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              data-testid="collapse-section-guidance-btn"
              aria-expanded={!isCollapsed}
              title={isCollapsed ? 'Expand Guidance section' : 'Collapse Guidance section'}
              className="mt-0.5 p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer shrink-0"
            >
              {isCollapsed ? (
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
          )}
          <div className="min-w-0">
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              Management Guidance &amp; Revision Tracker
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isCollapsed
                ? `Collapsed · ${peers.length} ${peers.length === 1 ? 'peer' : 'peers'} (${
                    Object.keys(guidanceByTicker).filter((t) =>
                      peers.some((p) => p.ticker === t && (guidanceByTicker[t]?.entries.length ?? 0) > 0),
                    ).length
                  } guided)`
                : 'Track Low / Mid / High ranges (past 4 quarters vs. actuals & up to 3 years forward), 4-quarter reliability heatmaps, actual-vs-midpoint drift trends, unit drivers, and Q1→Q4 revision trails'}
            </p>
          </div>
        </div>

        {!isCollapsed && (
          <div
            className="inline-flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md self-start sm:self-auto shrink-0"
            role="group"
            aria-label="Guidance peer comparison view mode"
          >
            <button
              type="button"
              data-testid="guidance-view-cards-btn"
              onClick={() => setOverviewMode('cards')}
              className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                overviewMode === 'cards'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Peer Cards
            </button>
            <button
              type="button"
              data-testid="guidance-view-scorecard-btn"
              onClick={() => setOverviewMode('scorecard')}
              className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                overviewMode === 'scorecard'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Cross-Peer Scorecard
            </button>
          </div>
        )}
      </div>

      {!isCollapsed && (
        <>
          {overviewMode === 'scorecard' ? (
            <GuidanceScorecardMatrix
              peers={peers}
              guidanceByTicker={guidanceByTicker}
              focalTicker={activePeer.ticker}
              onFocusPeer={onFocusPeer}
              onOpenGuidanceTrail={onOpenGuidanceTrail}
            />
          ) : (
            <div
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
              role="tablist"
              aria-label="Select company guidance card"
              data-testid="peer-guidance-cards-grid"
            >
              {peers.map((peer, idx) => {
                const heatmap = heatmapByTicker[peer.ticker];
                const entryCount = guidanceByTicker[peer.ticker]?.entries.length ?? 0;
                return (
                  <PeerGuidanceSummaryCard
                    key={peer.ticker}
                    peer={peer}
                    peerColor={getPeerColor(idx, isDark)}
                    entryCount={entryCount}
                    heatmap={heatmap}
                    isSelected={peer.ticker === activePeer.ticker}
                    onSelect={() => onFocusPeer(peer.ticker)}
                  />
                );
              })}
            </div>
          )}

          {/* Main Workbench Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
        {/* Top Action & Credibility Strip */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-slate-50/50 dark:bg-slate-800/40">
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                {activePeer.companyName}
              </h3>
              <span className="font-mono text-xs font-semibold text-slate-600 dark:text-slate-400">
                {activePeer.ticker}
              </span>
              {activeGuidance?.horizonLabel && (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  · Horizon {activeGuidance.horizonLabel}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 dark:text-slate-400 mt-1">
              <span>
                Style:{' '}
                <strong
                  className={
                    activeCredibility?.managementStyle === 'Conservative'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : activeCredibility?.managementStyle === 'Accurate'
                        ? 'text-blue-700 dark:text-blue-400'
                        : activeCredibility?.managementStyle === 'Aggressive'
                          ? 'text-red-700 dark:text-red-400'
                          : 'text-slate-800 dark:text-slate-200'
                  }
                >
                  {activeCredibility?.managementStyle ?? 'Unrated'}
                </strong>
              </span>
              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="font-mono tabular-nums">
                Past Delivery:{' '}
                <strong className="text-slate-900 dark:text-slate-100">
                  {evalCount > 0 ? `${metCount}/${evalCount} Met or Beat` : 'Not evaluated yet'}
                </strong>
              </span>
              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                ·
              </span>
              <span>
                Revision Trend:{' '}
                <strong
                  className={
                    activeCredibility?.netRevisionTrend === 'raised'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : activeCredibility?.netRevisionTrend === 'lowered'
                        ? 'text-red-700 dark:text-red-400'
                        : 'text-slate-800 dark:text-slate-200'
                  }
                >
                  {activeCredibility?.netRevisionTrend === 'raised'
                    ? '↑ Raised'
                    : activeCredibility?.netRevisionTrend === 'lowered'
                      ? '↓ Lowered'
                      : activeCredibility?.netRevisionTrend === 'steady'
                        ? '→ Steady'
                        : '—'}
                </strong>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onFetchGuidance(activePeer, Boolean(activeGuidance))}
              disabled={isFetching}
              data-testid="search-guidance-btn"
              title="Admin only: Re-fetches AI guidance (archives previous AI snapshot & keeps all manual/document entries)"
              className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 border border-transparent dark:border-blue-800/80 disabled:opacity-50 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              {isFetching ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{activeGuidance ? 'Refetch AI Guidance' : 'Search Guidance'}</span>
            </button>

            {onLoadSnapshots && (
              <button
                type="button"
                onClick={() => {
                  const next = !showSnapshotsPanel;
                  setShowSnapshotsPanel(next);
                  if (next) onLoadSnapshots(activePeer.ticker);
                }}
                data-testid="guidance-snapshots-btn"
                title="View archived prior AI guidance snapshots saved before AI refetches"
                className={`inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                  showSnapshotsPanel
                    ? 'bg-slate-900 dark:bg-slate-100 border-slate-900 dark:border-slate-100 text-white dark:text-slate-950'
                    : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
              >
                <History className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  AI Snapshots{archivedSnapshots.length > 0 ? ` (${archivedSnapshots.length})` : ''}
                </span>
              </button>
            )}

            <button
              type="button"
              data-testid="open-llm-prompt-btn"
              onClick={() => onOpenExternalPrompt(activePeer.ticker, errorMsg ?? undefined)}
              title="Generate a detailed web-search prompt for ChatGPT, Perplexity, Gemini, or Claude and import the JSON result"
              className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileCode2 className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
              <span>LLM Prompt &amp; Import</span>
            </button>

            <button
              type="button"
              data-testid="add-guidance-range-btn"
              onClick={() => {
                setShowAddDriverForm(false);
                setShowAddRangeForm((v) => !v);
              }}
              className="inline-flex items-center gap-1 h-8 px-3 text-xs font-semibold text-white dark:text-slate-950 bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Range</span>
            </button>

            <button
              type="button"
              data-testid="add-guidance-driver-btn"
              onClick={() => {
                setShowAddRangeForm(false);
                setShowAddDriverForm((v) => !v);
              }}
              className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Driver</span>
            </button>

            <div className="inline-flex items-center rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 divide-x divide-slate-200 dark:divide-slate-700 overflow-hidden">
              <button
                type="button"
                data-testid="export-guidance-pdf-btn"
                disabled={exportingPdf}
                onClick={() => {
                  if (exportingPdf) return;
                  setExportingPdf(true);
                  setImportNotice(null);
                  void (async () => {
                    try {
                      if (onExportGuidancePdf) {
                        const result = await onExportGuidancePdf(activePeer);
                        const fileLabel = result?.filename
                          ? ` (${result.filename})`
                          : '';
                        setImportNotice({
                          kind: 'success',
                          message: `Exported structured guidance & revision history PDF for ${activePeer.ticker}${fileLabel}.`,
                        });
                      } else {
                        const { exportGuidanceToPdf } = await import('../utils/guidancePdfExport.ts');
                        const filename = exportGuidanceToPdf({
                          peer: activePeer,
                          guidance: activeGuidance,
                          credibility: activeCredibility,
                          archivedSnapshots,
                        });
                        setImportNotice({
                          kind: 'success',
                          message: `Exported structured guidance & revision history PDF for ${activePeer.ticker} (${filename}).`,
                        });
                      }
                    } catch (err) {
                      setImportNotice({
                        kind: 'error',
                        message:
                          err instanceof Error
                            ? err.message
                            : 'Failed to generate guidance PDF report.',
                      });
                    } finally {
                      setExportingPdf(false);
                    }
                  })();
                }}
                title={`Export current guidance targets, Q1-Q4 revision history, unit drivers & archived AI snapshots for ${activePeer.ticker} as a structured PDF report`}
                className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/60 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                {exportingPdf ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{exportingPdf ? 'PDF...' : 'PDF'}</span>
              </button>
              <button
                type="button"
                data-testid="export-guidance-json-btn"
                onClick={onExportGuidanceJson}
                title="Export all saved guidance history to JSON"
                className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>JSON</span>
              </button>
              <button
                type="button"
                data-testid="import-guidance-json-btn"
                onClick={() => fileInputRef.current?.click()}
                title="Import a saved EquityPeerPace guidance JSON backup"
                className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Import</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileImport}
                className="hidden"
                aria-label="Import guidance JSON file"
              />
            </div>
          </div>
        </div>

        {/* Collapsible Archived AI Guidance Snapshots Drawer */}
        {showSnapshotsPanel && (
          <div
            data-testid="guidance-snapshots-panel"
            className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-800/60 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                Archived AI Guidance Snapshots ({activePeer.ticker})
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Saved automatically before each AI refetch · Restore replaces AI entries only &amp; keeps manual/document entries
              </span>
            </div>
            {archivedSnapshots.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-1">
                No archived AI snapshots yet for {activePeer.ticker}. Whenever an Admin refetches AI guidance, the prior AI snapshot is automatically archived here (up to 5 retained).
              </p>
            ) : (
              <div className="space-y-1.5">
                {archivedSnapshots.map((snap) => (
                  <div
                    key={snap.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 font-mono text-[11px] text-slate-800 dark:text-slate-200">
                        <span className="font-semibold">
                          Archived {new Date(snap.archivedAt).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span>{snap.entryCount} AI {snap.entryCount === 1 ? 'entry' : 'entries'}</span>
                      </div>
                      {snap.sourceSummary && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-2xl">
                          {snap.sourceSummary}
                        </div>
                      )}
                    </div>
                    {onRestoreSnapshot && (
                      <button
                        type="button"
                        onClick={() => onRestoreSnapshot(activePeer.ticker, snap.id)}
                        data-testid={`restore-snapshot-${snap.id}`}
                        className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 border border-blue-200 dark:border-blue-800 rounded cursor-pointer whitespace-nowrap"
                      >
                        <History className="w-3 h-3" aria-hidden="true" />
                        <span>{isAdmin ? 'Restore AI Snapshot' : 'Admin Restore'}</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 4-Quarter Guidance Reliability Heatmap */}
        {activeHeatmap && (
          <GuidanceReliabilityHeatmap
            ticker={activePeer.ticker}
            heatmap={activeHeatmap}
            onOpenTrail={(entryId) => onOpenGuidanceTrail(activePeer.ticker, entryId)}
            onLogQuarterCell={handleLogQuarterCell}
          />
        )}

        {/* 4-Quarter Guidance Drift Line Chart (Actual vs Midpoint % Delta) */}
        {activeDrift && (
          <GuidanceDriftChart
            ticker={activePeer.ticker}
            drift={activeDrift}
            onLogQuarterCell={handleLogQuarterCell}
          />
        )}

        {/* Inline Error / Import Feedback */}
        {errorMsg && (
          <div
            role="alert"
            className="mx-5 mt-4 p-3 text-xs text-red-800 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/80 rounded-md flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
          >
            <span className="leading-relaxed">{errorMsg}</span>
            <button
              type="button"
              data-testid="error-open-llm-prompt-btn"
              onClick={() => onOpenExternalPrompt(activePeer.ticker, errorMsg)}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 text-xs font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-red-300 dark:border-red-800 hover:bg-red-100/50 dark:hover:bg-red-950/60 rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              <FileCode2 className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
              <span>Open LLM Prompt &amp; Import</span>
            </button>
          </div>
        )}

        {(importNotice || externalNotice) && (
          <div
            role="status"
            data-testid="guidance-import-notice"
            className={`mx-5 mt-4 p-3 text-xs rounded-md flex items-center justify-between gap-2 border ${
              (importNotice ?? externalNotice)!.kind === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/80 text-emerald-900 dark:text-emerald-200'
                : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/80 text-red-800 dark:text-red-300'
            }`}
          >
            <span>{(importNotice ?? externalNotice)!.message}</span>
            <button
              type="button"
              onClick={() => {
                setImportNotice(null);
                onDismissExternalNotice?.();
              }}
              aria-label="Dismiss message"
              className="p-0.5 hover:opacity-75 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Inline Add Guidance Range Form */}
        {showAddRangeForm && (
          <form
            onSubmit={handleRangeSubmit}
            data-testid="add-guidance-range-form"
            className="mx-5 mt-4 p-4 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-md space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                Record Guidance Range ({activePeer.ticker}) — Past 4Q or Forward up to 3Y
              </div>
              <button
                type="button"
                onClick={() => setShowAddRangeForm(false)}
                aria-label="Close Add Range form"
                className="text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {rangeFormError && (
              <div role="alert" className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/80 rounded px-3 py-2">
                {rangeFormError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label htmlFor="guid-metric" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Parameter
                </label>
                <select
                  id="guid-metric"
                  data-testid="guid-metric-select"
                  value={metric}
                  onChange={(e) => handleMetricChange(e.target.value as GuidanceMetric)}
                  className="w-full h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <optgroup label="Core P&L">
                    <option value="sales">Sales / Revenue</option>
                    <option value="opm">OPM / NIM (%)</option>
                    <option value="ebitda">EBITDA / Operating Profit</option>
                    <option value="net_profit">Net Profit (PAT)</option>
                    <option value="eps">EPS (₹)</option>
                  </optgroup>
                  <optgroup label="Capital & Balance Sheet">
                    <option value="capex">Capex / CWIP (₹ Cr)</option>
                    <option value="borrowings">Borrowings / Debt (₹ Cr · Lower is better)</option>
                  </optgroup>
                  <optgroup label="Asset Quality & Efficiency">
                    <option value="gross_npa">Gross NPA (% · Lower is better)</option>
                    <option value="net_npa">Net NPA (% · Lower is better)</option>
                    <option value="inventory_days">Inventory Days (Lower is better)</option>
                  </optgroup>
                </select>
              </div>

              <div>
                <label htmlFor="guid-freq" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Cadence
                </label>
                <select
                  id="guid-freq"
                  value={frequency}
                  onChange={(e) => handleFrequencyChange(e.target.value as GuidanceFrequency)}
                  className="w-full h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="yearly">Yearly (FY26E–FY28E)</option>
                  <option value="quarterly">Quarterly (Past 4Q / Next Q)</option>
                </select>
              </div>

              <div>
                <label htmlFor="guid-period" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Target Period *
                </label>
                <input
                  id="guid-period"
                  type="text"
                  value={periodLabel}
                  onChange={(e) => setPeriodLabel(e.target.value)}
                  placeholder={frequency === 'quarterly' ? 'e.g. Sep 2025, Q2 FY26, or H1 FY26' : 'e.g. FY27E'}
                  className="w-full h-8 px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <div className="flex flex-wrap gap-1.5 mt-1">
                  {(frequency === 'quarterly'
                    ? periodSuggestions.quarters
                    : periodSuggestions.years
                  ).map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => setPeriodLabel(suggestion)}
                      className="text-[10px] font-mono text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
                {normalizeHalfYearPeriodLabel(periodLabel) && (
                  <div className="text-[10px] text-amber-800 dark:text-amber-300 mt-0.5">
                    Maps to ending quarter{' '}
                    <strong className="font-mono">
                      {normalizeHalfYearPeriodLabel(periodLabel)!.normalizedLabel}
                    </strong>{' '}
                    as Estimated
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="guid-valtype" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Unit / Scale
                </label>
                <select
                  id="guid-valtype"
                  value={valueType}
                  onChange={(e) => setValueType(e.target.value as GuidanceValueType)}
                  className="w-full h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {GUIDANCE_METRIC_META[metric].allowedValueTypes.map((vt) => (
                    <option key={vt} value={vt}>
                      {VALUE_TYPE_LABELS[vt]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Guidance Basis (Direct vs. Estimated / Derived) + Derivation Basis */}
            <div className="grid grid-cols-1 lg:grid-cols-6 gap-3 items-start">
              <div className="lg:col-span-2">
                <div className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Guidance Basis
                </div>
                <div
                  className="inline-flex w-full p-0.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded"
                  role="group"
                  aria-label="Guidance basis"
                >
                  <button
                    type="button"
                    data-testid="guid-basis-direct-btn"
                    aria-pressed={guidanceBasis === 'direct'}
                    onClick={() => setGuidanceBasis('direct')}
                    className={`flex-1 h-7 text-xs font-semibold rounded transition-colors cursor-pointer ${
                      guidanceBasis === 'direct'
                        ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    Direct
                  </button>
                  <button
                    type="button"
                    data-testid="guid-basis-estimated-btn"
                    aria-pressed={guidanceBasis === 'estimated'}
                    onClick={() => setGuidanceBasis('estimated')}
                    className={`flex-1 h-7 text-xs font-semibold rounded transition-colors cursor-pointer ${
                      guidanceBasis === 'estimated'
                        ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-slate-950'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    Estimated / Derived
                  </button>
                </div>
              </div>

              <div className="lg:col-span-4">
                <label
                  htmlFor="guid-derivation"
                  className={`block text-[11px] font-medium mb-1 ${
                    guidanceBasis === 'estimated'
                      ? 'text-amber-800 dark:text-amber-300 font-semibold'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Derivation Basis {guidanceBasis === 'estimated' ? '*' : '(Optional)'}
                </label>
                <input
                  id="guid-derivation"
                  data-testid="guid-derivation-input"
                  type="text"
                  value={derivationBasis}
                  onChange={(e) => setDerivationBasis(e.target.value)}
                  placeholder="How this range was derived (e.g. 220 stores × ₹14k/sqft + 15.5% OPM -> implied PAT/EBITDA)"
                  className={`w-full h-8 px-2.5 text-xs bg-white dark:bg-slate-800 border text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600 ${
                    guidanceBasis === 'estimated'
                      ? 'border-amber-400 dark:border-amber-600'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-6 gap-3">
              <div className="lg:col-span-3">
                <label htmlFor="guid-phrase" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Verbatim Phrase (auto-parses “low double-digit”, “high single-digit”, “20-25%”)
                </label>
                <input
                  id="guid-phrase"
                  type="text"
                  value={rawPhrase}
                  onChange={(e) => handlePhraseInputChange(e.target.value)}
                  placeholder='e.g. "low double-digit" or "20-25%" or "mid-teens"'
                  className="w-full h-8 px-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label htmlFor="guid-low" className="block text-[11px] font-medium text-amber-800 dark:text-amber-400 mb-1">
                  Low *
                </label>
                <input
                  id="guid-low"
                  type="number"
                  step="0.1"
                  value={lowStr}
                  onChange={(e) => setLowStr(e.target.value)}
                  placeholder="Low"
                  className="w-full h-8 px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label htmlFor="guid-mid" className="block text-[11px] font-medium text-blue-800 dark:text-blue-400 mb-1">
                  Mid
                </label>
                <input
                  id="guid-mid"
                  type="number"
                  step="0.1"
                  value={midStr}
                  onChange={(e) => setMidStr(e.target.value)}
                  placeholder="Auto"
                  className="w-full h-8 px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label htmlFor="guid-high" className="block text-[11px] font-medium text-emerald-800 dark:text-emerald-400 mb-1">
                  High *
                </label>
                <input
                  id="guid-high"
                  type="number"
                  step="0.1"
                  value={highStr}
                  onChange={(e) => setHighStr(e.target.value)}
                  placeholder="High"
                  className="w-full h-8 px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <div>
                <label htmlFor="guid-asof" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  As-Of Quarter
                </label>
                <input
                  id="guid-asof"
                  type="text"
                  value={asOfQuarter}
                  onChange={(e) => setAsOfQuarter(e.target.value)}
                  placeholder="e.g. Q1 FY26"
                  className="w-full h-8 px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label htmlFor="guid-date" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Source Date
                </label>
                <input
                  id="guid-date"
                  type="date"
                  value={reportedDate}
                  onChange={(e) => setReportedDate(e.target.value)}
                  className="w-full h-8 px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label htmlFor="guid-speaker-name" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Speaker Name
                </label>
                <input
                  id="guid-speaker-name"
                  type="text"
                  value={speakerName}
                  onChange={(e) => setSpeakerName(e.target.value)}
                  placeholder="e.g. P. Venkatesalu"
                  className="w-full h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label htmlFor="guid-speaker-designation" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Designation
                </label>
                <input
                  id="guid-speaker-designation"
                  type="text"
                  value={speakerDesignation}
                  onChange={(e) => setSpeakerDesignation(e.target.value)}
                  placeholder="e.g. MD & CEO / CFO"
                  className="w-full h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label htmlFor="guid-src-type" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Source Type
                </label>
                <select
                  id="guid-src-type"
                  value={sourceType}
                  onChange={(e) => setSourceType(e.target.value as GuidanceSourceType)}
                  className="w-full h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {SOURCE_TYPE_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {GUIDANCE_SOURCE_LABELS[st]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="guid-url" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Source URL (Optional)
                </label>
                <input
                  id="guid-url"
                  type="url"
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div>
                <label htmlFor="guid-src-title" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Source Title
                </label>
                <input
                  id="guid-src-title"
                  type="text"
                  value={sourceTitle}
                  onChange={(e) => setSourceTitle(e.target.value)}
                  placeholder="e.g. Q1 FY26 Earnings Call Transcript / Annual Report"
                  className="w-full h-8 px-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label htmlFor="guid-quote" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Verbatim Management Statement
                </label>
                <input
                  id="guid-quote"
                  type="text"
                  value={quote}
                  onChange={(e) => setQuote(e.target.value)}
                  placeholder="Exact statement from concall, presentation, report, or exchange filing..."
                  className="w-full h-8 px-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            {drivers.length > 0 && (
              <div>
                <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Link Unit Drivers Feeding This Target:
                </div>
                <div className="flex flex-wrap gap-3">
                  {drivers.map((drv) => {
                    const checked = selectedDriverIds.includes(drv.id);
                    return (
                      <label
                        key={drv.id}
                        className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedDriverIds((prev) =>
                              checked ? prev.filter((id) => id !== drv.id) : [...prev, drv.id],
                            )
                          }
                          className="rounded border-slate-300 dark:border-slate-600 text-blue-700 focus:ring-blue-600"
                        />
                        <span>
                          {drv.driverName} ({drv.guidedRangeText})
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                Resolves to period end: {resolveGuidancePeriodDate(periodLabel || 'FY27E', frequency)}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddRangeForm(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="submit-guidance-range-btn"
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-700 dark:bg-blue-600 hover:bg-blue-800 dark:hover:bg-blue-500 rounded transition-colors cursor-pointer"
                >
                  Save Guidance Range
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Inline Add Unit Driver Form */}
        {showAddDriverForm && (
          <form
            onSubmit={handleDriverSubmit}
            data-testid="add-guidance-driver-form"
            className="mx-5 mt-4 p-4 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-md space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                Add Unit Driver &amp; Source Attribution ({activePeer.ticker})
              </div>
              <button
                type="button"
                onClick={() => setShowAddDriverForm(false)}
                aria-label="Close Add Driver form"
                className="text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {driverFormError && (
              <div role="alert" className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/80 rounded px-3 py-2">
                {driverFormError}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">Sector Templates:</span>
              {(['retail', 'manufacturing', 'it_banks', 'general'] as GuidanceDriverSector[]).map(
                (sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setDriverSector(sec)}
                    className={`px-2.5 py-1 rounded text-xs font-medium border transition-colors cursor-pointer ${
                      driverSector === sec
                        ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-600 dark:border-blue-500 text-blue-900 dark:text-blue-200'
                        : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                  >
                    {SECTOR_LABELS[sec]}
                  </button>
                ),
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {SECTOR_DRIVER_TEMPLATES[driverSector].map((tpl) => (
                <button
                  key={tpl.name}
                  type="button"
                  onClick={() => {
                    setDriverName(tpl.name);
                    setDriverMetrics(tpl.metrics);
                    if (!driverNote) setDriverNote(tpl.note);
                  }}
                  className="text-[11px] text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  + {tpl.name}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label htmlFor="drv-name" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Unit Driver Name *
                </label>
                <input
                  id="drv-name"
                  type="text"
                  value={driverName}
                  onChange={(e) => setDriverName(e.target.value)}
                  placeholder="e.g. Store Additions / Capex / Deal TCV"
                  className="w-full h-8 px-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label htmlFor="drv-range" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Guided Value / Range *
                </label>
                <input
                  id="drv-range"
                  type="text"
                  value={driverRangeText}
                  onChange={(e) => setDriverRangeText(e.target.value)}
                  placeholder={SECTOR_DRIVER_TEMPLATES[driverSector][0]?.placeholder}
                  className="w-full h-8 px-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <div className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Directly Feeds Parameters
                </div>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-0.5">
                  {ALL_GUIDANCE_METRICS.map((m) => {
                    const checked = driverMetrics.includes(m);
                    return (
                      <label key={m} className="inline-flex items-center gap-1 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setDriverMetrics((prev) =>
                              checked ? prev.filter((x) => x !== m) : [...prev, m],
                            )
                          }
                          className="rounded border-slate-300 dark:border-slate-600 text-blue-700 focus:ring-blue-600"
                        />
                        <span>{getGuidanceMetricShortLabel(m)}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="drv-note" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Derivation Logic (how this unit driver maps to Revenue / EBITDA / PAT / Balance Sheet)
              </label>
              <input
                id="drv-note"
                type="text"
                value={driverNote}
                onChange={(e) => setDriverNote(e.target.value)}
                placeholder="e.g. 220 net new Zudio stores + high single-digit LFL implies 22-26% revenue growth"
                className="w-full h-8 px-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <div>
                <label htmlFor="drv-speaker-name" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Speaker Name
                </label>
                <input
                  id="drv-speaker-name"
                  type="text"
                  value={driverSpeakerName}
                  onChange={(e) => setDriverSpeakerName(e.target.value)}
                  placeholder="e.g. P. Venkatesalu"
                  className="w-full h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label htmlFor="drv-speaker-designation" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Designation
                </label>
                <input
                  id="drv-speaker-designation"
                  type="text"
                  value={driverSpeakerDesignation}
                  onChange={(e) => setDriverSpeakerDesignation(e.target.value)}
                  placeholder="e.g. MD & CEO"
                  className="w-full h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label htmlFor="drv-src-type" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Source Type
                </label>
                <select
                  id="drv-src-type"
                  value={driverSourceType}
                  onChange={(e) => setDriverSourceType(e.target.value as GuidanceSourceType)}
                  className="w-full h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {SOURCE_TYPE_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {GUIDANCE_SOURCE_LABELS[st]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="drv-date" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Date
                </label>
                <input
                  id="drv-date"
                  type="date"
                  value={driverSourceDate}
                  onChange={(e) => setDriverSourceDate(e.target.value)}
                  className="w-full h-8 px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label htmlFor="drv-title" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Source Title
                </label>
                <input
                  id="drv-title"
                  type="text"
                  value={driverSourceTitle}
                  onChange={(e) => setDriverSourceTitle(e.target.value)}
                  placeholder="e.g. Q2 Business Update"
                  className="w-full h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label htmlFor="drv-url" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Source URL (Optional)
                </label>
                <input
                  id="drv-url"
                  type="url"
                  value={driverSourceUrl}
                  onChange={(e) => setDriverSourceUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddDriverForm(false)}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                data-testid="submit-guidance-driver-btn"
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-700 dark:bg-blue-600 hover:bg-blue-800 dark:hover:bg-blue-500 rounded transition-colors cursor-pointer"
              >
                Save Unit Driver
              </button>
            </div>
          </form>
        )}

        {/* Workbench Tabs */}
        <div
          className="px-5 pt-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-6 overflow-x-auto"
          role="tablist"
          aria-label="Guidance workbench views"
        >
          {(
            [
              { key: 'ranges', label: `Ranges & Promise vs. Delivery (${entries.length})` },
              { key: 'drivers', label: `Unit Drivers & Attribution (${drivers.length})` },
              { key: 'revisions', label: `Q1→Q4 Revision Trail Matrix` },
            ] as { key: WorkbenchTab; label: string }[]
          ).map((tab) => {
            const isSelected = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                data-testid={`guidance-tab-${tab.key}`}
                aria-selected={isSelected}
                onClick={() => setActiveTab(tab.key)}
                className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  isSelected
                    ? 'border-blue-700 dark:border-blue-400 text-blue-800 dark:text-blue-300'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: Ranges & Promise vs. Delivery */}
        {activeTab === 'ranges' && (() => {
          const directCount = entries.filter(
            (e) => (e.guidanceBasis ?? 'direct') === 'direct',
          ).length;
          const estimatedCount = entries.filter(
            (e) => e.guidanceBasis === 'estimated',
          ).length;
          const filteredEntries =
            basisFilter === 'all'
              ? entries
              : entries.filter((e) => (e.guidanceBasis ?? 'direct') === basisFilter);

          return (
            <div className="overflow-x-auto screener-scroll">
              {entries.length === 0 ? (
                <div className="px-5 py-8 text-center space-y-2">
                  <p className="text-xs text-slate-600 dark:text-slate-400 max-w-xl mx-auto leading-relaxed">
                    No structured guidance ranges recorded for <strong className="font-mono text-slate-900 dark:text-slate-100">{activePeer.ticker}</strong> yet.
                    Click <strong className="text-slate-900 dark:text-slate-100">Search Guidance</strong> to scan recent earnings calls, quarterly/annual reports, investor presentations, and business updates,
                    or click <strong className="text-slate-900 dark:text-slate-100">+ Add Range</strong> to record past 4Q &amp; forward up-to-3Y targets across 10 fundamental metrics.
                  </p>
                </div>
              ) : (
                <>
                  {/* Lightweight Basis Filter Bar */}
                  <div className="px-5 py-2.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/40 dark:bg-slate-800/30">
                    <div
                      className="inline-flex items-center p-0.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                      role="group"
                      aria-label="Filter ranges by guidance basis"
                    >
                      {(
                        [
                          { key: 'all', label: `All (${entries.length})` },
                          { key: 'direct', label: `Direct (${directCount})` },
                          { key: 'estimated', label: `Estimated (${estimatedCount})` },
                        ] as { key: BasisFilter; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          data-testid={`basis-filter-${opt.key}`}
                          aria-pressed={basisFilter === opt.key}
                          onClick={() => setBasisFilter(opt.key)}
                          className={`px-2.5 py-1 text-[11px] font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                            basisFilter === opt.key
                              ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Showing {filteredEntries.length} of {entries.length} recorded targets
                    </span>
                  </div>

                  {filteredEntries.length === 0 ? (
                    <div className="px-5 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                      No {basisFilter} guidance ranges recorded for {activePeer.ticker}.
                    </div>
                  ) : (
                    <table className="w-full text-xs border-collapse" data-testid="guidance-ranges-table">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                          <th scope="col" className="py-2.5 pl-5 pr-3 text-left font-semibold whitespace-nowrap">
                            Period &amp; Basis
                          </th>
                          <th scope="col" className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">
                            Parameter
                          </th>
                          <th scope="col" className="py-2.5 px-3 text-left font-semibold">
                            Phrasing &amp; Derivation
                          </th>
                          <th scope="col" className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">
                            Low / Mid / High
                          </th>
                          <th scope="col" className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">
                            Actual
                          </th>
                          <th scope="col" className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">
                            Verdict
                          </th>
                          <th scope="col" className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">
                            Revision &amp; Attribution
                          </th>
                          <th scope="col" className="py-2.5 pl-3 pr-5 text-right font-semibold whitespace-nowrap">
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {filteredEntries.map((entry) => {
                          const evalRes = evaluateEntryPromiseVsDelivery(activePeer, entry, entries);
                          const vInfo = verdictDisplay(evalRes.verdict);
                          const orderedRevs = recomputeRevisionDirections(entry.revisions);
                          const latestRev = orderedRevs[orderedRevs.length - 1] ?? null;
                          const dInfo = directionDisplay(
                            latestRev?.direction ?? 'initial',
                            entry.metric,
                          );
                          const isEstimated = entry.guidanceBasis === 'estimated';
                          const speakerDisplay = latestRev
                            ? formatSpeakerAttribution(
                                latestRev.speaker,
                                latestRev.speakerName,
                                latestRev.speakerDesignation,
                              )
                            : null;

                          return (
                            <tr key={entry.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors">
                              <td className="py-2.5 pl-5 pr-3 whitespace-nowrap">
                                <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                                  {entry.periodLabel}
                                </div>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                                  {entry.isHistorical ? 'Historical' : 'Forward'} · {entry.frequency} ·{' '}
                                  <span
                                    className={
                                      isEstimated
                                        ? 'font-sans font-semibold text-amber-700 dark:text-amber-400'
                                        : 'font-sans text-slate-500 dark:text-slate-400'
                                    }
                                  >
                                    {isEstimated ? 'Estimated' : 'Direct'}
                                  </span>
                                  {' · '}
                                  <span
                                    className={
                                      entry.origin === 'manual'
                                        ? 'font-sans font-semibold text-emerald-700 dark:text-emerald-400'
                                        : entry.origin === 'document'
                                          ? 'font-sans font-semibold text-blue-700 dark:text-blue-400'
                                          : 'font-sans text-slate-400 dark:text-slate-500'
                                    }
                                    title={
                                      entry.origin === 'manual' || entry.origin === 'document'
                                        ? 'Preserved automatically during AI guidance refetches'
                                        : 'AI web-extracted entry (archived & refreshed on AI refetch)'
                                    }
                                  >
                                    {entry.origin === 'manual'
                                      ? 'Manual'
                                      : entry.origin === 'document'
                                        ? 'Doc'
                                        : 'AI'}
                                  </span>
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-slate-800 dark:text-slate-200 font-medium whitespace-nowrap">
                                {getGuidanceMetricLabel(entry.metric)}
                              </td>
                              <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400 max-w-[260px]">
                                {entry.currentRange.rawPhrase ? (
                                  <div className="italic">“{entry.currentRange.rawPhrase}”</div>
                                ) : (
                                  <div className="text-slate-400 dark:text-slate-600">—</div>
                                )}
                                {entry.derivationBasis && (
                                  <div
                                    className="text-[11px] text-amber-800 dark:text-amber-300 mt-0.5 leading-snug line-clamp-2"
                                    title={entry.derivationBasis}
                                  >
                                    Basis: {entry.derivationBasis}
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                                <span className="text-amber-800 dark:text-amber-400">
                                  {formatRangeVal(entry.currentRange.low, entry.valueType)}
                                </span>
                                <span className="text-slate-400 dark:text-slate-600"> / </span>
                                <span className="font-bold text-slate-900 dark:text-slate-100">
                                  {formatRangeVal(entry.currentRange.mid, entry.valueType)}
                                </span>
                                <span className="text-slate-400 dark:text-slate-600"> / </span>
                                <span className="text-emerald-800 dark:text-emerald-400">
                                  {formatRangeVal(entry.currentRange.high, entry.valueType)}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                                {evalRes.actual !== null
                                  ? formatActualVal(evalRes.actual, entry.metric)
                                  : '—'}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <span className={`font-semibold ${vInfo.className}`}>
                                  {vInfo.text}
                                </span>
                                {evalRes.variancePct !== null && (
                                  <span className="ml-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                    ({formatPercent(evalRes.variancePct, 1, true)})
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <div>
                                  <span className={`font-semibold ${dInfo.className}`}>
                                    {dInfo.text}
                                  </span>
                                  {latestRev && (
                                    <span className="ml-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                      · {latestRev.asOfQuarter}
                                      {orderedRevs.length > 1 ? ` (${orderedRevs.length})` : ''}
                                    </span>
                                  )}
                                </div>
                                {latestRev && (
                                  <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 truncate max-w-[210px]">
                                    {speakerDisplay} · {getGuidanceSourceLabel(latestRev.sourceType)}
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    data-testid={`open-trail-${entry.periodLabel}`}
                                    onClick={() => onOpenGuidanceTrail(activePeer.ticker, entry.id)}
                                    className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 rounded transition-colors cursor-pointer"
                                  >
                                    <History className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Trail</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onDeleteGuidanceEntry(activePeer.ticker, entry.id)}
                                    aria-label={`Delete ${entry.periodLabel} ${entry.metric} guidance`}
                                    className="p-1 text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 rounded transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </>
              )}
            </div>
          );
        })()}

        {/* TAB 2: Unit Drivers & Attribution */}
        {activeTab === 'drivers' && (
          <div className="overflow-x-auto screener-scroll">
            {drivers.length === 0 ? (
              <div className="px-5 py-8 text-center space-y-2">
                <p className="text-xs text-slate-600 dark:text-slate-400 max-w-xl mx-auto leading-relaxed">
                  No operational unit drivers recorded for <strong className="font-mono text-slate-900 dark:text-slate-100">{activePeer.ticker}</strong> yet.
                  Add drivers such as Store Additions, SSSG %, Capex &amp; Asset Turn, Order Book, Deal TCV, or NIM % with speaker and source attribution.
                </p>
              </div>
            ) : (
              <table className="w-full text-xs border-collapse" data-testid="guidance-drivers-table">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                    <th scope="col" className="py-2.5 pl-5 pr-3 text-left font-semibold whitespace-nowrap">
                      Sector
                    </th>
                    <th scope="col" className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">
                      Unit Driver &amp; Guided Range
                    </th>
                    <th scope="col" className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">
                      Impacts
                    </th>
                    <th scope="col" className="py-2.5 px-3 text-left font-semibold">
                      Derivation Logic
                    </th>
                    <th scope="col" className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">
                      Who / Source / Date
                    </th>
                    <th scope="col" className="py-2.5 pl-3 pr-5 text-right font-semibold whitespace-nowrap">
                      Remove
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {drivers.map((drv) => (
                    <tr key={drv.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors">
                      <td className="py-2.5 pl-5 pr-3 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {SECTOR_LABELS[drv.sectorType]}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{drv.driverName}</div>
                        <div className="font-mono text-[11px] text-blue-800 dark:text-blue-400 mt-0.5">
                          {drv.guidedRangeText}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {drv.targetMetrics.map((m) => getGuidanceMetricShortLabel(m)).join(' · ')}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300 max-w-[300px] leading-relaxed">
                        {drv.derivationNote}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {formatSpeakerAttribution(
                            drv.speaker,
                            drv.speakerName,
                            drv.speakerDesignation,
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                          <span>{getGuidanceSourceLabel(drv.sourceType)}</span>
                          <span>·</span>
                          <span className="font-mono">{drv.sourceDate}</span>
                          {drv.sourceUrl && (
                            <a
                              href={drv.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-0.5 text-blue-700 dark:text-blue-400 hover:underline"
                            >
                              <span>Link</span>
                              <ExternalLink className="w-3 h-3" aria-hidden="true" />
                            </a>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onDeleteGuidanceDriver(activePeer.ticker, drv.id)}
                          aria-label={`Delete unit driver ${drv.driverName}`}
                          className="p-1 text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 rounded transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* TAB 3: Q1 -> Q4 Revision Trail Matrix */}
        {activeTab === 'revisions' && (
          <div className="overflow-x-auto screener-scroll">
            {entries.length === 0 || revisionMatrixColumns.length === 0 ? (
              <div className="px-5 py-8 text-center">
                <p className="text-xs text-slate-600 dark:text-slate-400 max-w-xl mx-auto leading-relaxed">
                  Add a target period and append quarterly revisions via the <strong className="text-slate-900 dark:text-slate-100">Trail</strong>{' '}
                  button to compare how management raised, reiterated, or cut the same future target
                  across Q1 → Q2 → Q3 → Q4.
                </p>
              </div>
            ) : (
              <table className="w-full text-xs border-collapse" data-testid="guidance-revisions-matrix">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                    <th scope="col" className="py-2.5 pl-5 pr-3 text-left font-semibold whitespace-nowrap">
                      Target Period &amp; Metric
                    </th>
                    {revisionMatrixColumns.map((qCol) => (
                      <th
                        key={qCol}
                        scope="col"
                        className="py-2.5 px-3 text-right font-mono font-semibold whitespace-nowrap"
                      >
                        {qCol}
                      </th>
                    ))}
                    <th scope="col" className="py-2.5 pl-3 pr-5 text-right font-semibold whitespace-nowrap">
                      Net Trail
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {entries.map((entry) => {
                    const orderedRevs = recomputeRevisionDirections(entry.revisions);
                    const byQuarter = new Map(orderedRevs.map((r) => [r.asOfQuarter, r]));
                    const latestRev = orderedRevs[orderedRevs.length - 1] ?? null;
                    const latestDir = directionDisplay(
                      latestRev?.direction ?? 'initial',
                      entry.metric,
                    );

                    return (
                      <tr key={entry.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors">
                        <td className="py-2.5 pl-5 pr-3 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onOpenGuidanceTrail(activePeer.ticker, entry.id)}
                            className="text-left hover:text-blue-700 dark:hover:text-blue-400 cursor-pointer"
                          >
                            <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                              {entry.periodLabel}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {getGuidanceMetricLabel(entry.metric)}
                              {entry.guidanceBasis === 'estimated' && (
                                <span className="text-amber-700 dark:text-amber-400 font-medium">
                                  {' '}
                                  · Estimated
                                </span>
                              )}
                            </div>
                          </button>
                        </td>
                        {revisionMatrixColumns.map((qCol) => {
                          const snap = byQuarter.get(qCol);
                          if (!snap) {
                            return (
                              <td
                                key={qCol}
                                className="py-2.5 px-3 text-right font-mono text-slate-300 dark:text-slate-700 whitespace-nowrap"
                              >
                                —
                              </td>
                            );
                          }
                          const dInfo = directionDisplay(snap.direction, entry.metric);
                          return (
                            <td
                              key={qCol}
                              className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap"
                            >
                              <div className="text-slate-900 dark:text-slate-100 font-medium">
                                {formatRangeVal(snap.low, entry.valueType)}–
                                {formatRangeVal(snap.high, entry.valueType)}
                              </div>
                              <div className={`text-[10px] font-sans font-semibold ${dInfo.className}`}>
                                {dInfo.text}
                              </div>
                            </td>
                          );
                        })}
                        <td className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onOpenGuidanceTrail(activePeer.ticker, entry.id)}
                            className={`text-xs font-semibold hover:underline cursor-pointer ${latestDir.className}`}
                          >
                            {latestDir.text}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* Grounded Commentary & Source Citations Footer */}
        {activeGuidance && (activeGuidance.statements.length > 0 || activeGuidance.sources.length > 0) && (
          <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/30 space-y-2">
            <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
              Management Commentary &amp; Grounded Sources · {activeGuidance.sourceSummary}
            </div>
            {activeGuidance.statements.length > 0 && (
              <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
                {activeGuidance.statements.map((stmt, sIdx) => (
                  <li key={sIdx} className="leading-relaxed">
                    {stmt}
                  </li>
                ))}
              </ul>
            )}
            {activeGuidance.sources.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1">
                {activeGuidance.sources.map((src, cIdx) => (
                  <a
                    key={cIdx}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-blue-700 dark:text-blue-400 hover:underline max-w-[260px] truncate"
                  >
                    <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span className="truncate">{src.title}</span>
                  </a>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
        </>
      )}
    </section>
  );
}
