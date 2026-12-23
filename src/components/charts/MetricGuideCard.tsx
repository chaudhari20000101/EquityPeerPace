import type { CustomFormulaMetric, MetricKey } from '../../types/financial.ts';
import { getMetricGuide } from '../../utils/metricGuides.ts';

export function GuideCardContent({
  title,
  category,
  metricKey,
  customMetrics = [],
}: {
  title: string;
  category: string;
  metricKey: MetricKey;
  customMetrics?: CustomFormulaMetric[];
}) {
  const guide = getMetricGuide(metricKey, customMetrics);

  return (
    <div className="space-y-2.5 text-left">
      <div className="pb-1.5 border-b border-slate-100 dark:border-slate-800">
        <div className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-snug">
          {title}
        </div>
        <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 dark:text-slate-500 mt-0.5">
          {category}
        </div>
      </div>

      <div className="space-y-2 text-[11.5px] leading-relaxed text-slate-600 dark:text-slate-300">
        <p>
          <span className="font-semibold text-slate-900 dark:text-slate-100">What: </span>
          {guide.what}
        </p>
        <p>
          <span className="font-semibold text-slate-900 dark:text-slate-100">Peer check: </span>
          {guide.peerCheck}
        </p>
        <p>
          <span className="font-semibold text-slate-900 dark:text-slate-100">Direction: </span>
          {guide.direction}
        </p>
      </div>
    </div>
  );
}
