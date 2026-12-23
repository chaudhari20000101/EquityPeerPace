import { Bug, FileWarning, Lightbulb, MessageSquare, TrendingUp } from 'lucide-react';
import type { FeedbackCategory, RoadmapStatus } from '../../types/financial.ts';

export function getFeedbackCategoryIcon(category: FeedbackCategory) {
  switch (category) {
    case 'bug_report':
      return Bug;
    case 'feature_request':
      return Lightbulb;
    case 'stock_request':
      return TrendingUp;
    case 'guidance_correction':
      return FileWarning;
    case 'general_message':
      return MessageSquare;
  }
}

export function getRoadmapStatusBadgeClass(status: RoadmapStatus): string {
  switch (status) {
    case 'in_progress':
      return 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800';
    case 'planned':
      return 'bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800';
    case 'shipped':
      return 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
    case 'under_review':
    default:
      return 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';
  }
}

export function formatFeedbackShortDate(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  return new Date(ms).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: '2-digit',
  });
}
