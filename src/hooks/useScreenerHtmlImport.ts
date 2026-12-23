import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react';
import type {
  CompanyPeerData,
  ImportScreenerHtmlResponse,
  PeerFetchError,
} from '../types/financial.ts';

export interface StagedHtmlFile {
  id: string;
  fileName: string;
  sizeBytes: number;
  ticker: string;
  html: string;
}

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const VALID_TICKER_RE = /^[A-Z0-9&-]{1,20}$/;

export function sanitizeClientTicker(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/\.(NS|BO)$/i, '')
    .replace(/[^A-Z0-9&-]/g, '')
    .slice(0, 20);
}

/**
 * Lightweight client-side heuristic solely to pre-fill the editable Ticker input
 * before server-side Cheerio validation. Never executes or injects HTML into the DOM.
 */
export function guessTickerFromScreenerHtml(
  html: string,
  fileName: string,
  fallbackTicker?: string | null,
): string {
  if (fallbackTicker) {
    const clean = sanitizeClientTicker(fallbackTicker);
    if (clean) return clean;
  }

  const canonicalMatch = html.match(/screener\.in\/company\/([A-Za-z0-9&-]{1,20})\//i);
  if (canonicalMatch && !/^\d+$/.test(canonicalMatch[1])) {
    const clean = sanitizeClientTicker(canonicalMatch[1]);
    if (clean) return clean;
  }

  const nseMatch = html.match(/\bNSE:\s*([A-Za-z0-9&-]{1,20})\b/i);
  if (nseMatch) {
    const clean = sanitizeClientTicker(nseMatch[1]);
    if (clean) return clean;
  }

  const stem = fileName.replace(/\.(html?|xhtml)$/i, '').trim();
  const firstToken = stem.split(/[\s_().]+/)[0] || '';
  const cleanStem = sanitizeClientTicker(firstToken);
  if (
    cleanStem.length >= 2 &&
    !/^(SCREENER|COMPANY|INDEX|PAGE|WWW|HTTPS?)$/i.test(cleanStem)
  ) {
    return cleanStem;
  }

  return '';
}

export function formatHtmlFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface UseScreenerHtmlImportOptions {
  isOpen: boolean;
  targetTicker: string | null;
  onClose: () => void;
  onImportSuccess: (result: {
    peers: CompanyPeerData[];
    warnings: string[];
    errors: PeerFetchError[];
  }) => void;
}

export function useScreenerHtmlImport({
  isOpen,
  targetTicker,
  onClose,
  onImportSuccess,
}: UseScreenerHtmlImportOptions) {
  const [stagedFiles, setStagedFiles] = useState<StagedHtmlFile[]>([]);
  const [fetchYahooPrices, setFetchYahooPrices] = useState<boolean>(true);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [serverErrors, setServerErrors] = useState<PeerFetchError[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setStagedFiles([]);
    setFetchYahooPrices(true);
    setIsDragging(false);
    setIsImporting(false);
    setLocalError(null);
    setServerErrors([]);
  }, [isOpen, targetTicker]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isImporting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isImporting, onClose]);

  const safeTargetTicker = targetTicker ? sanitizeClientTicker(targetTicker) : '';
  const screenerTargetUrl = safeTargetTicker
    ? `https://www.screener.in/company/${encodeURIComponent(safeTargetTicker)}/consolidated/`
    : 'https://www.screener.in/';

  const ingestFileList = async (files: FileList | File[]) => {
    setLocalError(null);
    setServerErrors([]);

    const incoming = Array.from(files);
    if (incoming.length === 0) return;

    const nextStaged: StagedHtmlFile[] = [];
    const rejectedMessages: string[] = [];

    for (let i = 0; i < incoming.length; i++) {
      const file = incoming[i];
      if (!/\.(html?|xhtml)$/i.test(file.name) && file.type !== 'text/html') {
        rejectedMessages.push(`"${file.name}" is not an .html or .htm file.`);
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        rejectedMessages.push(
          `"${file.name}" (${formatHtmlFileSize(file.size)}) exceeds the 5 MB cap. Save as "Webpage, HTML Only".`,
        );
        continue;
      }
      if (file.size === 0) {
        rejectedMessages.push(`"${file.name}" is empty.`);
        continue;
      }

      try {
        const htmlText = await file.text();
        const fallback =
          safeTargetTicker && stagedFiles.length === 0 && nextStaged.length === 0
            ? safeTargetTicker
            : null;
        const guessed = guessTickerFromScreenerHtml(htmlText, file.name, fallback);
        nextStaged.push({
          id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
          fileName: file.name,
          sizeBytes: file.size,
          ticker: guessed,
          html: htmlText,
        });
      } catch {
        rejectedMessages.push(`Could not read "${file.name}".`);
      }
    }

    if (rejectedMessages.length > 0) {
      setLocalError(rejectedMessages.join(' '));
    }
    if (nextStaged.length > 0) {
      setStagedFiles((prev) => [...prev, ...nextStaged]);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      void ingestFileList(e.target.files);
      e.target.value = '';
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files) {
      void ingestFileList(e.dataTransfer.files);
    }
  };

  const handleTickerEdit = (id: string, value: string) => {
    setStagedFiles((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, ticker: value.toUpperCase().replace(/[^A-Z0-9&-]/g, '').slice(0, 20) }
          : item,
      ),
    );
  };

  const handleRemoveStaged = (id: string) => {
    setStagedFiles((prev) => prev.filter((item) => item.id !== id));
    setLocalError(null);
  };

  const handleSubmitImport = async () => {
    if (stagedFiles.length === 0 || isImporting) return;

    const invalidFile = stagedFiles.find(
      (f) => f.ticker.trim().length > 0 && !VALID_TICKER_RE.test(f.ticker.trim()),
    );
    if (invalidFile) {
      setLocalError(
        `Invalid ticker "${invalidFile.ticker}" for "${invalidFile.fileName}". Use standard NSE/BSE symbols (e.g., TRENT).`,
      );
      return;
    }

    setIsImporting(true);
    setLocalError(null);
    setServerErrors([]);

    try {
      const res = await fetch('/api/peers/import-html', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          files: stagedFiles.map((f) => ({
            fileName: f.fileName,
            ticker: f.ticker.trim() || undefined,
            html: f.html,
          })),
          fetchYahooPrices,
          range: '5y',
        }),
      });

      const payload = (await res.json()) as ImportScreenerHtmlResponse & { error?: string };
      if (!res.ok) {
        setLocalError(payload.error || `HTML import failed (HTTP ${res.status}).`);
        setIsImporting(false);
        return;
      }

      const importedPeers = Array.isArray(payload.peers) ? payload.peers : [];
      const warnings = Array.isArray(payload.warnings) ? payload.warnings : [];
      const errors = Array.isArray(payload.errors) ? payload.errors : [];

      if (importedPeers.length === 0) {
        setServerErrors(errors);
        if (errors.length === 0) {
          setLocalError('No valid Screener.in company financials were parsed from the uploaded file(s).');
        }
        setIsImporting(false);
        return;
      }

      onImportSuccess({ peers: importedPeers, warnings, errors });
      onClose();
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Network error importing saved Screener.in HTML.',
      );
      setIsImporting(false);
    }
  };

  return {
    stagedFiles,
    fetchYahooPrices,
    setFetchYahooPrices,
    isDragging,
    setIsDragging,
    isImporting,
    localError,
    serverErrors,
    fileInputRef,
    safeTargetTicker,
    screenerTargetUrl,
    handleFileChange,
    handleDrop,
    handleTickerEdit,
    handleRemoveStaged,
    handleSubmitImport,
  };
}
