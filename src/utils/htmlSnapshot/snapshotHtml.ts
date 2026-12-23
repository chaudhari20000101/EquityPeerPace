import { SNAPSHOT_BODY_HTML } from './snapshotBody.ts';
import { SNAPSHOT_CLIENT_CHARTS_JS } from './snapshotClientCharts.ts';
import { SNAPSHOT_CLIENT_SECTIONS_JS } from './snapshotClientSections.ts';
import { buildReadOnlySnapshotPayload } from './snapshotPayload.ts';
import { SNAPSHOT_CSS } from './snapshotStyles.ts';
import {
  escapeHtmlText,
  serializeJsonForScriptTag,
  type ReadOnlySnapshotInput,
} from './snapshotTypes.ts';

/**
 * Generates a completely self-contained, zero-dependency, offline-ready HTML file
 * rendering the frozen EquityPeerPace workspace with full display-only interactivity and
 * zero data fetching, editing, basket mutation, pane mutation, or export controls.
 */
export function generateReadOnlySnapshotHtml(input: ReadOnlySnapshotInput): string {
  const payload = buildReadOnlySnapshotPayload(input);
  const safeJson = serializeJsonForScriptTag(payload);
  const tickerTitle = payload.meta.tickers.join(', ') || 'Snapshot';
  const docTitle = escapeHtmlText(`EquityPeerPace Snapshot — ${tickerTitle}`);

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${docTitle}</title>
  <style>
${SNAPSHOT_CSS}
  </style>
</head>
<body>
${SNAPSHOT_BODY_HTML}

  <script id="equitypeerpace-snapshot-data" type="application/json">${safeJson}</script>
  <script>
${SNAPSHOT_CLIENT_CHARTS_JS}
${SNAPSHOT_CLIENT_SECTIONS_JS}
  </script>
</body>
</html>`;
}
