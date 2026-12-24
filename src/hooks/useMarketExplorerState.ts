import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import type {
  CompanyPeerData,
  SavedPeerList,
  ScreenerMarketCompany,
} from '../types/financial.ts';
import { useScreenerMarketData } from './useScreenerMarketData.ts';
import { useMarketExplorerFilters } from './useMarketExplorerFilters.ts';
import type {
  SaveMarketPeerListPayload,
  SelectedPeerChip,
} from '../components/screenerMarket/marketExplorerUtils.ts';

interface UseMarketExplorerStateParams {
  isOpen: boolean;
  cachedPeersByTicker: Record<string, CompanyPeerData>;
  initialTickers?: string[];
  adminToken?: string | null;
  onRequireAdmin?: (reason: string) => void;
  onClose: () => void;
  onSavePeerList: (payload: SaveMarketPeerListPayload) => SavedPeerList | null;
}

export function useMarketExplorerState({
  isOpen,
  cachedPeersByTicker,
  initialTickers,
  adminToken,
  onRequireAdmin,
  onClose,
  onSavePeerList,
}: UseMarketExplorerStateParams) {
  const [urlInput, setUrlInput] = useState('');
  const [showUrlBar, setShowUrlBar] = useState(false);

  const [selectedPeers, setSelectedPeers] = useState<SelectedPeerChip[]>([]);
  const [listName, setListName] = useState('');
  const [hasEditedListName, setHasEditedListName] = useState(false);
  const [sectorTag, setSectorTag] = useState('');
  const [notes, setNotes] = useState('');
  const [trayError, setTrayError] = useState<string | null>(null);

  const resetCompanySearchRef = useRef<() => void>(() => {});

  const handleIndustryLoaded = useCallback(
    (industryName: string) => {
      if (!hasEditedListName) {
        setListName(industryName);
      }
      setSectorTag(industryName);
    },
    [hasEditedListName],
  );

  const handleResetCompanySearch = useCallback(() => {
    resetCompanySearchRef.current();
  }, []);

  const marketData = useScreenerMarketData({
    adminToken,
    onRequireAdmin,
    onIndustryLoaded: handleIndustryLoaded,
    onResetCompanySearch: handleResetCompanySearch,
  });

  const { loadDirectory, loadIndustry, setUploadNotice, industryDetail } = marketData;
  const filters = useMarketExplorerFilters(marketData.directory, industryDetail);
  const { setCompanySearch } = filters;

  useEffect(() => {
    resetCompanySearchRef.current = () => setCompanySearch('');
  }, [setCompanySearch]);

  useEffect(() => {
    if (!isOpen) return;
    setTrayError(null);
    setUploadNotice(null);
    if (initialTickers && initialTickers.length > 0) {
      setSelectedPeers(
        initialTickers.map((ticker) => ({
          ticker,
          name: cachedPeersByTicker[ticker]?.companyName || ticker,
        })),
      );
    } else {
      setSelectedPeers([]);
    }
    setListName('');
    setHasEditedListName(false);
    setSectorTag('');
    setNotes('');
    void loadDirectory(false);
  }, [isOpen, initialTickers, cachedPeersByTicker, loadDirectory, setUploadNotice]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const selectedTickerSet = useMemo(
    () => new Set(selectedPeers.map((p) => p.ticker)),
    [selectedPeers],
  );

  const toggleCompany = (company: ScreenerMarketCompany) => {
    setTrayError(null);
    setSelectedPeers((prev) => {
      if (prev.some((p) => p.ticker === company.ticker)) {
        return prev.filter((p) => p.ticker !== company.ticker);
      }
      return [
        ...prev,
        {
          ticker: company.ticker,
          name: company.name,
          industryName: industryDetail?.industryName,
        },
      ];
    });
  };

  const selectTopVisible = (count: number) => {
    setTrayError(null);
    const ranked = filters.companySort
      ? filters.filteredCompanies.slice(0, count)
      : [...filters.filteredCompanies]
          .sort((a, b) => (b.marketCapCr ?? -1) - (a.marketCapCr ?? -1))
          .slice(0, count);

    setSelectedPeers((prev) => {
      const existing = new Set(prev.map((p) => p.ticker));
      const next = [...prev];
      for (const comp of ranked) {
        if (existing.has(comp.ticker)) continue;
        existing.add(comp.ticker);
        next.push({
          ticker: comp.ticker,
          name: comp.name,
          industryName: industryDetail?.industryName,
        });
      }
      return next;
    });
  };

  const handleLoadUrlSubmit = (e: FormEvent) => {
    e.preventDefault();
    const raw = urlInput.trim();
    if (!raw) return;
    void loadIndustry(raw, 1, false);
  };

  const handleSave = (openStudyAfterSave: boolean) => {
    setTrayError(null);
    if (selectedPeers.length === 0) {
      setTrayError('Select at least 1 company from the table to save a peer list.');
      return;
    }

    const finalName =
      listName.trim() ||
      industryDetail?.industryName ||
      `Custom Peer List (${selectedPeers.length})`;

    const saved = onSavePeerList({
      name: finalName,
      tickers: selectedPeers.map((p) => p.ticker),
      sectorTag: sectorTag.trim() || industryDetail?.industryName || undefined,
      notes: notes.trim() || undefined,
      sourceIndustryPath: industryDetail?.industryPath,
      sourceIndustryName: industryDetail?.industryName,
      openStudyAfterSave,
    });

    if (saved) {
      onClose();
    }
  };

  return {
    marketData,
    ...filters,
    urlInput,
    setUrlInput,
    showUrlBar,
    setShowUrlBar,
    selectedPeers,
    setSelectedPeers,
    listName,
    setListName,
    setHasEditedListName,
    notes,
    setNotes,
    trayError,
    selectedTickerSet,
    toggleCompany,
    selectTopVisible,
    handleLoadUrlSubmit,
    handleSave,
  };
}
