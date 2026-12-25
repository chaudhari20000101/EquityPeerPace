import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  CompanyPeerData,
  GuidanceCredibilitySummary,
  ManagementGuidance,
} from '../types/financial.ts';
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
  type NotesHubFilter,
  type NotesHubSort,
} from '../utils/globalNotesHub.ts';
import { NotesHubHeader } from './notesHub/NotesHubHeader.tsx';
import { NotesHubKpiAndControls } from './notesHub/NotesHubKpiAndControls.tsx';
import { NotesHubBulkBar } from './notesHub/NotesHubBulkBar.tsx';
import { NotesHubRowsList } from './notesHub/NotesHubRowsList.tsx';
import { NotesHubEditorPanel } from './notesHub/NotesHubEditorPanel.tsx';
import { NotesHubEmptyState } from './notesHub/NotesHubEmptyState.tsx';
import { useNotesHubBulk } from './notesHub/useNotesHubBulk.ts';
import { useNotesHubExports } from './notesHub/useNotesHubExports.ts';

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

  const handleAfterClearTickers = useCallback((cleared: ReadonlySet<string>) => {
    setSelectedTicker((prev) => (prev && cleared.has(prev) ? null : prev));
  }, []);

  const bulk = useNotesHubBulk({
    notes,
    allRows,
    visibleRows,
    onUpdateNote,
    onClearNote,
    onOpenTickerInStudy,
    onOpenTickersInStudy,
    onAfterClearTickers: handleAfterClearTickers,
  });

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

  const { csvExported, exportingPdfTicker, handleExportCsv, handleExportPdfClick } =
    useNotesHubExports({
      notes,
      visibleRows,
      cachedPeersByTicker,
      guidanceByTicker,
      credibilityByTicker,
    });

  const handleOpenFilteredStudy = useCallback(() => {
    const batch = visibleRows.slice(0, 16).map((r) => r.ticker);
    if (batch.length === 0) return;
    if (onOpenTickersInStudy) onOpenTickersInStudy(batch);
    else onOpenTickerInStudy(batch[0]);
  }, [visibleRows, onOpenTickersInStudy, onOpenTickerInStudy]);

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
        <NotesHubEmptyState onAddFirstNote={() => setShowAddPicker(true)} />
      ) : (
        <div className="space-y-3">
          <NotesHubBulkBar
            selectedCount={bulk.selectedTickers.size}
            removableTags={bulk.removableTags}
            feedbackMessage={bulk.feedbackMessage}
            onBulkAddTag={bulk.handleBulkAddTag}
            onBulkRemoveTag={bulk.handleBulkRemoveTag}
            onBulkSetConviction={bulk.handleBulkSetConviction}
            onBulkSetStance={bulk.handleBulkSetStance}
            onOpenSelectedStudy={bulk.handleOpenSelectedStudy}
            onBulkClearNotes={bulk.handleBulkClearNotes}
            onClearSelection={bulk.handleClearSelection}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <NotesHubRowsList
              visibleRows={visibleRows}
              activeTicker={activeTicker}
              selectedTickers={bulk.selectedTickers}
              allVisibleSelected={bulk.allVisibleSelected}
              onToggleRowSelect={bulk.handleToggleRowSelect}
              onToggleSelectAllVisible={bulk.handleToggleSelectAllVisible}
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
        </div>
      )}
    </section>
  );
}
