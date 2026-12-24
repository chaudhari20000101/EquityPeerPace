import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, StickyNote } from 'lucide-react';
import type {
  CompanyPeerData,
  GuidanceCredibilitySummary,
  ManagementGuidance,
} from '../types/financial.ts';
import { triggerCsvDownload } from '../utils/peerMatrixCsvExport.ts';
import {
  createEmptyThesisNote,
  type StockThesisNote,
  type ThesisNotesMap,
} from '../utils/researchThesis.ts';
import {
  buildNotesHubRows,
  collectAllNotesTags,
  computeNotesHubSummary,
  filterAndSortNotesHubRows,
  generateGlobalNotesCsv,
  type NotesHubFilter,
  type NotesHubSort,
} from '../utils/globalNotesHub.ts';
import { NotesHubHeader } from './notesHub/NotesHubHeader.tsx';
import { NotesHubKpiAndControls } from './notesHub/NotesHubKpiAndControls.tsx';
import { NotesHubRowsList } from './notesHub/NotesHubRowsList.tsx';
import { NotesHubEditorPanel } from './notesHub/NotesHubEditorPanel.tsx';

interface GlobalNotesHubProps {
  notes: ThesisNotesMap;
  cachedPeersByTicker: Record<string, CompanyPeerData>;
  guidanceByTicker: Record<string, ManagementGuidance>;
  credibilityByTicker: Record<string, GuidanceCredibilitySummary>;
  syncStatus: 'local' | 'syncing' | 'synced' | 'error';
  onUpdateNote: (ticker: string, patch: Partial<StockThesisNote>) => void;
  onClearNote: (ticker: string) => void;
  onOpenTickerInStudy: (ticker: string) => void;
  onOpenTickersInStudy?: (tickers: string[]) => void;
  onBackHome: () => void;
  activePeerCount: number;
  onBackToStudy: () => void;
  initialSelectedTicker?: string | null;
}

export function GlobalNotesHub({
  notes,
  cachedPeersByTicker,
  guidanceByTicker,
  credibilityByTicker,
  syncStatus,
  onUpdateNote,
  onClearNote,
  onOpenTickerInStudy,
  onOpenTickersInStudy,
  onBackHome,
  activePeerCount,
  onBackToStudy,
  initialSelectedTicker = null,
}: GlobalNotesHubProps) {
  const [filter, setFilter] = useState<NotesHubFilter>('all');
  const [sort, setSort] = useState<NotesHubSort>('updated');
  const [search, setSearch] = useState('');
  const [selectedTag, setSelectedTag] = useState('');
  const [selectedTicker, setSelectedTicker] = useState<string | null>(initialSelectedTicker);
  const [addStockQuery, setAddStockQuery] = useState('');
  const [showAddPicker, setShowAddPicker] = useState(false);
  const [confirmClearTicker, setConfirmClearTicker] = useState<string | null>(null);
  const [csvExported, setCsvExported] = useState(false);
  const [exportingPdfTicker, setExportingPdfTicker] = useState<string | null>(null);

  useEffect(() => {
    if (initialSelectedTicker) {
      setSelectedTicker(initialSelectedTicker);
    }
  }, [initialSelectedTicker]);

  const allRows = useMemo(
    () => buildNotesHubRows(notes, cachedPeersByTicker),
    [notes, cachedPeersByTicker],
  );

  const summary = useMemo(() => computeNotesHubSummary(allRows), [allRows]);
  const tagCounts = useMemo(() => collectAllNotesTags(allRows), [allRows]);

  const visibleRows = useMemo(
    () => filterAndSortNotesHubRows(allRows, { filter, sort, search, selectedTag }),
    [allRows, filter, sort, search, selectedTag],
  );

  const activeTicker =
    selectedTicker && (notes[selectedTicker] || cachedPeersByTicker[selectedTicker])
      ? selectedTicker
      : visibleRows[0]?.ticker ?? null;

  const activeNote = activeTicker
    ? notes[activeTicker] ?? createEmptyThesisNote(activeTicker)
    : null;
  const activePeer = activeTicker ? cachedPeersByTicker[activeTicker] ?? null : null;
  const activeCmp =
    activePeer?.latestPrice ?? activePeer?.screener?.topRatios?.currentPrice ?? null;

  const stockPickerMatches = useMemo(() => {
    if (!showAddPicker) return [];
    const q = addStockQuery.trim().toLowerCase();
    const list = Object.values(cachedPeersByTicker);
    const filtered = q
      ? list.filter(
          (p) =>
            p.ticker.toLowerCase().includes(q) ||
            (p.companyName || '').toLowerCase().includes(q),
        )
      : list;
    return filtered.sort((a, b) => a.ticker.localeCompare(b.ticker)).slice(0, 12);
  }, [cachedPeersByTicker, addStockQuery, showAddPicker]);

  const handleExportCsv = useCallback(() => {
    if (visibleRows.length === 0) return;
    const csv = generateGlobalNotesCsv(visibleRows);
    triggerCsvDownload(csv, `equitypeerpace-all-notes-${new Date().toISOString().slice(0, 10)}.csv`);
    setCsvExported(true);
    window.setTimeout(() => setCsvExported(false), 2000);
  }, [visibleRows]);

  const handleOpenFilteredStudy = useCallback(() => {
    const batch = visibleRows.slice(0, 16).map((r) => r.ticker);
    if (batch.length === 0) return;
    if (onOpenTickersInStudy) onOpenTickersInStudy(batch);
    else onOpenTickerInStudy(batch[0]);
  }, [visibleRows, onOpenTickersInStudy, onOpenTickerInStudy]);

  const handleExportPdf = useCallback(
    async (ticker: string) => {
      const peer = cachedPeersByTicker[ticker];
      if (!peer || exportingPdfTicker) return;
      setExportingPdfTicker(ticker);
      try {
        const { exportStockResearchMemoPdf } = await import('../utils/researchThesisPdf.ts');
        const note = notes[ticker] ?? createEmptyThesisNote(ticker);
        exportStockResearchMemoPdf({
          peer,
          note,
          guidance: guidanceByTicker[ticker] ?? null,
          credibility: credibilityByTicker[ticker] ?? null,
        });
      } finally {
        setExportingPdfTicker(null);
      }
    },
    [cachedPeersByTicker, exportingPdfTicker, notes, guidanceByTicker, credibilityByTicker],
  );

  const handleToggleAddPicker = useCallback(() => {
    setShowAddPicker((prev) => !prev);
  }, []);

  const handleCloseAddPicker = useCallback(() => {
    setShowAddPicker(false);
  }, []);

  const handlePickStock = useCallback((ticker: string) => {
    setSelectedTicker(ticker);
    setShowAddPicker(false);
    setAddStockQuery('');
  }, []);

  const handleSelectRow = useCallback((ticker: string) => {
    setConfirmClearTicker(null);
    setSelectedTicker(ticker);
  }, []);

  const handleResetFilters = useCallback(() => {
    setFilter('all');
    setSearch('');
    setSelectedTag('');
  }, []);

  const handleConfirmClear = useCallback(
    (ticker: string) => {
      onClearNote(ticker);
      setConfirmClearTicker(null);
      setSelectedTicker((prev) => (prev === ticker ? null : prev));
    },
    [onClearNote],
  );

  const handleCancelClear = useCallback(() => {
    setConfirmClearTicker(null);
  }, []);

  const handleExportPdfClick = useCallback(
    (ticker: string) => {
      void handleExportPdf(ticker);
    },
    [handleExportPdf],
  );

  return (
    <section
      data-testid="global-notes-hub"
      aria-label="Global stock notes and buy-zone hub"
      className="space-y-4"
    >
      <NotesHubHeader
        syncStatus={syncStatus}
        activePeerCount={activePeerCount}
        visibleRowCount={visibleRows.length}
        csvExported={csvExported}
        showAddPicker={showAddPicker}
        addStockQuery={addStockQuery}
        stockPickerMatches={stockPickerMatches}
        notes={notes}
        onBackHome={onBackHome}
        onBackToStudy={onBackToStudy}
        onToggleAddPicker={handleToggleAddPicker}
        onCloseAddPicker={handleCloseAddPicker}
        onAddStockQueryChange={setAddStockQuery}
        onPickStock={handlePickStock}
        onExportCsv={handleExportCsv}
        onOpenFilteredStudy={handleOpenFilteredStudy}
      />

      <NotesHubKpiAndControls
        summary={summary}
        search={search}
        filter={filter}
        sort={sort}
        tagCounts={tagCounts}
        selectedTag={selectedTag}
        onSearchChange={setSearch}
        onFilterChange={setFilter}
        onSortChange={setSort}
        onTagChange={setSelectedTag}
      />

      {allRows.length === 0 && !activeNote ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-10 text-center space-y-3">
          <div className="w-10 h-10 mx-auto rounded-md bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400 flex items-center justify-center">
            <StickyNote className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              No stock notes saved yet
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
              Add your first conviction rating, buy zone, exit target, or research memo for any cached stock right here—or click the note icon next to any company inside Peer Matrix.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddPicker(true)}
            className="inline-flex items-center gap-1.5 min-h-[36px] h-9 px-4 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-slate-900"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add First Stock Note</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <NotesHubRowsList
            visibleRows={visibleRows}
            activeTicker={activeTicker}
            onSelectRow={handleSelectRow}
            onUpdateNote={onUpdateNote}
            onOpenTickerInStudy={onOpenTickerInStudy}
            onResetFilters={handleResetFilters}
          />

          {activeTicker && activeNote && (
            <NotesHubEditorPanel
              activeTicker={activeTicker}
              activeNote={activeNote}
              activePeer={activePeer}
              activeCmp={activeCmp}
              exportingPdfTicker={exportingPdfTicker}
              confirmClearTicker={confirmClearTicker}
              onUpdateNote={onUpdateNote}
              onRequestClear={setConfirmClearTicker}
              onConfirmClear={handleConfirmClear}
              onCancelClear={handleCancelClear}
              onOpenTickerInStudy={onOpenTickerInStudy}
              onExportPdf={handleExportPdfClick}
            />
          )}
        </div>
      )}
    </section>
  );
}
