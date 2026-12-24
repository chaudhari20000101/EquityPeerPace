import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type {
  CompanyPeerData,
  GuidanceDriverSector,
  GuidanceMetric,
  GuidanceSourceType,
} from '../../types/financial.ts';
import {
  ALL_GUIDANCE_METRICS,
  GUIDANCE_SOURCE_LABELS,
  formatSpeakerAttribution,
  getGuidanceMetricShortLabel,
} from '../../utils/guidance.ts';
import type { NewGuidanceDriverInput } from '../GuidanceSection.tsx';
import { SECTOR_DRIVER_TEMPLATES, SECTOR_LABELS } from './guidanceDisplay.ts';
import { GuidanceDriverAttributionFields } from './GuidanceDriverAttributionFields.tsx';

interface GuidanceDriverFormProps {
  activePeer: CompanyPeerData;
  onSubmit: (peer: CompanyPeerData, input: NewGuidanceDriverInput) => void;
  onClose: () => void;
}

export function GuidanceDriverForm({ activePeer, onSubmit, onClose }: GuidanceDriverFormProps) {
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

    onSubmit(activePeer, {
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
  };

  return (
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
          onClick={onClose}
          aria-label="Close Add Driver form"
          className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {driverFormError && (
        <div
          role="alert"
          className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/80 rounded px-3 py-2"
        >
          {driverFormError}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
          Sector Templates:
        </span>
        {(['retail', 'manufacturing', 'it_banks', 'general'] as GuidanceDriverSector[]).map(
          (sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => setDriverSector(sec)}
              className={`min-h-[36px] sm:min-h-0 px-2.5 py-1 rounded text-xs font-medium border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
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
            className="inline-flex items-center min-h-[36px] sm:min-h-0 px-1.5 sm:px-0 text-[11px] text-blue-700 dark:text-blue-400 hover:underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer"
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
            className="w-full h-9 sm:h-8 px-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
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
            className="w-full h-9 sm:h-8 px-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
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
                <label
                  key={m}
                  className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                >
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
          className="w-full h-9 sm:h-8 px-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
        />
      </div>

      <GuidanceDriverAttributionFields
        speakerName={driverSpeakerName}
        speakerDesignation={driverSpeakerDesignation}
        sourceType={driverSourceType}
        sourceDate={driverSourceDate}
        sourceTitle={driverSourceTitle}
        sourceUrl={driverSourceUrl}
        onSpeakerNameChange={setDriverSpeakerName}
        onSpeakerDesignationChange={setDriverSpeakerDesignation}
        onSourceTypeChange={setDriverSourceType}
        onSourceDateChange={setDriverSourceDate}
        onSourceTitleChange={setDriverSourceTitle}
        onSourceUrlChange={setDriverSourceUrl}
      />

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="h-9 sm:h-7 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          data-testid="submit-guidance-driver-btn"
          className="h-9 sm:h-7 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-700 dark:bg-blue-600 hover:bg-blue-800 dark:hover:bg-blue-500 rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer"
        >
          Save Unit Driver
        </button>
      </div>
    </form>
  );
}
