import type { CompanyPeerData, ManagementGuidance } from '../types/financial.ts';

export function isPeerGuidedForList(
  ticker: string,
  existingGuidanceByTicker: Record<string, ManagementGuidance>,
  sessionImportedTickers: string[],
  extraImported: string[] = [],
): boolean {
  return (
    (existingGuidanceByTicker[ticker]?.entries?.length ?? 0) > 0 ||
    sessionImportedTickers.includes(ticker) ||
    extraImported.includes(ticker)
  );
}

export function findNextGuidancePeer(params: {
  scope: 'single' | 'batch';
  peers: CompanyPeerData[];
  selectedPeer: CompanyPeerData | null;
  sessionImportedTickers: string[];
  existingGuidanceByTicker: Record<string, ManagementGuidance>;
}): CompanyPeerData | null {
  const { scope, peers, selectedPeer, sessionImportedTickers, existingGuidanceByTicker } = params;
  if (scope !== 'single' || peers.length <= 1 || !selectedPeer) return null;
  const idx = peers.findIndex((p) => p.ticker === selectedPeer.ticker);
  if (idx < 0) return null;
  for (let offset = 1; offset < peers.length; offset++) {
    const candidate = peers[(idx + offset) % peers.length];
    const hasEntries = (existingGuidanceByTicker[candidate.ticker]?.entries?.length ?? 0) > 0;
    if (!hasEntries && !sessionImportedTickers.includes(candidate.ticker)) {
      return candidate;
    }
  }
  for (let offset = 1; offset < peers.length; offset++) {
    const candidate = peers[(idx + offset) % peers.length];
    if (!sessionImportedTickers.includes(candidate.ticker)) {
      return candidate;
    }
  }
  return peers[(idx + 1) % peers.length] ?? null;
}

export function findAutoAdvancePeerTicker(params: {
  peers: CompanyPeerData[];
  startTicker: string;
  selectedTicker: string;
  existingGuidanceByTicker: Record<string, ManagementGuidance>;
  nextSessionImported: string[];
}): string | null {
  const { peers, startTicker, selectedTicker, existingGuidanceByTicker, nextSessionImported } =
    params;
  if (peers.length <= 1) return null;
  const startIdx = Math.max(
    0,
    peers.findIndex((p) => p.ticker === startTicker),
  );
  for (let offset = 1; offset < peers.length; offset++) {
    const candidate = peers[(startIdx + offset) % peers.length];
    if (!isPeerGuidedForList(candidate.ticker, existingGuidanceByTicker, nextSessionImported)) {
      return candidate.ticker !== selectedTicker ? candidate.ticker : null;
    }
  }
  return null;
}

export async function copyPromptTextToClipboard(promptText: string): Promise<boolean> {
  if (!promptText) return false;
  let success = false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(promptText);
      success = true;
    }
  } catch {
    success = false;
  }

  if (!success) {
    try {
      const temp = document.createElement('textarea');
      temp.value = promptText;
      temp.style.position = 'fixed';
      temp.style.opacity = '0';
      document.body.appendChild(temp);
      temp.select();
      document.execCommand('copy');
      document.body.removeChild(temp);
      success = true;
    } catch {
      success = false;
    }
  }
  return success;
}

export function downloadPromptTextFile(params: {
  promptText: string;
  scope: 'single' | 'batch';
  peersLength: number;
  selectedTicker?: string;
}): void {
  const { promptText, scope, peersLength, selectedTicker } = params;
  if (!promptText) return;
  const slug =
    scope === 'batch' && peersLength > 1
      ? `all-${peersLength}-peers`
      : (selectedTicker || 'stock').toLowerCase();
  const blob = new Blob([promptText], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `equitypeerpace-llm-prompt-${slug}.txt`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
