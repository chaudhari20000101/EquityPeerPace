import type { BuiltInMetricKey, CustomMetricKey, MetricUnit } from '../types/financial.ts';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

// ---------------------------------------------------------------------------
// Safe Sandboxed Arithmetic Expression Parser & Evaluator (zero eval/Function)
// ---------------------------------------------------------------------------

type FormulaToken =
  | { type: 'number'; value: number }
  | { type: 'ident'; value: string }
  | { type: 'op'; value: '+' | '-' | '*' | '/' }
  | { type: 'lparen' }
  | { type: 'rparen' };

function tokenizeFormula(input: string): FormulaToken[] {
  const tokens: FormulaToken[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i++;
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      let dotCount = 0;
      while (i < input.length && /[0-9.]/.test(input[i])) {
        if (input[i] === '.') dotCount++;
        numStr += input[i];
        i++;
      }
      if (dotCount > 1 || numStr === '.') {
        throw new Error(`Invalid numeric literal "${numStr}"`);
      }
      const parsed = Number(numStr);
      if (!Number.isFinite(parsed)) {
        throw new Error(`Invalid number "${numStr}"`);
      }
      tokens.push({ type: 'number', value: parsed });
      continue;
    }

    if (/[a-zA-Z_]/.test(ch)) {
      let ident = '';
      while (i < input.length && /[a-zA-Z0-9_]/.test(input[i])) {
        ident += input[i];
        i++;
      }
      tokens.push({ type: 'ident', value: ident });
      continue;
    }

    throw new Error(`Unsupported character "${ch}" in formula`);
  }

  return tokens;
}

type FormulaAstNode =
  | { kind: 'number'; value: number }
  | { kind: 'ident'; key: string }
  | { kind: 'unary'; op: '+' | '-'; expr: FormulaAstNode }
  | { kind: 'binary'; op: '+' | '-' | '*' | '/'; left: FormulaAstNode; right: FormulaAstNode };

function parseFormulaAst(tokens: FormulaToken[]): FormulaAstNode {
  let pos = 0;

  const peek = (): FormulaToken | undefined => tokens[pos];
  const consume = (): FormulaToken => tokens[pos++];

  function parseExpression(): FormulaAstNode {
    let left = parseTerm();
    while (true) {
      const next = peek();
      if (next?.type === 'op' && (next.value === '+' || next.value === '-')) {
        consume();
        const right = parseTerm();
        left = { kind: 'binary', op: next.value, left, right };
      } else {
        break;
      }
    }
    return left;
  }

  function parseTerm(): FormulaAstNode {
    let left = parseUnary();
    while (true) {
      const next = peek();
      if (next?.type === 'op' && (next.value === '*' || next.value === '/')) {
        consume();
        const right = parseUnary();
        left = { kind: 'binary', op: next.value, left, right };
      } else {
        break;
      }
    }
    return left;
  }

  function parseUnary(): FormulaAstNode {
    const next = peek();
    if (next?.type === 'op' && (next.value === '+' || next.value === '-')) {
      consume();
      return { kind: 'unary', op: next.value, expr: parseUnary() };
    }
    return parsePrimary();
  }

  function parsePrimary(): FormulaAstNode {
    const next = peek();
    if (!next) {
      throw new Error('Unexpected end of formula');
    }
    if (next.type === 'number') {
      consume();
      return { kind: 'number', value: next.value };
    }
    if (next.type === 'ident') {
      consume();
      return { kind: 'ident', key: next.value };
    }
    if (next.type === 'lparen') {
      consume();
      const expr = parseExpression();
      const close = peek();
      if (!close || close.type !== 'rparen') {
        throw new Error('Missing closing parenthesis ")"');
      }
      consume();
      return expr;
    }
    throw new Error('Unexpected token in formula');
  }

  if (tokens.length === 0) {
    throw new Error('Formula cannot be empty');
  }

  const ast = parseExpression();
  if (pos < tokens.length) {
    throw new Error('Unexpected trailing expression in formula');
  }
  return ast;
}

function collectAstIdents(node: FormulaAstNode, out: Set<string>): void {
  if (node.kind === 'ident') {
    out.add(node.key);
    return;
  }
  if (node.kind === 'unary') {
    collectAstIdents(node.expr, out);
    return;
  }
  if (node.kind === 'binary') {
    collectAstIdents(node.left, out);
    collectAstIdents(node.right, out);
  }
}

function evalAstNode(
  node: FormulaAstNode,
  valuesByKey: Record<string, number | null | undefined>,
): number | null {
  switch (node.kind) {
    case 'number':
      return node.value;
    case 'ident': {
      const v = valuesByKey[node.key];
      return typeof v === 'number' && Number.isFinite(v) ? v : null;
    }
    case 'unary': {
      const val = evalAstNode(node.expr, valuesByKey);
      if (val === null) return null;
      return node.op === '-' ? -val : val;
    }
    case 'binary': {
      const l = evalAstNode(node.left, valuesByKey);
      const r = evalAstNode(node.right, valuesByKey);
      if (l === null || r === null) return null;
      let res: number;
      if (node.op === '+') res = l + r;
      else if (node.op === '-') res = l - r;
      else if (node.op === '*') res = l * r;
      else {
        if (Math.abs(r) < 1e-9) return null;
        res = l / r;
      }
      return Number.isFinite(res) ? res : null;
    }
  }
}

export function validateCustomFormula(
  formula: string,
  validBuiltInKeys: ReadonlySet<string>,
): { valid: boolean; dependencies: BuiltInMetricKey[]; error?: string } {
  const trimmed = formula.trim();
  if (!trimmed) {
    return { valid: false, dependencies: [], error: 'Enter a formula expression.' };
  }

  try {
    const tokens = tokenizeFormula(trimmed);
    const ast = parseFormulaAst(tokens);
    const idents = new Set<string>();
    collectAstIdents(ast, idents);

    if (idents.size === 0) {
      return {
        valid: false,
        dependencies: [],
        error: 'Reference at least one financial metric key (e.g. val_q_pe or ttm_sales).',
      };
    }

    const unknown: string[] = [];
    for (const id of idents) {
      if (!validBuiltInKeys.has(id)) {
        unknown.push(id);
      }
    }

    if (unknown.length > 0) {
      return {
        valid: false,
        dependencies: [],
        error: `Unknown metric key${unknown.length > 1 ? 's' : ''}: ${unknown.join(', ')}`,
      };
    }

    return {
      valid: true,
      dependencies: Array.from(idents) as BuiltInMetricKey[],
    };
  } catch (err) {
    return {
      valid: false,
      dependencies: [],
      error: err instanceof Error ? err.message : 'Invalid formula syntax.',
    };
  }
}

export function extractFormulaDependencies(
  formula: string,
  validBuiltInKeys: ReadonlySet<string>,
): BuiltInMetricKey[] {
  return validateCustomFormula(formula, validBuiltInKeys).dependencies;
}

export function evaluateFormulaExpression(
  formula: string,
  valuesByKey: Record<string, number | null | undefined>,
): number | null {
  try {
    const tokens = tokenizeFormula(formula.trim());
    const ast = parseFormulaAst(tokens);
    const out = evalAstNode(ast, valuesByKey);
    return out !== null && Number.isFinite(out) ? round2(out) : null;
  } catch {
    return null;
  }
}

export const CUSTOM_FORMULA_TEMPLATES: {
  id: string;
  label: string;
  shortLabel: string;
  formula: string;
  unit: MetricUnit;
  description: string;
}[] = [
  {
    id: 'tpl-peg-roe',
    label: 'P/E ÷ ROE (Valuation vs Return Proxy)',
    shortLabel: 'P/E ÷ ROE',
    formula: 'val_q_pe / ratio_roe',
    unit: 'x',
    description: 'Compares trailing P/E multiple relative to Return on Equity percentage.',
  },
  {
    id: 'tpl-ttm-npm',
    label: 'TTM Net Profit Margin (%)',
    shortLabel: 'TTM NPM %',
    formula: '(ttm_net_profit / ttm_sales) * 100',
    unit: '%',
    description: 'Trailing 12-month PAT as a percentage of trailing 12-month revenue.',
  },
  {
    id: 'tpl-fcf-op',
    label: 'FCF / Operating Profit Conversion (%)',
    shortLabel: 'FCF / OP %',
    formula: '(cf_fcf / y_op) * 100',
    unit: '%',
    description: 'Measures how effectively yearly operating profit converts into free cash flow.',
  },
  {
    id: 'tpl-debt-op',
    label: 'Debt / TTM Operating Profit (x)',
    shortLabel: 'Debt / OP',
    formula: 'bs_borrowings / ttm_op',
    unit: 'x',
    description: 'Balance-sheet leverage measured against trailing 12-month operating profit.',
  },
  {
    id: 'tpl-asset-turn',
    label: 'Fixed Asset Turnover (TTM Sales ÷ Fixed Assets)',
    shortLabel: 'Asset Turn',
    formula: 'ttm_sales / bs_fixed_assets',
    unit: 'x',
    description: 'Capital efficiency ratio showing revenue generated per rupee of fixed assets.',
  },
];

export function createCustomMetricKey(label: string): CustomMetricKey {
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  const rand = Math.random().toString(36).slice(2, 6);
  return `custom_${slug || 'ratio'}_${rand}`;
}
