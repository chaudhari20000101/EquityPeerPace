import { useMemo, useState, type FormEvent } from 'react';
import { Calculator, Plus, Trash2, X } from 'lucide-react';
import type {
  CompanyPeerData,
  CustomFormulaMetric,
  MetricDefinition,
  MetricUnit,
} from '../types/financial.ts';
import {
  BUILTIN_METRIC_KEYS,
  buildAlignedPaneData,
  buildMasterWeeklyTimeline,
} from '../utils/valuation.ts';
import {
  CUSTOM_FORMULA_TEMPLATES,
  createCustomMetricKey,
  validateCustomFormula,
} from '../utils/chartEnhancements.ts';
import { formatCrores, formatCurrencyInr, formatMultiple, formatPercent } from '../utils/formatters.ts';

interface CustomFormulaModalProps {
  isOpen: boolean;
  peers: CompanyPeerData[];
  availableBuiltInOptions: MetricDefinition[];
  customMetrics: CustomFormulaMetric[];
  reportingLagDays: number;
  onClose: () => void;
  onSaveCustomMetric: (metric: CustomFormulaMetric) => void;
  onDeleteCustomMetric: (key: CustomFormulaMetric['key']) => void;
  onAddPaneWithMetric?: (key: CustomFormulaMetric['key']) => void;
}

const UNIT_OPTIONS: { value: MetricUnit; label: string }[] = [
  { value: 'x', label: 'Multiple (x)' },
  { value: '%', label: 'Percent (%)' },
  { value: 'Cr', label: 'Crores (₹ Cr)' },
  { value: 'INR', label: 'Rupees (₹)' },
];

function formatPreviewValue(val: number | null, unit: MetricUnit): string {
  if (val === null || !Number.isFinite(val)) return '—';
  if (unit === '%') return formatPercent(val, 1);
  if (unit === 'Cr') return formatCrores(val, 0);
  if (unit === 'INR') return formatCurrencyInr(val, 1);
  return formatMultiple(val, 2);
}

export function CustomFormulaModal({
  isOpen,
  peers,
  availableBuiltInOptions,
  customMetrics,
  reportingLagDays,
  onClose,
  onSaveCustomMetric,
  onDeleteCustomMetric,
  onAddPaneWithMetric,
}: CustomFormulaModalProps) {
  const [label, setLabel] = useState('');
  const [shortLabel, setShortLabel] = useState('');
  const [formula, setFormula] = useState('val_q_pe / ratio_roe');
  const [unit, setUnit] = useState<MetricUnit>('x');
  const [description, setDescription] = useState('');
  const [operandFilter, setOperandFilter] = useState('');
  const [addToChart, setAddToChart] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  const validation = useMemo(
    () => validateCustomFormula(formula, BUILTIN_METRIC_KEYS),
    [formula],
  );

  const filteredOperands = useMemo(() => {
    const q = operandFilter.trim().toLowerCase();
    return availableBuiltInOptions
      .filter((opt) => !opt.key.startsWith('custom_'))
      .filter((opt) => {
        if (!q) return true;
        return (
          opt.key.toLowerCase().includes(q) ||
          opt.shortLabel.toLowerCase().includes(q) ||
          opt.label.toLowerCase().includes(q) ||
          opt.category.toLowerCase().includes(q)
        );
      })
      .slice(0, 24);
  }, [availableBuiltInOptions, operandFilter]);

  const livePreviewByTicker = useMemo(() => {
    if (!isOpen || !validation.valid || peers.length === 0) return [];
    const timeline = buildMasterWeeklyTimeline(peers, '3y', null);
    if (timeline.length === 0) return [];
    const tempMetric: CustomFormulaMetric = {
      id: 'preview',
      key: 'custom_preview',
      label: label.trim() || 'Preview',
      shortLabel: shortLabel.trim() || 'Preview',
      formula: formula.trim(),
      unit,
      createdAt: '',
    };
    const rows = buildAlignedPaneData({
      peers,
      timeline,
      metric: tempMetric.key,
      fairComparison: false,
      reportingLagDays,
      customMetrics: [tempMetric],
    });
    return peers.map((peer) => {
      let latest: number | null = null;
      for (let i = rows.length - 1; i >= 0; i--) {
        const v = rows[i][peer.ticker];
        if (typeof v === 'number' && Number.isFinite(v)) {
          latest = v;
          break;
        }
      }
      return { ticker: peer.ticker, value: latest };
    });
  }, [isOpen, validation.valid, peers, label, shortLabel, formula, unit, reportingLagDays]);

  if (!isOpen) return null;

  const applyTemplate = (tpl: (typeof CUSTOM_FORMULA_TEMPLATES)[number]) => {
    setLabel(tpl.label);
    setShortLabel(tpl.shortLabel);
    setFormula(tpl.formula);
    setUnit(tpl.unit);
    setDescription(tpl.description);
    setFormError(null);
  };

  const appendOperand = (key: string) => {
    setFormula((prev) => {
      const trimmed = prev.trimEnd();
      if (!trimmed) return key;
      if (/[+\-*/(]$/.test(trimmed)) return `${trimmed} ${key}`;
      return `${trimmed} / ${key}`;
    });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanLabel = label.trim();
    if (!cleanLabel) {
      setFormError('Enter a clear ratio name (e.g. "P/E ÷ ROE" or "FCF Conversion %").');
      return;
    }
    if (!validation.valid) {
      setFormError(validation.error ?? 'Invalid formula expression.');
      return;
    }

    const key = createCustomMetricKey(cleanLabel);
    const created: CustomFormulaMetric = {
      id: key,
      key,
      label: cleanLabel,
      shortLabel: shortLabel.trim() || cleanLabel.slice(0, 18),
      formula: formula.trim(),
      unit,
      ...(description.trim() ? { description: description.trim() } : {}),
      createdAt: new Date().toISOString(),
    };

    onSaveCustomMetric(created);
    if (addToChart && onAddPaneWithMetric) {
      onAddPaneWithMetric(created.key);
    }

    setLabel('');
    setShortLabel('');
    setDescription('');
    setFormError(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[100] bg-slate-950/55 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="custom-formula-modal-title"
      data-testid="custom-formula-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-800/50 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Calculator className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" aria-hidden="true" />
            <div>
              <h2
                id="custom-formula-modal-title"
                className="font-display text-sm font-bold text-slate-900 dark:text-slate-100"
              >
                Custom Formula Ratios
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Build custom ratios from built-in metrics using +, −, ×, ÷ and parentheses. Available in every chart dropdown.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close custom formula builder"
            className="p-1.5 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Quick Templates */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Quick Institutional Templates
            </div>
            <div className="flex flex-wrap gap-1.5">
              {CUSTOM_FORMULA_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => applyTemplate(tpl)}
                  className="px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-blue-400 dark:hover:border-blue-500 hover:text-blue-800 dark:hover:text-blue-300 rounded transition-colors cursor-pointer"
                >
                  {tpl.shortLabel}
                </button>
              ))}
            </div>
          </div>

          {/* Builder Form */}
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-6">
                <label
                  htmlFor="custom-ratio-label"
                  className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Ratio Name
                </label>
                <input
                  id="custom-ratio-label"
                  data-testid="custom-ratio-label-input"
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="e.g. P/E ÷ ROE (Valuation vs Return)"
                  className="w-full h-8 px-2.5 text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="sm:col-span-3">
                <label
                  htmlFor="custom-ratio-short"
                  className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Short Label
                </label>
                <input
                  id="custom-ratio-short"
                  type="text"
                  value={shortLabel}
                  onChange={(e) => setShortLabel(e.target.value)}
                  placeholder="e.g. P/E ÷ ROE"
                  className="w-full h-8 px-2.5 text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="sm:col-span-3">
                <label
                  htmlFor="custom-ratio-unit"
                  className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Unit
                </label>
                <select
                  id="custom-ratio-unit"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value as MetricUnit)}
                  className="w-full h-8 px-2 text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {UNIT_OPTIONS.map((u) => (
                    <option key={u.value} value={u.value}>
                      {u.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="custom-ratio-formula"
                className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Formula Expression
              </label>
              <input
                id="custom-ratio-formula"
                data-testid="custom-ratio-formula-input"
                type="text"
                value={formula}
                onChange={(e) => {
                  setFormula(e.target.value);
                  setFormError(null);
                }}
                placeholder="e.g. (ttm_net_profit / ttm_sales) * 100"
                className="w-full h-9 px-3 font-mono text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {!validation.valid && validation.error && (
                <p className="text-[11px] text-red-700 dark:text-red-400 mt-1">{validation.error}</p>
              )}
            </div>

            {/* Operand Quick Picker */}
            <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Click any metric key to insert into formula
                </span>
                <input
                  type="text"
                  value={operandFilter}
                  onChange={(e) => setOperandFilter(e.target.value)}
                  placeholder="Filter keys (e.g. roe, sales, pe)..."
                  className="h-6 px-2 text-[11px] bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded w-48 focus:outline-none focus:ring-1 focus:ring-blue-600"
                />
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                {filteredOperands.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => appendOperand(opt.key)}
                    title={`${opt.label} (${opt.category})`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-mono text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-blue-500 hover:text-blue-700 dark:hover:text-blue-300 rounded cursor-pointer"
                  >
                    <span>{opt.key}</span>
                    <span className="font-sans text-[10px] text-slate-400 dark:text-slate-500">
                      ({opt.shortLabel})
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Live Basket Preview */}
            {validation.valid && livePreviewByTicker.length > 0 && (
              <div
                data-testid="custom-ratio-preview"
                className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60"
              >
                <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                  Latest Computed Values Across Active Peers
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-mono tabular-nums">
                  {livePreviewByTicker.map((item) => (
                    <span key={item.ticker} className="text-slate-700 dark:text-slate-300">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {item.ticker}:
                      </span>{' '}
                      {formatPreviewValue(item.value, unit)}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {formError && (
              <p className="text-xs text-red-700 dark:text-red-400 font-medium">{formError}</p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={addToChart}
                  onChange={(e) => setAddToChart(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-600"
                />
                <span>Add new chart pane immediately after saving</span>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-8 px-3 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="save-custom-ratio-btn"
                  disabled={!validation.valid || !label.trim()}
                  className="inline-flex items-center gap-1.5 h-8 px-3.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-50 rounded cursor-pointer disabled:cursor-not-allowed"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Save Custom Ratio</span>
                </button>
              </div>
            </div>
          </form>

          {/* Saved Custom Ratios List */}
          {customMetrics.length > 0 && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Saved Custom Ratios ({customMetrics.length})
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded">
                {customMetrics.map((m) => (
                  <div
                    key={m.key}
                    className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {m.label}{' '}
                        <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                          ({m.unit})
                        </span>
                      </div>
                      <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {m.formula}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {onAddPaneWithMetric && (
                        <button
                          type="button"
                          onClick={() => {
                            onAddPaneWithMetric(m.key);
                            onClose();
                          }}
                          className="h-7 px-2 text-[11px] font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded cursor-pointer"
                        >
                          + Chart
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteCustomMetric(m.key)}
                        aria-label={`Delete ${m.label}`}
                        className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
