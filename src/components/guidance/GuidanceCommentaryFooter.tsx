import { ExternalLink } from 'lucide-react';
import type { ManagementGuidance } from '../../types/financial.ts';

interface GuidanceCommentaryFooterProps {
  guidance: ManagementGuidance;
}

export function GuidanceCommentaryFooter({ guidance }: GuidanceCommentaryFooterProps) {
  if (guidance.statements.length === 0 && guidance.sources.length === 0) {
    return null;
  }

  return (
    <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/30 space-y-2">
      <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
        Management Commentary &amp; Grounded Sources · {guidance.sourceSummary}
      </div>
      {guidance.statements.length > 0 && (
        <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
          {guidance.statements.map((stmt, sIdx) => (
            <li key={sIdx} className="leading-relaxed">
              {stmt}
            </li>
          ))}
        </ul>
      )}
      {guidance.sources.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1">
          {guidance.sources.map((src, cIdx) => (
            <a
              key={cIdx}
              href={src.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 text-[11px] text-blue-700 dark:text-blue-400 hover:underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 max-w-[260px] truncate"
            >
              <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{src.title}</span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
