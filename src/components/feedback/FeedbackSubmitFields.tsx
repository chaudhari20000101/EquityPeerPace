import { Database } from 'lucide-react';
import type { CompanyPeerData, FeedbackCategory } from '../../types/financial.ts';

interface FeedbackSubmitFieldsProps {
  category: FeedbackCategory;
  requestedTicker: string;
  onChangeRequestedTicker: (value: string) => void;
  alreadyCachedRequestedPeer: CompanyPeerData | null;
  onOpenCachedPeer: (ticker: string) => void;
  title: string;
  onChangeTitle: (value: string) => void;
  description: string;
  onChangeDescription: (value: string) => void;
  contactEmail: string;
  onChangeContactEmail: (value: string) => void;
  includeDiagnostics: boolean;
  onToggleIncludeDiagnostics: (checked: boolean) => void;
  activeTickers: string[];
  isDark: boolean;
}

export function FeedbackSubmitFields({
  category,
  requestedTicker,
  onChangeRequestedTicker,
  alreadyCachedRequestedPeer,
  onOpenCachedPeer,
  title,
  onChangeTitle,
  description,
  onChangeDescription,
  contactEmail,
  onChangeContactEmail,
  includeDiagnostics,
  onToggleIncludeDiagnostics,
  activeTickers,
  isDark,
}: FeedbackSubmitFieldsProps) {
  return (
    <>
      {(category === 'stock_request' || category === 'guidance_correction') && (
        <div>
          <label
            htmlFor="feedback-ticker-input"
            className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1"
          >
            NSE / BSE Ticker Symbol {category === 'stock_request' ? '*' : '(Optional)'}
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <input
              id="feedback-ticker-input"
              type="text"
              value={requestedTicker}
              onChange={(e) => onChangeRequestedTicker(e.target.value.toUpperCase())}
              required={category === 'stock_request'}
              placeholder="e.g. DMART, TATAMOTORS, BAJFINANCE"
              data-testid="feedback-ticker-input"
              className="w-full sm:w-64 h-9 px-3 text-xs font-mono uppercase bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            {alreadyCachedRequestedPeer && (
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-[11px]">
                <Database className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  <strong>{alreadyCachedRequestedPeer.ticker}</strong> is already cached in DB!
                </span>
                <button
                  type="button"
                  onClick={() => onOpenCachedPeer(alreadyCachedRequestedPeer.ticker)}
                  className="inline-flex items-center min-h-[36px] sm:min-h-0 px-1.5 font-semibold underline cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                >
                  Open Now
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <div>
        <label
          htmlFor="feedback-title-input"
          className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1"
        >
          Subject {category === 'stock_request' ? '(Optional — auto-filled if blank)' : '*'}
        </label>
        <input
          id="feedback-title-input"
          type="text"
          value={title}
          onChange={(e) => onChangeTitle(e.target.value)}
          required={category !== 'stock_request'}
          maxLength={120}
          data-testid="feedback-title-input"
          placeholder={
            category === 'bug_report'
              ? 'Short summary (e.g. Correlation label overlaps on mobile)'
              : category === 'feature_request'
                ? 'Short feature title (e.g. Export Peer Matrix to Excel)'
                : category === 'stock_request'
                  ? 'Optional summary (e.g. Add DMART for retail comparison)'
                  : category === 'guidance_correction'
                    ? 'Which metric or quarter needs correction?'
                    : 'Subject of your message to Admin'
          }
          className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
        />
      </div>

      <div>
        <label
          htmlFor="feedback-description-input"
          className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1"
        >
          Details {category === 'stock_request' ? '(Optional)' : '*'}
        </label>
        <textarea
          id="feedback-description-input"
          value={description}
          onChange={(e) => onChangeDescription(e.target.value)}
          required={category !== 'stock_request'}
          rows={4}
          maxLength={2000}
          data-testid="feedback-description-input"
          placeholder={
            category === 'bug_report'
              ? 'Steps to reproduce, what you expected, and what happened instead…'
              : category === 'feature_request'
                ? 'Describe the workflow or chart capability that would save you research time…'
                : category === 'stock_request'
                  ? 'Optional: which peer study you want this stock for, or Screener.in URL note…'
                  : category === 'guidance_correction'
                    ? 'Share the concall/PPT quarter, expected range, or source link…'
                    : 'Write your message or question for the site Admin…'
          }
          className="w-full p-3 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600 resize-y"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label
            htmlFor="feedback-email-input"
            className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1"
          >
            Reply Email (Optional · Admin-only)
          </label>
          <input
            id="feedback-email-input"
            type="email"
            value={contactEmail}
            onChange={(e) => onChangeContactEmail(e.target.value)}
            maxLength={160}
            data-testid="feedback-email-input"
            placeholder="you@example.com (if you want a reply)"
            className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="flex flex-col justify-end">
          <label className="inline-flex items-start gap-2 p-2 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 cursor-pointer">
            <input
              type="checkbox"
              checked={includeDiagnostics}
              onChange={(e) => onToggleIncludeDiagnostics(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 dark:border-slate-600 text-blue-700 focus:ring-blue-600"
            />
            <span className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
              Attach workspace context for Admin debugging
              <span className="block text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {activeTickers.length > 0
                  ? `Basket: ${activeTickers.slice(0, 4).join(', ')}${activeTickers.length > 4 ? '…' : ''}`
                  : 'Launcher view'}{' '}
                · {isDark ? 'Dark' : 'Light'}
              </span>
            </span>
          </label>
        </div>
      </div>
    </>
  );
}
