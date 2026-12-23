import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  Download,
  FileText,
  Home,
  Search,
  X,
} from 'lucide-react';
import { DocsSidebarOutline } from './docs/DocsSidebarOutline.tsx';
import { MarkdownBlockList } from './docs/MarkdownRenderer.tsx';
import {
  DOCS,
  countSearchMatches,
  parseMarkdownBlocks,
  type DocTabKey,
  type MarkdownBlock,
} from './docs/markdownParser.ts';
import { handleRovingArrowKeyDown } from '../utils/keyboardNav.ts';

export type { DocTabKey };

interface DocumentationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGoHome?: () => void;
  initialTab?: DocTabKey;
}

export function DocumentationModal({
  isOpen,
  onClose,
  onGoHome,
  initialTab = 'RS',
}: DocumentationModalProps) {
  const [activeTab, setActiveTab] = useState<DocTabKey>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [copied, setCopied] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const activeDoc = useMemo(
    () => DOCS.find((d) => d.key === activeTab) ?? DOCS[0],
    [activeTab],
  );

  const blocks = useMemo(
    () => parseMarkdownBlocks(activeDoc.content),
    [activeDoc.content],
  );

  const headings = useMemo(
    () =>
      blocks.filter(
        (b): b is Extract<MarkdownBlock, { type: 'heading' }> =>
          b.type === 'heading' && (b.level === 2 || b.level === 3),
      ),
    [blocks],
  );

  const matchCount = useMemo(
    () => countSearchMatches(activeDoc.content, searchQuery),
    [activeDoc.content, searchQuery],
  );

  if (!isOpen) return null;

  const handleSelectTab = (key: DocTabKey) => {
    setActiveTab(key);
    setCopied(false);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  };

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(activeDoc.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  };

  const handleDownloadMarkdown = () => {
    const blob = new Blob([activeDoc.content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `EquityPeerPace-${activeDoc.fileName}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleJumpToHeading = (id: string) => {
    const el = scrollContainerRef.current?.querySelector(`#${CSS.escape(id)}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-slate-950/75 backdrop-blur-[1px] p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="docs-modal-title"
      data-testid="documentation-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xl w-full max-w-6xl h-[88vh] flex flex-col overflow-hidden">
        {/* Top Modal Header */}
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
                Live specifications sourced directly from <span className="font-mono">/docs/{activeDoc.fileName}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopyMarkdown()}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
              onClick={handleDownloadMarkdown}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
                className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
              className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-md transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Document Tabs + In-Doc Search Bar */}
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
                handleSelectTab,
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
                  onClick={() => handleSelectTab(doc.key)}
                  title={`${doc.shortLabel} — ${doc.title}`}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${activeDoc.fileName}...`}
              aria-label="Search within active document"
              data-testid="docs-search-input"
              className="w-full h-8 pl-8 pr-16 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600"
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

        {/* Body: Section Outline (Desktop) + Scrollable Markdown Content */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          <DocsSidebarOutline
            fileName={activeDoc.fileName}
            headings={headings}
            onJumpToHeading={handleJumpToHeading}
          />

          <article
            ref={scrollContainerRef}
            data-testid="docs-content-pane"
            className="flex-1 overflow-y-auto px-5 sm:px-8 py-6 space-y-4 text-sm text-slate-700 dark:text-slate-300 leading-relaxed"
          >
            <MarkdownBlockList blocks={blocks} searchQuery={searchQuery} />
          </article>
        </div>
      </div>
    </div>
  );
}
