import { Home, Lightbulb, MessageSquarePlus, Send, TrendingUp, X } from 'lucide-react';
import type { FeedbackModalTab } from '../CommunityFeedbackModal.tsx';
import { handleRovingArrowKeyDown } from '../../utils/keyboardNav.ts';

interface FeedbackModalHeaderProps {
  activeTab: FeedbackModalTab;
  roadmapCount: number;
  pendingQueueCount: number;
  onSelectTab: (tab: FeedbackModalTab) => void;
  onGoHome?: () => void;
  onClose: () => void;
}

export function FeedbackModalHeader({
  activeTab,
  roadmapCount,
  pendingQueueCount,
  onSelectTab,
  onGoHome,
  onClose,
}: FeedbackModalHeaderProps) {
  return (
    <>
      <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
            <MessageSquarePlus className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2
              id="community-feedback-modal-title"
              className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 truncate"
            >
              Feedback, Feature Roadmap &amp; Stock Requests
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Bug reports go privately to Admin · Feature ideas join the public upvote board
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {onGoHome && (
            <button
              type="button"
              onClick={onGoHome}
              data-testid="feedback-modal-home-btn"
              title="Close and go to Home"
              className="inline-flex items-center gap-1 min-h-[36px] min-w-[36px] sm:min-w-0 sm:min-h-0 h-9 sm:h-8 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Home</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close feedback modal"
            className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div
        className="px-5 pt-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 overflow-x-auto bg-slate-50/70 dark:bg-slate-950/40 shrink-0"
        role="tablist"
        aria-label="Feedback sections"
        onKeyDown={(e) =>
          handleRovingArrowKeyDown(
            e,
            ['submit', 'roadmap', 'stock_queue'] as const,
            activeTab,
            onSelectTab,
            '[role="tab"]',
          )
        }
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'submit'}
          data-testid="feedback-tab-submit"
          onClick={() => onSelectTab('submit')}
          className={`inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 pb-2.5 pt-1 sm:pt-0 px-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer ${
            activeTab === 'submit'
              ? 'border-blue-700 dark:border-blue-400 text-blue-700 dark:text-blue-400'
              : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <Send className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Send Feedback / Bug</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'roadmap'}
          data-testid="feedback-tab-roadmap"
          onClick={() => onSelectTab('roadmap')}
          className={`inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 pb-2.5 pt-1 sm:pt-0 px-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer ${
            activeTab === 'roadmap'
              ? 'border-blue-700 dark:border-blue-400 text-blue-700 dark:text-blue-400'
              : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <Lightbulb className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Feature Roadmap</span>
          <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
            {roadmapCount}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'stock_queue'}
          data-testid="feedback-tab-stock-queue"
          onClick={() => onSelectTab('stock_queue')}
          className={`inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 pb-2.5 pt-1 sm:pt-0 px-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer ${
            activeTab === 'stock_queue'
              ? 'border-blue-700 dark:border-blue-400 text-blue-700 dark:text-blue-400'
              : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Stock Request Queue</span>
          {pendingQueueCount > 0 && (
            <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300">
              {pendingQueueCount}
            </span>
          )}
        </button>
      </div>
    </>
  );
}
