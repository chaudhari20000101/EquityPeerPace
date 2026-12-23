import { useCallback, useRef, useState, type ChangeEvent } from 'react';
import type {
  ScreenerIndustryDetailResponse,
  ScreenerMarketDirectoryResponse,
} from '../types/financial.ts';
import {
  loadMarketDirectoryFromLocalDb,
  loadMarketIndustryFromLocalDb,
  saveMarketDirectoryToLocalDb,
  saveMarketIndustryToLocalDb,
} from '../utils/localWorkspaceDb.ts';

interface UseScreenerMarketDataParams {
  adminToken?: string | null;
  onRequireAdmin?: (reason: string) => void;
  onIndustryLoaded: (industryName: string) => void;
  onResetCompanySearch: () => void;
}

export function useScreenerMarketData({
  adminToken,
  onRequireAdmin,
  onIndustryLoaded,
  onResetCompanySearch,
}: UseScreenerMarketDataParams) {
  const [directory, setDirectory] = useState<ScreenerMarketDirectoryResponse | null>(null);
  const [isLoadingDirectory, setIsLoadingDirectory] = useState(false);
  const [directoryError, setDirectoryError] = useState<string | null>(null);

  const [selectedIndustryPath, setSelectedIndustryPath] = useState<string | null>(null);
  const [industryDetail, setIndustryDetail] = useState<ScreenerIndustryDetailResponse | null>(null);
  const [isLoadingIndustry, setIsLoadingIndustry] = useState(false);
  const [industryError, setIndustryError] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);

  const htmlFileInputRef = useRef<HTMLInputElement | null>(null);

  const loadDirectory = useCallback(
    async (forceRefresh = false) => {
      setDirectoryError(null);
      if (forceRefresh && !adminToken && onRequireAdmin) {
        onRequireAdmin(
          'Admin access is required to refresh the cached Screener.in industry directory.',
        );
        return;
      }
      if (!forceRefresh) {
        const localCached = await loadMarketDirectoryFromLocalDb();
        if (localCached && localCached.industries.length > 0) {
          setDirectory(localCached);
          return;
        }
      }

      setIsLoadingDirectory(true);
      try {
        const headers: HeadersInit = {};
        if (adminToken) headers.Authorization = `Bearer ${adminToken}`;
        const res = await fetch(`/api/screener/market${forceRefresh ? '?refresh=true' : ''}`, {
          headers,
        });
        const payload = (await res.json()) as Partial<ScreenerMarketDirectoryResponse> & {
          error?: string;
          requiresAdmin?: boolean;
        };
        if (res.status === 401 && payload.requiresAdmin && onRequireAdmin) {
          onRequireAdmin(
            payload.error || 'Admin access is required to refresh the Screener.in directory.',
          );
          return;
        }
        if (!res.ok || !Array.isArray(payload.industries)) {
          throw new Error(payload.error || 'Failed to load Screener.in industry directory.');
        }
        const nextDir: ScreenerMarketDirectoryResponse = {
          industries: payload.industries,
          fetchedAt: payload.fetchedAt || new Date().toISOString(),
          fromCache: payload.fromCache,
        };
        setDirectory(nextDir);
        void saveMarketDirectoryToLocalDb(nextDir);
      } catch (err) {
        setDirectoryError(
          err instanceof Error
            ? err.message
            : 'Unable to load Screener.in /market/ directory right now.',
        );
      } finally {
        setIsLoadingDirectory(false);
      }
    },
    [adminToken, onRequireAdmin],
  );

  const loadIndustry = useCallback(
    async (pathOrUrl: string, page = 1, forceRefresh = false) => {
      setIndustryError(null);
      if (forceRefresh && !adminToken && onRequireAdmin) {
        onRequireAdmin('Admin access is required to refresh cached Screener.in industry pages.');
        return;
      }
      onResetCompanySearch();
      const isDirectUrl = /^https?:\/\//i.test(pathOrUrl.trim());

      if (!forceRefresh && !isDirectUrl) {
        const localCached = await loadMarketIndustryFromLocalDb(pathOrUrl, page);
        if (localCached && localCached.companies.length > 0) {
          setSelectedIndustryPath(localCached.industryPath);
          setIndustryDetail(localCached);
          onIndustryLoaded(localCached.industryName);
          return;
        }
      }

      setIsLoadingIndustry(true);
      try {
        const params = new URLSearchParams();
        if (isDirectUrl) {
          params.set('url', pathOrUrl.trim());
        } else {
          params.set('path', pathOrUrl.trim());
        }
        if (page > 1) params.set('page', String(page));
        if (forceRefresh) params.set('refresh', 'true');

        const headers: HeadersInit = {};
        if (adminToken) headers.Authorization = `Bearer ${adminToken}`;
        const res = await fetch(`/api/screener/market/industry?${params.toString()}`, {
          headers,
        });
        const payload = (await res.json()) as Partial<ScreenerIndustryDetailResponse> & {
          error?: string;
          requiresAdmin?: boolean;
        };
        if (res.status === 401 && payload.requiresAdmin && onRequireAdmin) {
          onRequireAdmin(
            payload.error || 'Admin access is required to refresh Screener.in industry pages.',
          );
          return;
        }
        if (!res.ok || !Array.isArray(payload.companies)) {
          throw new Error(payload.error || 'Failed to load Screener.in industry companies.');
        }

        const detail: ScreenerIndustryDetailResponse = {
          industryPath: payload.industryPath || pathOrUrl,
          industryUrl: payload.industryUrl || `https://www.screener.in${pathOrUrl}`,
          industryName: payload.industryName || 'Screener Industry',
          breadcrumbs: Array.isArray(payload.breadcrumbs) ? payload.breadcrumbs : [],
          companies: payload.companies,
          page: payload.page ?? page,
          totalPages: payload.totalPages ?? 1,
          fetchedAt: payload.fetchedAt || new Date().toISOString(),
          fromCache: payload.fromCache,
        };
        setSelectedIndustryPath(detail.industryPath);
        setIndustryDetail(detail);
        onIndustryLoaded(detail.industryName);
        void saveMarketIndustryToLocalDb(detail);
      } catch (err) {
        setIndustryError(
          err instanceof Error
            ? err.message
            : 'Unable to load companies for this Screener.in industry.',
        );
      } finally {
        setIsLoadingIndustry(false);
      }
    },
    [adminToken, onRequireAdmin, onIndustryLoaded, onResetCompanySearch],
  );

  const handleUploadMarketHtml = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadNotice(null);
    setDirectoryError(null);
    setIndustryError(null);

    try {
      const html = await file.text();
      const res = await fetch('/api/screener/market/import-html', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ html, fileName: file.name }),
      });
      const payload = (await res.json()) as {
        kind?: 'directory' | 'industry';
        directory?: ScreenerMarketDirectoryResponse;
        industry?: ScreenerIndustryDetailResponse;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(payload.error || 'Failed to parse uploaded Screener HTML file.');
      }
      if (payload.kind === 'directory' && payload.directory) {
        setDirectory(payload.directory);
        void saveMarketDirectoryToLocalDb(payload.directory);
        setUploadNotice(
          `Loaded ${payload.directory.industries.length} industries from saved HTML (${file.name}).`,
        );
      } else if (payload.kind === 'industry' && payload.industry) {
        setSelectedIndustryPath(payload.industry.industryPath);
        setIndustryDetail(payload.industry);
        onIndustryLoaded(payload.industry.industryName);
        void saveMarketIndustryToLocalDb(payload.industry);
        setUploadNotice(
          `Loaded ${payload.industry.companies.length} companies for "${payload.industry.industryName}" from saved HTML.`,
        );
      }
    } catch (err) {
      setIndustryError(
        err instanceof Error ? err.message : 'Unable to parse uploaded Screener HTML.',
      );
    } finally {
      if (htmlFileInputRef.current) {
        htmlFileInputRef.current.value = '';
      }
    }
  };

  return {
    directory,
    isLoadingDirectory,
    directoryError,
    selectedIndustryPath,
    industryDetail,
    isLoadingIndustry,
    industryError,
    uploadNotice,
    setUploadNotice,
    htmlFileInputRef,
    loadDirectory,
    loadIndustry,
    handleUploadMarketHtml,
  };
}
