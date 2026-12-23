import type { ReactNode } from 'react';
import type { MarkdownBlock } from './markdownParser.ts';

function highlightQuery(text: string, query: string): ReactNode {
  if (!query.trim()) return text;
  const escaped = query.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  if (parts.length === 1) return text;
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <mark
        key={idx}
        className="bg-amber-200/80 dark:bg-amber-400/30 text-slate-900 dark:text-amber-100 rounded-xs px-0.5"
      >
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

/**
 * Renders safe inline Markdown formatting (`code`, **bold**, *italic*) as React nodes.
 */
export function renderInlineMarkdown(text: string, query: string): ReactNode {
  const tokenRegex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  const segments = text.split(tokenRegex);

  return segments.map((seg, idx) => {
    if (!seg) return null;
    if (seg.startsWith('`') && seg.endsWith('`') && seg.length >= 2) {
      return (
        <code
          key={idx}
          className="font-mono text-[12px] bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700"
        >
          {highlightQuery(seg.slice(1, -1), query)}
        </code>
      );
    }
    if (seg.startsWith('**') && seg.endsWith('**') && seg.length >= 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900 dark:text-slate-100">
          {highlightQuery(seg.slice(2, -2), query)}
        </strong>
      );
    }
    if (seg.startsWith('*') && seg.endsWith('*') && seg.length >= 2) {
      return (
        <em key={idx} className="italic text-slate-800 dark:text-slate-200">
          {highlightQuery(seg.slice(1, -1), query)}
        </em>
      );
    }
    return <span key={idx}>{highlightQuery(seg, query)}</span>;
  });
}

export function MarkdownBlockList({
  blocks,
  searchQuery,
}: {
  blocks: MarkdownBlock[];
  searchQuery: string;
}) {
  return (
    <>
      {blocks.map((block, idx) => {
        switch (block.type) {
          case 'heading': {
            if (block.level === 1) {
              return (
                <h1
                  key={idx}
                  id={block.id}
                  className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight pb-2 border-b border-slate-200 dark:border-slate-800"
                >
                  {renderInlineMarkdown(block.text, searchQuery)}
                </h1>
              );
            }
            if (block.level === 2) {
              return (
                <h2
                  key={idx}
                  id={block.id}
                  className="font-display text-lg font-bold text-slate-900 dark:text-slate-100 tracking-tight pt-3 scroll-mt-4"
                >
                  {renderInlineMarkdown(block.text, searchQuery)}
                </h2>
              );
            }
            if (block.level === 3) {
              return (
                <h3
                  key={idx}
                  id={block.id}
                  className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 pt-2 scroll-mt-4"
                >
                  {renderInlineMarkdown(block.text, searchQuery)}
                </h3>
              );
            }
            return (
              <h4
                key={idx}
                id={block.id}
                className="text-xs font-bold text-slate-800 dark:text-slate-200 pt-1"
              >
                {renderInlineMarkdown(block.text, searchQuery)}
              </h4>
            );
          }

          case 'paragraph':
            return (
              <p
                key={idx}
                className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed max-w-4xl"
              >
                {renderInlineMarkdown(block.text, searchQuery)}
              </p>
            );

          case 'hr':
            return <hr key={idx} className="border-slate-200 dark:border-slate-800 my-4" />;

          case 'blockquote':
            return (
              <blockquote
                key={idx}
                className="p-3.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md text-xs text-slate-700 dark:text-slate-300 leading-relaxed"
              >
                {renderInlineMarkdown(block.text, searchQuery)}
              </blockquote>
            );

          case 'code':
            return (
              <pre
                key={idx}
                className="p-4 bg-slate-900 dark:bg-slate-950 text-slate-100 dark:border dark:border-slate-800 rounded-md overflow-x-auto text-xs font-mono leading-relaxed"
              >
                <code>{block.code}</code>
              </pre>
            );

          case 'ul':
            return (
              <ul key={idx} className="list-disc pl-5 space-y-1.5 max-w-4xl">
                {block.items.map((item, itemIdx) => (
                  <li key={itemIdx} className="text-sm text-slate-700 dark:text-slate-300">
                    {renderInlineMarkdown(item, searchQuery)}
                  </li>
                ))}
              </ul>
            );

          case 'ol':
            return (
              <ol key={idx} className="list-decimal pl-5 space-y-1.5 max-w-4xl">
                {block.items.map((item, itemIdx) => (
                  <li key={itemIdx} className="text-sm text-slate-700 dark:text-slate-300">
                    {renderInlineMarkdown(item, searchQuery)}
                  </li>
                ))}
              </ol>
            );

          case 'table':
            return (
              <div
                key={idx}
                className="border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden"
              >
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200">
                        {block.headers.map((header, hIdx) => (
                          <th
                            key={hIdx}
                            scope="col"
                            className="py-2.5 px-3 text-left font-semibold whitespace-nowrap"
                          >
                            {renderInlineMarkdown(header, searchQuery)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {block.rows.map((row, rIdx) => (
                        <tr
                          key={rIdx}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50"
                        >
                          {row.map((cell, cIdx) => (
                            <td
                              key={cIdx}
                              className="py-2 px-3 text-slate-700 dark:text-slate-300 align-top"
                            >
                              {renderInlineMarkdown(cell, searchQuery)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
        }
      })}
    </>
  );
}
