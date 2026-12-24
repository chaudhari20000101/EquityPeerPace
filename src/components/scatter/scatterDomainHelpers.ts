import type { ValuationGrowthScatterPoint } from '../../utils/valuationScenarios.ts';

export interface ScatterDomains {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export function formatScatterAxisVal(value: number, unit: 'x' | '%'): string {
  const rounded = Math.round(value * 10) / 10;
  return unit === 'x' ? `${rounded}x` : `${rounded}%`;
}

export function computeScatterDomains(
  points: Pick<ValuationGrowthScatterPoint, 'x' | 'y'>[],
  xUnit: 'x' | '%',
): ScatterDomains {
  if (points.length === 0) {
    return {
      xMin: 0,
      xMax: 50,
      yMin: 0,
      yMax: 40,
    };
  }
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const padX = Math.max((maxX - minX) * 0.16, Math.abs(maxX) * 0.08, 2);
  const padY = Math.max((maxY - minY) * 0.18, Math.abs(maxY) * 0.08, 2);
  return {
    xMin: xUnit === 'x' ? Math.max(0, Math.floor(minX - padX)) : Math.floor(minX - padX),
    xMax: Math.ceil(maxX + padX),
    yMin: Math.floor(minY - padY),
    yMax: Math.ceil(maxY + padY),
  };
}

export function getScatterQuadrantTone(q: ValuationGrowthScatterPoint['quadrant']): string {
  if (q === 'ideal') return 'text-emerald-700 dark:text-emerald-400';
  if (q === 'premium_growth') return 'text-blue-700 dark:text-blue-400';
  if (q === 'cheap_slow') return 'text-amber-700 dark:text-amber-400';
  return 'text-red-700 dark:text-red-400';
}

export function getScatterQuadrantName(
  q: ValuationGrowthScatterPoint['quadrant'],
  labels: { topLeft: string; topRight: string; bottomLeft: string; bottomRight: string },
  lowerIsBetter: boolean,
): string {
  if (lowerIsBetter) {
    if (q === 'ideal') return labels.topLeft;
    if (q === 'premium_growth') return labels.topRight;
    if (q === 'cheap_slow') return labels.bottomLeft;
    return labels.bottomRight;
  }
  if (q === 'ideal') return labels.topRight;
  if (q === 'premium_growth') return labels.topLeft;
  if (q === 'cheap_slow') return labels.bottomRight;
  return labels.bottomLeft;
}
