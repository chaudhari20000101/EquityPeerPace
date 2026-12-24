import type { GuidanceDriverReference, GuidanceSourceType } from '../../types/financial.ts';
import { GUIDANCE_SOURCE_LABELS } from '../../utils/guidance.ts';
import { SOURCE_TYPE_OPTIONS } from './guidanceDisplay.ts';

interface GuidanceAttributionFieldsProps {
  asOfQuarter: string;
  reportedDate: string;
  speakerName: string;
  speakerDesignation: string;
  sourceType: GuidanceSourceType;
  sourceUrl: string;
  sourceTitle: string;
  quote: string;
  drivers: GuidanceDriverReference[];
  selectedDriverIds: string[];
  onAsOfQuarterChange: (val: string) => void;
  onReportedDateChange: (val: string) => void;
  onSpeakerNameChange: (val: string) => void;
  onSpeakerDesignationChange: (val: string) => void;
  onSourceTypeChange: (val: GuidanceSourceType) => void;
  onSourceUrlChange: (val: string) => void;
  onSourceTitleChange: (val: string) => void;
  onQuoteChange: (val: string) => void;
  onToggleDriverId: (id: string) => void;
}

export function GuidanceAttributionFields({
  asOfQuarter,
  reportedDate,
  speakerName,
  speakerDesignation,
  sourceType,
  sourceUrl,
  sourceTitle,
  quote,
  drivers,
  selectedDriverIds,
  onAsOfQuarterChange,
  onReportedDateChange,
  onSpeakerNameChange,
  onSpeakerDesignationChange,
  onSourceTypeChange,
  onSourceUrlChange,
  onSourceTitleChange,
  onQuoteChange,
  onToggleDriverId,
}: GuidanceAttributionFieldsProps) {
  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div>
          <label htmlFor="guid-asof" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            As-Of Quarter
          </label>
          <input
            id="guid-asof"
            type="text"
            value={asOfQuarter}
            onChange={(e) => onAsOfQuarterChange(e.target.value)}
            placeholder="e.g. Q1 FY26"
            className="w-full h-9 sm:h-8 px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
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
            onChange={(e) => onReportedDateChange(e.target.value)}
            className="w-full h-9 sm:h-8 px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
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
            onChange={(e) => onSpeakerNameChange(e.target.value)}
            placeholder="e.g. P. Venkatesalu"
            className="w-full h-9 sm:h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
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
            onChange={(e) => onSpeakerDesignationChange(e.target.value)}
            placeholder="e.g. MD & CEO / CFO"
            className="w-full h-9 sm:h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div>
          <label htmlFor="guid-src-type" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Source Type
          </label>
          <select
            id="guid-src-type"
            value={sourceType}
            onChange={(e) => onSourceTypeChange(e.target.value as GuidanceSourceType)}
            className="w-full h-9 sm:h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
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
            onChange={(e) => onSourceUrlChange(e.target.value)}
            placeholder="https://..."
            className="w-full h-9 sm:h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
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
            onChange={(e) => onSourceTitleChange(e.target.value)}
            placeholder="e.g. Q1 FY26 Earnings Call Transcript / Annual Report"
            className="w-full h-9 sm:h-8 px-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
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
            onChange={(e) => onQuoteChange(e.target.value)}
            placeholder="Exact statement from concall, presentation, report, or exchange filing..."
            className="w-full h-9 sm:h-8 px-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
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
                  className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleDriverId(drv.id)}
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
    </>
  );
}
