import { useCallback, useState } from 'react';
import type {
  CompanyPeerData,
  GuidanceCredibilitySummary,
  ManagementGuidance,
} from '../../types/financial.ts';
import { generateGlobalNotesCsv, type NotesHubRow } from '../../utils/globalNotesHub.ts';
import { triggerCsvDownload } from '../../utils/peerMatrixCsvExport.ts';
import { createEmptyThesisNote, type ThesisNotesMap } from '../../utils/researchThesis.ts';

interface UseNotesHubExportsOptions {
  notes: ThesisNotesMap;
  visibleRows: NotesHubRow[];
  cachedPeersByTicker: Record<string, CompanyPeerData>;
  guidanceByTicker: Record<string, ManagementGuidance>;
  credibilityByTicker: Record<string, GuidanceCredibilitySummary>;
}

export function useNotesHubExports({
  notes,
  visibleRows,
  cachedPeersByTicker,
  guidanceByTicker,
  credibilityByTicker,
}: UseNotesHubExportsOptions) {
  const [csvExported, setCsvExported] = useState(false);
  const [exportingPdfTicker, setExportingPdfTicker] = useState<string | null>(null);

  const handleExportCsv = useCallback(() => {
    if (visibleRows.length === 0) return;
    const csv = generateGlobalNotesCsv(visibleRows);
    triggerCsvDownload(csv, `equitypeerpace-all-notes-${new Date().toISOString().slice(0, 10)}.csv`);
    setCsvExported(true);
    window.setTimeout(() => setCsvExported(false), 2000);
  }, [visibleRows]);

  const handleExportPdf = useCallback(
    async (ticker: string) => {
      const peer = cachedPeersByTicker[ticker];
      if (!peer || exportingPdfTicker) return;
      setExportingPdfTicker(ticker);
      try {
        const { exportStockResearchMemoPdf } = await import('../../utils/researchThesisPdf.ts');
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

  const handleExportPdfClick = useCallback(
    (ticker: string) => {
      void handleExportPdf(ticker);
    },
    [handleExportPdf],
  );

  return { csvExported, exportingPdfTicker, handleExportCsv, handleExportPdfClick };
}
