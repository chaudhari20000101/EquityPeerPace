import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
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
import rsMarkdown from '../../docs/RS.md?raw';
import fsMarkdown from '../../docs/FS.md?raw';
import dsMarkdown from '../../docs/DS.md?raw';
import umMarkdown from '../../docs/UM.md?raw';
import tpMarkdown from '../../docs/TP.md?raw';
import mcpMarkdown from '../../docs/MCP.md?raw';

export type DocTabKey = 'RS' | 'FS' | 'DS' | 'UM' | 'TP' | 'MCP';

interface DocDefinition {
  key: DocTabKey;
  shortLabel: string;
  tabLabel: string;
  title: string;
  fileName: string;
  content: string;
}

const DOCS: DocDefinition[] = [
  {
    key: 'RS',
    shortLabel: 'RS',
    tabLabel: 'Requirements',
    title: 'Requirements Specification',
    fileName: 'RS.md',
    content: rsMarkdown,
  },
  {
    key: 'FS',
    shortLabel: 'FS',
    tabLabel: 'Functional',
    title: 'Functional Specification',
    fileName: 'FS.md',
    content: fsMarkdown,
  },
  {
    key: 'DS',
    shortLabel: 'DS',
    tabLabel: 'Design',
    title: 'Design Specification',
    fileName: 'DS.md',
    content: dsMarkdown,
  },
  {
    key: 'UM',
    shortLabel: 'UM',
    tabLabel: 'User Manual',
    title: 'User Manual',
    fileName: 'UM.md',
    content: umMarkdown,
  },
  {
    key: 'TP',
    shortLabel: 'TP',
    tabLabel: 'Test Plan',
    title: 'Test Plan',
    fileName: 'TP.md',
    content: tpMarkdown,
  },
  {
    key: 'MCP',
    shortLabel: 'MCP',
    tabLabel: 'AI / MCP',
    title: 'MCP Server Integration Guide',
    fileName: 'MCP.md',
    content: mcpMarkdown,
  },
];

type MarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3 | 4; text: string; id: string }
  | { type: 'paragraph'; text: string }
  | { type: 'code'; language: string; code: string }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] }
  | { type: 'blockquote'; text: string }
  | { type: 'hr' };

function slugifyHeading(text: string, idx: number): string {
  const base = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `doc-sec-${base || idx}-${idx}`;
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('-')) return false;
  return /^\|?[\s:|-]+\|?$/.test(trimmed);
}

/**
 * Safe, deterministic Markdown block parser producing typed AST nodes (no raw HTML injection).
 */
function parseMarkdownBlocks(markdown: string): MarkdownBlock[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const language = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++; // skip closing fence
      blocks.push({ type: 'code', language, code: codeLines.join('\n') });
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i++;
      continue;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4;
      const text = headingMatch[2].trim();
      blocks.push({
        type: 'heading',
        level,
        text,
        id: slugifyHeading(text, blocks.length),
      });
      i++;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push({ type: 'blockquote', text: quoteLines.join(' ') });
      continue;
    }

    // Markdown table (header row + separator row)
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparatorLine(lines[i + 1])
    ) {
      const headers = splitTableRow(lines[i]);
      i += 2; // skip header + separator
      const rows: string[][] = [];
      while (
        i < lines.length &&
        lines[i].trim() !== '' &&
        lines[i].includes('|')
      ) {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Unordered list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        items.push(lines[i].trim().replace(/^[-*+]\s+/, ''));
        i++;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    // Display math block ($$...$$) rendered cleanly as monospace formula
    if (trimmed.startsWith('$$')) {
      const mathLines: string[] = [trimmed.replace(/^\$\$/, '').replace(/\$\$$/, '')];
      if (!trimmed.endsWith('$$') || trimmed === '$$') {
        i++;
        while (i < lines.length && !lines[i].trim().endsWith('$$')) {
          mathLines.push(lines[i].trim());
          i++;
        }
        if (i < lines.length) {
          mathLines.push(lines[i].trim().replace(/\$\$$/, ''));
          i++;
        }
      } else {
        i++;
      }
      const formula = mathLines.join(' ').trim();
      blocks.push({ type: 'code', language: 'formula', code: formula });
      continue;
    }

    // Paragraph (collect contiguous plain lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('#') &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('>') &&
      !/^(-{3,}|\*{3,}|_{3,})$/.test(lines[i].trim()) &&
      !/^[-*+]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !(lines[i].includes('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1]))
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: 'paragraph', text: paraLines.join(' ') });
    } else {
      i++;
    }
  }

  return blocks;
}

function highlightQuery(text: string, query: string): ReactNode {
  if (!query.trim()) return text;
  const escaped = query.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  if (parts.length === 1) return text;
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <mark key={idx} className="bg-amber-200/80 dark:bg-amber-400/30 text-slate-900 dark:text-amber-100 rounded-xs px-0.5">
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

/**
 * Renders safe inline Markdown formatting (`code`, **bold**, *italic*) as React nodes.
 */
function renderInlineMarkdown(text: string, query: string): ReactNode {
  const tokenRegex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  const segments = text.split(tokenRegex);

  return segments.map((seg, idx) => {
    if (!seg) return null;
    if (seg.startsWith('`') && seg.endsWith('`') && seg.length >= 2) {
      return (
        <code
          key={idx}
          className="font-mono text-[12px] bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700"
        >
          {highlightQuery(seg.slice(1, -1), query)}
        </code>
      );
    }
    if (seg.startsWith('**') && seg.endsWith('**') && seg.length >= 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900 dark:text-slate-100">
          {highlightQuery(seg.slice(2, -2), query)}
        </strong>
      );
    }
    if (seg.startsWith('*') && seg.endsWith('*') && seg.length >= 2) {
      return (
        <em key={idx} className="italic text-slate-800 dark:text-slate-200">
          {highlightQuery(seg.slice(1, -1), query)}
        </em>
      );
    }
    return <span key={idx}>{highlightQuery(seg, query)}</span>;
  });
}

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

  const matchCount = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return 0;
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const matches = activeDoc.content.match(new RegExp(escaped, 'gi'));
    return matches ? matches.length : 0;
  }, [activeDoc.content, searchQuery]);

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
              className="inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
              className="inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
                className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
              className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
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
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
          {/* Section Outline */}
          <aside
            aria-label="Document section outline"
            className="hidden lg:block w-60 border-r border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/60 overflow-y-auto p-4 shrink-0"
          >
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-2.5">
              On This Page ({activeDoc.fileName})
            </div>
            <nav className="space-y-1">
              {headings.map((h) => {
                const cleanHeading = h.text.replace(/`/g, '').replace(/\*\*/g, '');
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => handleJumpToHeading(h.id)}
                    className={`block w-full text-left text-xs py-1 rounded hover:text-blue-700 dark:hover:text-blue-400 transition-colors truncate cursor-pointer ${
                      h.level === 3
                        ? 'pl-3 text-slate-500 dark:text-slate-400'
                        : 'font-medium text-slate-700 dark:text-slate-300'
                    }`}
                    title={cleanHeading}
                  >
                    {cleanHeading}
                  </button>
                );
              })}
            </nav>
          </aside>

          {/* Rendered Document Pane */}
          <article
            ref={scrollContainerRef}
            data-testid="docs-content-pane"
            className="flex-1 overflow-y-auto px-5 sm:px-8 py-6 space-y-4 text-sm text-slate-700 dark:text-slate-300 leading-relaxed"
          >
            {blocks.map((block, idx) => {
              switch (block.type) {
                case 'heading': {
                  if (block.level === 1) {
                    return (
                      <h1
                        key={idx}
                        id={block.id}
                        className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight pb-2 border-b border-slate-200 dark:border-slate-800"
                      >
                        {renderInlineMarkdown(block.text, searchQuery)}
                      </h1>
                    );
                  }
                  if (block.level === 2) {
                    return (
                      <h2
                        key={idx}
                        id={block.id}
                        className="font-display text-lg font-bold text-slate-900 dark:text-slate-100 tracking-tight pt-3 scroll-mt-4"
                      >
                        {renderInlineMarkdown(block.text, searchQuery)}
                      </h2>
                    );
                  }
                  if (block.level === 3) {
                    return (
                      <h3
                        key={idx}
                        id={block.id}
                        className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 pt-2 scroll-mt-4"
                      >
                        {renderInlineMarkdown(block.text, searchQuery)}
                      </h3>
                    );
                  }
                  return (
                    <h4
                      key={idx}
                      id={block.id}
                      className="text-xs font-bold text-slate-800 dark:text-slate-200 pt-1"
                    >
                      {renderInlineMarkdown(block.text, searchQuery)}
                    </h4>
                  );
                }

                case 'paragraph':
                  return (
                    <p key={idx} className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed max-w-4xl">
                      {renderInlineMarkdown(block.text, searchQuery)}
                    </p>
                  );

                case 'hr':
                  return <hr key={idx} className="border-slate-200 dark:border-slate-800 my-4" />;

                case 'blockquote':
                  return (
                    <blockquote
                      key={idx}
                      className="p-3.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md text-xs text-slate-700 dark:text-slate-300 leading-relaxed"
                    >
                      {renderInlineMarkdown(block.text, searchQuery)}
                    </blockquote>
                  );

                case 'code':
                  return (
                    <pre
                      key={idx}
                      className="p-4 bg-slate-900 dark:bg-slate-950 text-slate-100 dark:border dark:border-slate-800 rounded-md overflow-x-auto text-xs font-mono leading-relaxed"
                    >
                      <code>{block.code}</code>
                    </pre>
                  );

                case 'ul':
                  return (
                    <ul key={idx} className="list-disc pl-5 space-y-1.5 max-w-4xl">
                      {block.items.map((item, itemIdx) => (
                        <li key={itemIdx} className="text-sm text-slate-700 dark:text-slate-300">
                          {renderInlineMarkdown(item, searchQuery)}
                        </li>
                      ))}
                    </ul>
                  );

                case 'ol':
                  return (
                    <ol key={idx} className="list-decimal pl-5 space-y-1.5 max-w-4xl">
                      {block.items.map((item, itemIdx) => (
                        <li key={itemIdx} className="text-sm text-slate-700 dark:text-slate-300">
                          {renderInlineMarkdown(item, searchQuery)}
                        </li>
                      ))}
                    </ol>
                  );

                case 'table':
                  return (
                    <div
                      key={idx}
                      className="border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden"
                    >
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs border-collapse">
                          <thead>
                            <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200">
                              {block.headers.map((header, hIdx) => (
                                <th
                                  key={hIdx}
                                  scope="col"
                                  className="py-2.5 px-3 text-left font-semibold whitespace-nowrap"
                                >
                                  {renderInlineMarkdown(header, searchQuery)}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {block.rows.map((row, rIdx) => (
                              <tr key={rIdx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                                {row.map((cell, cIdx) => (
                                  <td
                                    key={cIdx}
                                    className="py-2 px-3 text-slate-700 dark:text-slate-300 align-top"
                                  >
                                    {renderInlineMarkdown(cell, searchQuery)}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
              }
            })}
          </article>
        </div>
      </div>
    </div>
  );
}
