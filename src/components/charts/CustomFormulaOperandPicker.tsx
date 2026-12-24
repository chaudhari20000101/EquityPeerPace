import type { MetricDefinition } from '../../types/financial.ts';
import { CUSTOM_FORMULA_TEMPLATES } from '../../utils/chartEnhancements.ts';

interface CustomFormulaTemplatesProps {
  onApplyTemplate: (tpl: (typeof CUSTOM_FORMULA_TEMPLATES)[number]) => void;
}

export function CustomFormulaTemplates({ onApplyTemplate }: CustomFormulaTemplatesProps) {
  return (
    <div className="space-y-1.5">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        Quick Institutional Templates
      </div>
      <div className="flex flex-wrap gap-1.5">
        {CUSTOM_FORMULA_TEMPLATES.map((tpl) => (
          <button
            key={tpl.id}
            type="button"
            onClick={() => onApplyTemplate(tpl)}
            className="h-9 sm:h-7 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-blue-400 dark:hover:border-blue-500 hover:text-blue-800 dark:hover:text-blue-300 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-colors cursor-pointer"
          >
            {tpl.shortLabel}
          </button>
        ))}
      </div>
    </div>
  );
}

interface CustomFormulaOperandPickerProps {
  operandFilter: string;
  filteredOperands: MetricDefinition[];
  onOperandFilterChange: (value: string) => void;
  onAppendOperand: (key: string) => void;
}

export function CustomFormulaOperandPicker({
  operandFilter,
  filteredOperands,
  onOperandFilterChange,
  onAppendOperand,
}: CustomFormulaOperandPickerProps) {
  return (
    <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
          Click any metric key to insert into formula
        </span>
        <input
          type="text"
          value={operandFilter}
          onChange={(e) => onOperandFilterChange(e.target.value)}
          aria-label="Filter metric keys"
          placeholder="Filter keys (e.g. roe, sales, pe)..."
          className="h-9 sm:h-6 px-2 text-[11px] bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded w-full sm:w-48 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        />
      </div>
      <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
        {filteredOperands.map((opt) => (
          <button
            key={opt.key}
            type="button"
            onClick={() => onAppendOperand(opt.key)}
            title={`${opt.label} (${opt.category})`}
            className="inline-flex items-center gap-1 h-9 sm:h-6 px-2.5 sm:px-2 text-[11px] font-mono text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-blue-500 hover:text-blue-700 dark:hover:text-blue-300 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer"
          >
            <span>{opt.key}</span>
            <span className="font-sans text-[10px] text-slate-400 dark:text-slate-500">
              ({opt.shortLabel})
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
