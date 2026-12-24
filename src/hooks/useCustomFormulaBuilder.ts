import { useEffect, useMemo, useState, type FormEvent } from 'react';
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

interface UseCustomFormulaBuilderParams {
  isOpen: boolean;
  peers: CompanyPeerData[];
  availableBuiltInOptions: MetricDefinition[];
  reportingLagDays: number;
  onClose: () => void;
  onSaveCustomMetric: (metric: CustomFormulaMetric) => void;
  onAddPaneWithMetric?: (key: CustomFormulaMetric['key']) => void;
}

export function useCustomFormulaBuilder({
  isOpen,
  peers,
  availableBuiltInOptions,
  reportingLagDays,
  onClose,
  onSaveCustomMetric,
  onAddPaneWithMetric,
}: UseCustomFormulaBuilderParams) {
  const [label, setLabel] = useState('');
  const [shortLabel, setShortLabel] = useState('');
  const [formula, setFormula] = useState('val_q_pe / ratio_roe');
  const [unit, setUnit] = useState<MetricUnit>('x');
  const [description, setDescription] = useState('');
  const [operandFilter, setOperandFilter] = useState('');
  const [addToChart, setAddToChart] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const validation = useMemo(() => validateCustomFormula(formula, BUILTIN_METRIC_KEYS), [formula]);

  const filteredOperands = useMemo(() => {
    const q = operandFilter.trim().toLowerCase();
    return availableBuiltInOptions
      .filter((opt) => !opt.key.startsWith('custom_'))
      .filter(
        (opt) =>
          !q ||
          opt.key.toLowerCase().includes(q) ||
          opt.shortLabel.toLowerCase().includes(q) ||
          opt.label.toLowerCase().includes(q) ||
          opt.category.toLowerCase().includes(q),
      )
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

  return {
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
  };
}
