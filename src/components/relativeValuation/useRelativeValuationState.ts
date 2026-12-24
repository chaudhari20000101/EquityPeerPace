import { useEffect, useMemo, useState } from 'react';
import type { CompanyPeerData } from '../../types/financial.ts';
import { triggerCsvDownload } from '../../utils/peerMatrixCsvExport.ts';
import {
  computeRelativeValuationSeries,
  generateRelativeRatioCsv,
  type RelativeLookback,
  type RelativeRatioMetric,
} from '../../utils/relativeValuation.ts';

export function useRelativeValuationState(
  peers: CompanyPeerData[],
  focalTicker: string | null,
  reportingLagDays: number,
) {
  const [tickerA, setTickerA] = useState<string>(() =>
    focalTicker && peers.some((p) => p.ticker === focalTicker)
      ? focalTicker
      : (peers[0]?.ticker ?? ''),
  );
  const [tickerB, setTickerB] = useState<string>(() => {
    const first =
      focalTicker && peers.some((p) => p.ticker === focalTicker)
        ? focalTicker
        : (peers[0]?.ticker ?? '');
    return peers.find((p) => p.ticker !== first)?.ticker ?? '';
  });
  const [metric, setMetric] = useState<RelativeRatioMetric>('val_q_pe');
  const [lookback, setLookback] = useState<RelativeLookback>('5y');
  const [csvExported, setCsvExported] = useState(false);

  useEffect(() => {
    if (peers.length === 0) return;
    const validA = peers.some((p) => p.ticker === tickerA)
      ? tickerA
      : focalTicker && peers.some((p) => p.ticker === focalTicker)
        ? focalTicker
        : peers[0].ticker;
    if (validA !== tickerA) setTickerA(validA);

    const validB =
      peers.some((p) => p.ticker === tickerB) && tickerB !== validA
        ? tickerB
        : (peers.find((p) => p.ticker !== validA)?.ticker ?? '');
    if (validB !== tickerB) setTickerB(validB);
  }, [peers, tickerA, tickerB, focalTicker]);

  const peerA = useMemo(
    () => peers.find((p) => p.ticker === tickerA) ?? peers[0] ?? null,
    [peers, tickerA],
  );
  const peerB = useMemo(
    () =>
      peers.find((p) => p.ticker === tickerB) ??
      peers.find((p) => p.ticker !== peerA?.ticker) ??
      null,
    [peers, tickerB, peerA],
  );

  const peerAIdx = peerA ? peers.findIndex((p) => p.ticker === peerA.ticker) : 0;
  const peerBIdx = peerB ? peers.findIndex((p) => p.ticker === peerB.ticker) : 1;

  const result = useMemo(() => {
    if (!peerA || !peerB) return null;
    return computeRelativeValuationSeries(peerA, peerB, metric, reportingLagDays, lookback);
  }, [peerA, peerB, metric, reportingLagDays, lookback]);

  const stats = result?.stats ?? null;
  const yDomain = useMemo<[number, number]>(() => {
    if (!result || result.points.length === 0 || !stats) return [0, 2];
    const values = [
      ...result.points.map((p) => p.ratio),
      stats.upper1Sd,
      stats.lower1Sd,
      stats.median,
    ];
    const min = Math.min(...values);
    const max = Math.max(...values);
    const pad = Math.max(0.08, (max - min) * 0.14);
    return [Math.max(0, Number((min - pad).toFixed(2))), Number((max + pad).toFixed(2))];
  }, [result, stats]);

  const handleSwap = () => {
    if (!peerA || !peerB) return;
    setTickerA(peerB.ticker);
    setTickerB(peerA.ticker);
  };

  const handleExportCsv = () => {
    if (!result || result.points.length === 0) return;
    const csv = generateRelativeRatioCsv(result);
    const shortMetric = metric.replace('val_q_', '');
    triggerCsvDownload(
      csv,
      `equitypeerpace-relative-${shortMetric}-${result.tickerA.toLowerCase()}-vs-${result.tickerB.toLowerCase()}.csv`,
    );
    setCsvExported(true);
    window.setTimeout(() => setCsvExported(false), 2000);
  };

  const verdict =
    stats?.pctVsMedian == null
      ? null
      : stats.pctVsMedian >= 12
        ? {
            label: `${peerA?.ticker} rich vs ${peerB?.ticker}`,
            tone: 'text-red-700 dark:text-red-400',
          }
        : stats.pctVsMedian <= -12
          ? {
              label: `${peerA?.ticker} cheap vs ${peerB?.ticker}`,
              tone: 'text-emerald-700 dark:text-emerald-400',
            }
          : {
              label: 'Near historical median',
              tone: 'text-slate-600 dark:text-slate-300',
            };

  return {
    tickerA,
    setTickerA,
    tickerB,
    setTickerB,
    metric,
    setMetric,
    lookback,
    setLookback,
    csvExported,
    peerA,
    peerB,
    peerAIdx,
    peerBIdx,
    result,
    stats,
    yDomain,
    verdict,
    handleSwap,
    handleExportCsv,
  };
}
