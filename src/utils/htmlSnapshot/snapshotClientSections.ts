import { SNAPSHOT_CLIENT_MATRIX_JS } from './snapshotClientMatrix.ts';
import { SNAPSHOT_CLIENT_MATRIX_CHARTS_JS } from './snapshotClientMatrixCharts.ts';
import { SNAPSHOT_CLIENT_MATRIX_TABLES_JS } from './snapshotClientMatrixTables.ts';
import { SNAPSHOT_CLIENT_MATRIX_TABS_JS } from './snapshotClientMatrixTabs.ts';
import { SNAPSHOT_CLIENT_GUIDANCE_JS } from './snapshotClientGuidance.ts';
import { SNAPSHOT_CLIENT_FINANCIALS_JS } from './snapshotClientFinancials.ts';

export const SNAPSHOT_CLIENT_SECTIONS_JS = `${SNAPSHOT_CLIENT_MATRIX_JS}${SNAPSHOT_CLIENT_MATRIX_CHARTS_JS}${SNAPSHOT_CLIENT_MATRIX_TABLES_JS}${SNAPSHOT_CLIENT_MATRIX_TABS_JS}${SNAPSHOT_CLIENT_GUIDANCE_JS}${SNAPSHOT_CLIENT_FINANCIALS_JS}`;
