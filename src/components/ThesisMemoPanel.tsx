import { useCallback, useMemo, useState } from 'react';
import type {
  CompanyPeerData,
  GuidanceCredibilitySummary,
  ManagementGuidance,
} from '../types/financial.ts';
import { triggerCsvDownload } from '../utils/peerMatrixCsvExport.ts';
import { computePeerScenarioRow } from '../utils/valuationScenarios.ts';
import {
  createEmptyThesisNote,
  generateThesisBasketCsv,
  getConvictionTone,
  hasThesisContent,
  type StockThesisNote,
  type ThesisNotesMap,
} from '../utils/researchThesis.ts';
import { useTheme } from '../context/ThemeContext.tsx';
import {
  ThesisTrackerList,
  type ThesisTrackerFilter,
} from './thesisMemo/ThesisTrackerList.tsx';
import { ThesisMemoEditor } from './thesisMemo/ThesisMemoEditor.tsx';

export { getConvictionTone };

interface ThesisMemoPanelProps {
  peers: CompanyPeerData[];
  notes: ThesisNotesMap;
  onUpdateNote: (ticker: string, patch: Partial<StockThesisNote>) => void;
  onClearNote: (ticker: string) => void;
  guidanceByTicker: Record<string, ManagementGuidance>;
  credibilityByTicker: Record<string, GuidanceCredibilitySummary>;
  focalTicker: string | null;
  onFocusPeer: (ticker: string) => void;
  syncStatus?: 'local' | 'syncing' | 'synced' | 'error';
}

export function ThesisMemoPanel({
  peers,
  notes,
  onUpdateNote,
  onClearNote,
  guidanceByTicker,
  credibilityByTicker,
  focalTicker,
  onFocusPeer,
  syncStatus = 'local',
}: ThesisMemoPanelProps) {
  const { isDark } = useTheme();
  const [csvExported, setCsvExported] = useState(false);
  const [exportingPdfTicker, setExportingPdfTicker] = useState<string | null>(null);
  const [trackerFilter, setTrackerFilter] = useState<ThesisTrackerFilter>('all');
  const [trackerSearch, setTrackerSearch] = useState('');
  const [confirmClearTicker, setConfirmClearTicker] = useState<string | null>(null);

  const selectedPeer = peers.find((p) => p.ticker === focalTicker) ?? peers[0] ?? null;
  const selectedNote = selectedPeer
    ? (notes[selectedPeer.ticker] ?? createEmptyThesisNote(selectedPeer.ticker))
    : null;

  const selectedScenario = useMemo(() => {
    if (!selectedPeer) return null;
    return computePeerScenarioRow({
      peer: selectedPeer,
      peerIndex: Math.max(
        0,
        peers.findIndex((p) => p.ticker === selectedPeer.ticker),
      ),
      guidance: guidanceByTicker[selectedPeer.ticker] ?? null,
      mode: 'pe',
    });
  }, [selectedPeer, peers, guidanceByTicker]);

  const filterCounts = useMemo(() => {
    let withNotes = 0;
    let inBuyZone = 0;
    let highConviction = 0;
    for (const peer of peers) {
      const note = notes[peer.ticker];
      if (!note) continue;
      if (hasThesisContent(note)) withNotes++;
      if (note.conviction === 'High') highConviction++;
      const cmp = peer.latestPrice ?? peer.screener.topRatios.currentPrice;
      if (cmp !== null && note.targetBuyPrice !== null && cmp <= note.targetBuyPrice) {
        inBuyZone++;
      }
    }
    return { withNotes, inBuyZone, highConviction };
  }, [peers, notes]);

  const filteredPeers = useMemo(() => {
    const q = trackerSearch.trim().toLowerCase();
    return peers
      .map((peer, idx) => ({ peer, idx }))
      .filter(({ peer }) => {
        const note = notes[peer.ticker] ?? createEmptyThesisNote(peer.ticker);
        const cmp = peer.latestPrice ?? peer.screener.topRatios.currentPrice;
        if (trackerFilter === 'notes' && !hasThesisContent(note)) return false;
        if (trackerFilter === 'high' && note.conviction !== 'High') return false;
        if (
          trackerFilter === 'buy_zone' &&
          !(cmp !== null && note.targetBuyPrice !== null && cmp <= note.targetBuyPrice)
        ) {
          return false;
        }
        if (q) {
          const hay = [peer.ticker, peer.companyName, note.thesis, note.catalysts, note.risks]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
  }, [peers, notes, trackerFilter, trackerSearch]);

  const handleExportBasketCsv = useCallback(() => {
    if (peers.length === 0) return;
    const csv = generateThesisBasketCsv(peers, notes, credibilityByTicker);
    const slug = peers
      .slice(0, 4)
      .map((p) => p.ticker.toLowerCase())
      .join('-');
    triggerCsvDownload(csv, `equitypeerpace-thesis-${slug || 'basket'}.csv`);
    setCsvExported(true);
    window.setTimeout(() => setCsvExported(false), 2000);
  }, [peers, notes, credibilityByTicker]);

  const handleDownloadMemoPdf = useCallback(
    async (peer: CompanyPeerData) => {
      if (exportingPdfTicker) return;
      setExportingPdfTicker(peer.ticker);
      try {
        const { exportStockResearchMemoPdf } = await import('../utils/researchThesisPdf.ts');
        const note = notes[peer.ticker] ?? createEmptyThesisNote(peer.ticker);
        exportStockResearchMemoPdf({
          peer,
          note,
          guidance: guidanceByTicker[peer.ticker] ?? null,
          credibility: credibilityByTicker[peer.ticker] ?? null,
        });
      } finally {
        setExportingPdfTicker(null);
      }
    },
    [exportingPdfTicker, notes, guidanceByTicker, credibilityByTicker],
  );

  const handleSelectPeer = useCallback(
    (ticker: string) => {
      setConfirmClearTicker(null);
      onFocusPeer(ticker);
    },
    [onFocusPeer],
  );

  const handleResetFilters = useCallback(() => {
    setTrackerFilter('all');
    setTrackerSearch('');
  }, []);

  if (!selectedPeer || !selectedNote) return null;

  return (
    <div
      className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start"
      data-testid="thesis-memo-panel"
    >
      <ThesisTrackerList
        peersCount={peers.length}
        filteredPeers={filteredPeers}
        notes={notes}
        selectedTicker={selectedPeer.ticker}
        isDark={isDark}
        syncStatus={syncStatus}
        csvExported={csvExported}
        exportingPdfTicker={exportingPdfTicker}
        trackerFilter={trackerFilter}
        trackerSearch={trackerSearch}
        filterCounts={filterCounts}
        onSearchChange={setTrackerSearch}
        onFilterChange={setTrackerFilter}
        onResetFilters={handleResetFilters}
        onExportCsv={handleExportBasketCsv}
        onSelectPeer={handleSelectPeer}
        onDownloadMemoPdf={(peer) => void handleDownloadMemoPdf(peer)}
      />

      <ThesisMemoEditor
        selectedPeer={selectedPeer}
        selectedNote={selectedNote}
        selectedScenario={selectedScenario}
        selectedCred={credibilityByTicker[selectedPeer.ticker] ?? null}
        confirmClearTicker={confirmClearTicker}
        exportingPdfTicker={exportingPdfTicker}
        onUpdateNote={onUpdateNote}
        onClearNote={onClearNote}
        onSetConfirmClearTicker={setConfirmClearTicker}
        onDownloadMemoPdf={(peer) => void handleDownloadMemoPdf(peer)}
      />
    </div>
  );
}
