import type { CompanyPeerData, RefetchScope, StockRefetchResponse } from '../../types/financial.ts';
import { getLatestTtmBaseline } from '../../utils/valuation.ts';
import { extractRecentQuartersForApi, getLatestFyLabel } from '../../utils/appWorkspaceHelpers.ts';
import { buildJsonAuthHeaders } from './peerLoaderHelpers.ts';

export async function refetchSingleTickerFromServer(params: {
  ticker: string;
  scope: RefetchScope;
  token: string;
  peerObj: CompanyPeerData | undefined;
  signal: AbortSignal;
}): Promise<{
  status: number;
  ok: boolean;
  payload: Partial<StockRefetchResponse> & {
    error?: string;
    rateLimited?: boolean;
    requiresAdmin?: boolean;
  };
}> {
  const { ticker, scope, token, peerObj, signal } = params;
  const bodyPayload: Record<string, unknown> = { scope, range: '5y' };
  if (scope === 'guidance' && peerObj) {
    const baseline = getLatestTtmBaseline(peerObj);
    bodyPayload.companyName = peerObj.companyName;
    bodyPayload.ttmSalesCr = baseline.sales;
    bodyPayload.ttmOpmPct = baseline.opmPct;
    bodyPayload.ttmNetProfitCr = baseline.netProfit;
    bodyPayload.ttmEps = baseline.eps;
    bodyPayload.latestPrice = peerObj.latestPrice;
    bodyPayload.recentQuarters = extractRecentQuartersForApi(peerObj);
    bodyPayload.latestFyLabel = getLatestFyLabel(peerObj);
  }

  const res = await fetch(`/api/stocks/${encodeURIComponent(ticker)}/refetch`, {
    method: 'POST',
    headers: buildJsonAuthHeaders(token),
    signal,
    body: JSON.stringify(bodyPayload),
  });

  const payload = (await res.json()) as Partial<StockRefetchResponse> & {
    error?: string;
    rateLimited?: boolean;
    requiresAdmin?: boolean;
  };

  return { status: res.status, ok: res.ok, payload };
}

export function buildRefetchCompletionNotice(params: {
  scope: RefetchScope;
  scopeLabel: string;
  warnings: string[];
  updatedCount: number;
  archivedCount: number;
}): { kind: 'success' | 'warning'; message: string } | null {
  const { scope, scopeLabel, warnings, updatedCount, archivedCount } = params;
  if (warnings.length > 0) {
    return { kind: 'warning', message: warnings.join(' ') };
  }
  if (updatedCount <= 0) return null;
  const extra =
    scope === 'guidance'
      ? archivedCount > 0
        ? ` (${archivedCount} prior AI ${archivedCount === 1 ? 'snapshot' : 'snapshots'} archived; manual/document entries preserved)`
        : ' (manual/document entries preserved)'
      : '';
  return {
    kind: 'success',
    message: `Refetched ${scopeLabel} for ${updatedCount} ${
      updatedCount === 1 ? 'stock' : 'stocks'
    } and saved to shared DB${extra}.`,
  };
}

