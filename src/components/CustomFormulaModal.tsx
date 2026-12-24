import { Calculator, Plus, X } from 'lucide-react';
import type {
  CompanyPeerData,
  CustomFormulaMetric,
  MetricDefinition,
  MetricUnit,
} from '../types/financial.ts';
import { useCustomFormulaBuilder } from '../hooks/useCustomFormulaBuilder.ts';
import {
  CustomFormulaPreview,
  SavedCustomRatiosList,
} from './charts/SavedCustomRatiosList.tsx';
import {
  CustomFormulaOperandPicker,
  CustomFormulaTemplates,
} from './charts/CustomFormulaOperandPicker.tsx';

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
  const {
    label,
    setLabel,
    shortLabel,
    setShortLabel,
    formula,
    setFormula,
    unit,
    setUnit,
    operandFilter,
    setOperandFilter,
    addToChart,
    setAddToChart,
    formError,
    setFormError,
    validation,
    filteredOperands,
    livePreviewByTicker,
    applyTemplate,
    appendOperand,
    handleSubmit,
  } = useCustomFormulaBuilder({
    isOpen,
    peers,
    availableBuiltInOptions,
    reportingLagDays,
    onClose,
    onSaveCustomMetric,
    onAddPaneWithMetric,
  });

  if (!isOpen) return null;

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
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-800/50 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Calculator
              className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0"
              aria-hidden="true"
            />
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
            className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-2 sm:p-1.5 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <CustomFormulaTemplates onApplyTemplate={applyTemplate} />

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
                  className="w-full h-9 sm:h-8 px-2.5 text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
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
                  className="w-full h-9 sm:h-8 px-2.5 text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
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
                  className="w-full h-9 sm:h-8 px-2 text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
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
                <p role="alert" className="text-[11px] text-red-700 dark:text-red-400 mt-1">
                  {validation.error}
                </p>
              )}
            </div>

            <CustomFormulaOperandPicker
              operandFilter={operandFilter}
              filteredOperands={filteredOperands}
              onOperandFilterChange={setOperandFilter}
              onAppendOperand={appendOperand}
            />

            {validation.valid && (
              <CustomFormulaPreview items={livePreviewByTicker} unit={unit} />
            )}

            {formError && (
              <p role="alert" className="text-xs text-red-700 dark:text-red-400 font-medium">
                {formError}
              </p>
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
                  className="min-h-[36px] sm:min-h-0 sm:h-8 px-3 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="save-custom-ratio-btn"
                  disabled={!validation.valid || !label.trim()}
                  className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 sm:h-8 px-3.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-50 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Save Custom Ratio</span>
                </button>
              </div>
            </div>
          </form>

          <SavedCustomRatiosList
            customMetrics={customMetrics}
            onDeleteCustomMetric={onDeleteCustomMetric}
            onAddPaneWithMetric={onAddPaneWithMetric}
            onClose={onClose}
          />
        </div>
      </div>
    </div>
  );
}
