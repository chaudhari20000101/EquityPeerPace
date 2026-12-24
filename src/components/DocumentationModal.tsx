import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { DocsModalHeader } from './docs/DocsModalHeader.tsx';
import { DocsSidebarOutline } from './docs/DocsSidebarOutline.tsx';
import { MarkdownBlockList } from './docs/MarkdownRenderer.tsx';
import {
  DOCS,
  countSearchMatches,
  parseMarkdownBlocks,
  type DocTabKey,
  type MarkdownBlock,
} from './docs/markdownParser.ts';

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
  const [contentCache, setContentCache] = useState<Partial<Record<DocTabKey, string>>>({});
  const [loadError, setLoadError] = useState<string | null>(null);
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

  const cachedContent = contentCache[activeDoc.key];
  const isLoadingDoc = isOpen && cachedContent === undefined && loadError === null;

  useEffect(() => {
    if (!isOpen || cachedContent !== undefined) return;
    let cancelled = false;
    setLoadError(null);
    activeDoc
      .loadContent()
      .then((text) => {
        if (cancelled) return;
        setContentCache((prev) => ({ ...prev, [activeDoc.key]: text }));
      })
      .catch(() => {
        if (cancelled) return;
        setLoadError(`Unable to load ${activeDoc.fileName}. Please try reopening the tab.`);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, activeDoc, cachedContent]);

  const activeContent = cachedContent ?? '';

  const blocks = useMemo(
    () => (activeContent ? parseMarkdownBlocks(activeContent) : []),
    [activeContent],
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
    () => countSearchMatches(activeContent, searchQuery),
    [activeContent, searchQuery],
  );

  if (!isOpen) return null;

  const handleSelectTab = (key: DocTabKey) => {
    setActiveTab(key);
    setCopied(false);
    setLoadError(null);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  };

  const handleCopyMarkdown = async () => {
    if (!activeContent) return;
    try {
      await navigator.clipboard.writeText(activeContent);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  };

  const handleDownloadMarkdown = () => {
    if (!activeContent) return;
    const blob = new Blob([activeContent], { type: 'text/markdown;charset=utf-8' });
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
        <DocsModalHeader
          activeTab={activeTab}
          activeDoc={activeDoc}
          activeContent={activeContent}
          copied={copied}
          searchQuery={searchQuery}
          matchCount={matchCount}
          onSelectTab={handleSelectTab}
          onSearchChange={setSearchQuery}
          onCopyMarkdown={() => void handleCopyMarkdown()}
          onDownloadMarkdown={handleDownloadMarkdown}
          onGoHome={onGoHome}
          onClose={onClose}
        />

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
            {isLoadingDoc ? (
              <div className="flex items-center justify-center gap-2 py-16 text-xs text-slate-500 dark:text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Loading {activeDoc.fileName}…</span>
              </div>
            ) : loadError ? (
              <div role="alert" className="py-12 text-center text-xs text-red-700 dark:text-red-400">
                {loadError}
              </div>
            ) : (
              <MarkdownBlockList blocks={blocks} searchQuery={searchQuery} />
            )}
          </article>
        </div>
      </div>
    </div>
  );
}
