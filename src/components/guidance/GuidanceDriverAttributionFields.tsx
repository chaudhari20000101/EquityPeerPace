import type { GuidanceSourceType } from '../../types/financial.ts';
import { GUIDANCE_SOURCE_LABELS } from '../../utils/guidance.ts';
import { SOURCE_TYPE_OPTIONS } from './guidanceDisplay.ts';

interface GuidanceDriverAttributionFieldsProps {
  speakerName: string;
  speakerDesignation: string;
  sourceType: GuidanceSourceType;
  sourceDate: string;
  sourceTitle: string;
  sourceUrl: string;
  onSpeakerNameChange: (val: string) => void;
  onSpeakerDesignationChange: (val: string) => void;
  onSourceTypeChange: (val: GuidanceSourceType) => void;
  onSourceDateChange: (val: string) => void;
  onSourceTitleChange: (val: string) => void;
  onSourceUrlChange: (val: string) => void;
}

export function GuidanceDriverAttributionFields({
  speakerName,
  speakerDesignation,
  sourceType,
  sourceDate,
  sourceTitle,
  sourceUrl,
  onSpeakerNameChange,
  onSpeakerDesignationChange,
  onSourceTypeChange,
  onSourceDateChange,
  onSourceTitleChange,
  onSourceUrlChange,
}: GuidanceDriverAttributionFieldsProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
      <div>
        <label
          htmlFor="drv-speaker-name"
          className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
        >
          Speaker Name
        </label>
        <input
          id="drv-speaker-name"
          type="text"
          value={speakerName}
          onChange={(e) => onSpeakerNameChange(e.target.value)}
          placeholder="e.g. P. Venkatesalu"
          className="w-full h-9 sm:h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
        />
      </div>
      <div>
        <label
          htmlFor="drv-speaker-designation"
          className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
        >
          Designation
        </label>
        <input
          id="drv-speaker-designation"
          type="text"
          value={speakerDesignation}
          onChange={(e) => onSpeakerDesignationChange(e.target.value)}
          placeholder="e.g. MD & CEO"
          className="w-full h-9 sm:h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
        />
      </div>
      <div>
        <label
          htmlFor="drv-src-type"
          className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
        >
          Source Type
        </label>
        <select
          id="drv-src-type"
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
        <label
          htmlFor="drv-date"
          className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
        >
          Date
        </label>
        <input
          id="drv-date"
          type="date"
          value={sourceDate}
          onChange={(e) => onSourceDateChange(e.target.value)}
          className="w-full h-9 sm:h-8 px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
        />
      </div>
      <div>
        <label
          htmlFor="drv-title"
          className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
        >
          Source Title
        </label>
        <input
          id="drv-title"
          type="text"
          value={sourceTitle}
          onChange={(e) => onSourceTitleChange(e.target.value)}
          placeholder="e.g. Q2 Business Update"
          className="w-full h-9 sm:h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
        />
      </div>
      <div>
        <label
          htmlFor="drv-url"
          className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
        >
          Source URL (Optional)
        </label>
        <input
          id="drv-url"
          type="url"
          value={sourceUrl}
          onChange={(e) => onSourceUrlChange(e.target.value)}
          placeholder="https://..."
          className="w-full h-9 sm:h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
        />
      </div>
    </div>
  );
}
