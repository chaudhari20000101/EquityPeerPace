import { BookOpen, Check, Copy, Download, FileText, Home, Search, X } from 'lucide-react';
import { DOCS, type DocTabKey } from './markdownParser.ts';
import { handleRovingArrowKeyDown } from '../../utils/keyboardNav.ts';

interface DocsModalHeaderProps {
  activeTab: DocTabKey;
  activeDoc: (typeof DOCS)[number];
  activeContent: string;
  copied: boolean;
  searchQuery: string;
  matchCount: number;
  onSelectTab: (key: DocTabKey) => void;
  onSearchChange: (q: string) => void;
  onCopyMarkdown: () => void;
  onDownloadMarkdown: () => void;
  onGoHome?: () => void;
  onClose: () => void;
}

export function DocsModalHeader({
  activeTab,
  activeDoc,
  activeContent,
  copied,
  searchQuery,
  matchCount,
  onSelectTab,
  onSearchChange,
  onCopyMarkdown,
  onDownloadMarkdown,
  onGoHome,
  onClose,
}: DocsModalHeaderProps) {
  return (
    <>
      <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 bg-white dark:bg-slate-900 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <BookOpen className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <h2
              id="docs-modal-title"
              className="font-display text-base font-bold text-slate-900 dark:text-slate-100 truncate"
            >
              EquityPeerPace Documentation
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              Live specifications sourced directly from{' '}
              <span className="font-mono">/docs/{activeDoc.fileName}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={!activeContent}
            onClick={onCopyMarkdown}
            className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 sm:h-8 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Copy MD</span>
              </>
            )}
          </button>
          <button
            type="button"
            disabled={!activeContent}
            onClick={onDownloadMarkdown}
            className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 sm:h-8 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Download</span>
          </button>
          {onGoHome && (
            <button
              type="button"
              onClick={onGoHome}
              data-testid="docs-modal-home-btn"
              title="Close docs and go to Home"
              className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 sm:h-8 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Home</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close documentation modal"
            data-testid="close-docs-modal-btn"
            className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-md transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 flex flex-col md:flex-row md:items-center justify-between gap-3 shrink-0">
        <div
          className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-md overflow-x-auto"
          role="tablist"
          aria-label="EquityPeerPace documentation files"
          data-testid="docs-tab-list"
          onKeyDown={(e) =>
            handleRovingArrowKeyDown(
              e,
              DOCS.map((d) => d.key),
              activeTab,
              onSelectTab,
              '[role="tab"]',
            )
          }
        >
          {DOCS.map((doc) => {
            const isActive = doc.key === activeTab;
            return (
              <button
                key={doc.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                data-testid={`doc-tab-${doc.key}`}
                onClick={() => onSelectTab(doc.key)}
                title={`${doc.shortLabel} — ${doc.title}`}
                className={`inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 px-2.5 py-1.5 text-xs font-medium rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <FileText className="w-3.5 h-3.5 opacity-75" aria-hidden="true" />
                <span className="font-mono font-semibold">{doc.shortLabel}</span>
                <span className="hidden xl:inline text-slate-500 dark:text-slate-400 font-normal">
                  · {doc.tabLabel}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative flex items-center w-full md:w-64 shrink-0">
          <Search
            className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-2.5 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={`Search ${activeDoc.fileName}...`}
            aria-label="Search within active document"
            data-testid="docs-search-input"
            className="w-full h-9 sm:h-8 pl-8 pr-16 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          {searchQuery.trim() && (
            <span
              aria-live="polite"
              className="absolute right-2.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400"
              data-testid="docs-search-count"
            >
              {matchCount} {matchCount === 1 ? 'hit' : 'hits'}
            </span>
          )}
        </div>
      </div>
    </>
  );
}
