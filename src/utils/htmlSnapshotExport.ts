/**
 * Barrel re-export for read-only HTML snapshot generation & sanitization helpers.
 * Implementation split into focused modules under `./htmlSnapshot/`.
 */
export type {
  ReadOnlySnapshotInput,
  ReadOnlySnapshotPayload,
  SnapshotEvaluatedGuidanceEntry,
  SnapshotPaneGuidanceSeries,
  SnapshotPanePayload,
  SnapshotPeerFinancialsPayload,
  SnapshotPeerGuidancePayload,
  SnapshotPeerSummary,
} from './htmlSnapshot/snapshotTypes.ts';
export {
  escapeHtmlText,
  getSnapshotExportFilename,
  sanitizeHttpUrl,
  serializeJsonForScriptTag,
} from './htmlSnapshot/snapshotTypes.ts';
export { buildReadOnlySnapshotPayload } from './htmlSnapshot/snapshotPayload.ts';
export { generateReadOnlySnapshotHtml } from './htmlSnapshot/snapshotHtml.ts';
