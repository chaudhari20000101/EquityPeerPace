export type DocTabKey = 'RS' | 'FS' | 'DS' | 'UM' | 'TP' | 'MCP';

export interface DocDefinition {
  key: DocTabKey;
  shortLabel: string;
  tabLabel: string;
  title: string;
  fileName: string;
  loadContent: () => Promise<string>;
}

export const DOCS: DocDefinition[] = [
  {
    key: 'RS',
    shortLabel: 'RS',
    tabLabel: 'Requirements',
    title: 'Requirements Specification',
    fileName: 'RS.md',
    loadContent: () => import('../../../docs/RS.md?raw').then((m) => m.default),
  },
  {
    key: 'FS',
    shortLabel: 'FS',
    tabLabel: 'Functional',
    title: 'Functional Specification',
    fileName: 'FS.md',
    loadContent: () => import('../../../docs/FS.md?raw').then((m) => m.default),
  },
  {
    key: 'DS',
    shortLabel: 'DS',
    tabLabel: 'Design',
    title: 'Design Specification',
    fileName: 'DS.md',
    loadContent: () => import('../../../docs/DS.md?raw').then((m) => m.default),
  },
  {
    key: 'UM',
    shortLabel: 'UM',
    tabLabel: 'User Manual',
    title: 'User Manual',
    fileName: 'UM.md',
    loadContent: () => import('../../../docs/UM.md?raw').then((m) => m.default),
  },
  {
    key: 'TP',
    shortLabel: 'TP',
    tabLabel: 'Test Plan',
    title: 'Test Plan',
    fileName: 'TP.md',
    loadContent: () => import('../../../docs/TP.md?raw').then((m) => m.default),
  },
  {
    key: 'MCP',
    shortLabel: 'MCP',
    tabLabel: 'AI / MCP',
    title: 'MCP Server Integration Guide',
    fileName: 'MCP.md',
    loadContent: () => import('../../../docs/MCP.md?raw').then((m) => m.default),
  },
];

export type MarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3 | 4; text: string; id: string }
  | { type: 'paragraph'; text: string }
  | { type: 'code'; language: string; code: string }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] }
  | { type: 'blockquote'; text: string }
  | { type: 'hr' };

function slugifyHeading(text: string, idx: number): string {
  const base = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `doc-sec-${base || idx}-${idx}`;
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('-')) return false;
  return /^\|?[\s:|-]+\|?$/.test(trimmed);
}

/**
 * Safe, deterministic Markdown block parser producing typed AST nodes (no raw HTML injection).
 */
export function parseMarkdownBlocks(markdown: string): MarkdownBlock[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const language = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push({ type: 'code', language, code: codeLines.join('\n') });
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i++;
      continue;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4;
      const text = headingMatch[2].trim();
      blocks.push({
        type: 'heading',
        level,
        text,
        id: slugifyHeading(text, blocks.length),
      });
      i++;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push({ type: 'blockquote', text: quoteLines.join(' ') });
      continue;
    }

    // Markdown table (header row + separator row)
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparatorLine(lines[i + 1])
    ) {
      const headers = splitTableRow(lines[i]);
      i += 2;
      const rows: string[][] = [];
      while (
        i < lines.length &&
        lines[i].trim() !== '' &&
        lines[i].includes('|')
      ) {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Unordered list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        items.push(lines[i].trim().replace(/^[-*+]\s+/, ''));
        i++;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    // Display math block ($$...$$) rendered cleanly as monospace formula
    if (trimmed.startsWith('$$')) {
      const mathLines: string[] = [trimmed.replace(/^\$\$/, '').replace(/\$\$$/, '')];
      if (!trimmed.endsWith('$$') || trimmed === '$$') {
        i++;
        while (i < lines.length && !lines[i].trim().endsWith('$$')) {
          mathLines.push(lines[i].trim());
          i++;
        }
        if (i < lines.length) {
          mathLines.push(lines[i].trim().replace(/\$\$$/, ''));
          i++;
        }
      } else {
        i++;
      }
      const formula = mathLines.join(' ').trim();
      blocks.push({ type: 'code', language: 'formula', code: formula });
      continue;
    }

    // Paragraph (collect contiguous plain lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('#') &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('>') &&
      !/^(-{3,}|\*{3,}|_{3,})$/.test(lines[i].trim()) &&
      !/^[-*+]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !(lines[i].includes('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1]))
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: 'paragraph', text: paraLines.join(' ') });
    } else {
      i++;
    }
  }

  return blocks;
}

export function countSearchMatches(content: string, query: string): number {
  const q = query.trim();
  if (!q) return 0;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const matches = content.match(new RegExp(escaped, 'gi'));
  return matches ? matches.length : 0;
}
