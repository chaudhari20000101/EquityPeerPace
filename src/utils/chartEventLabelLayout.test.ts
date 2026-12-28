import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  EVENT_LABEL_MAX_ROWS,
  computeEventLabelLayout,
} from '../components/charts/chartEventLabelLayout.ts';
import type { ChartEventMarker } from './valuationScenarios.ts';

function makeMarker(
  id: string,
  timestamp: number,
  label = '↑ ACUTAAS',
  kind: 'guidance_revision' | 'earnings' = 'guidance_revision',
): ChartEventMarker {
  return {
    id,
    date: new Date(timestamp).toISOString().slice(0, 10),
    timestamp,
    kind,
    ticker: 'ACUTAAS',
    peerIndex: 0,
    label,
    title: `${label} title`,
    detail: 'detail',
    direction: 'raised',
  };
}

describe('computeEventLabelLayout', () => {
  it('returns compact default margin when there are no guidance revision markers', () => {
    const res = computeEventLabelLayout(
      [makeMarker('e1', 50, "Q1'26", 'earnings')],
      0,
      100,
    );
    assert.equal(res.rowCount, 0);
    assert.equal(res.placements.length, 0);
    assert.equal(res.recommendedTopMargin, 10);
  });

  it('keeps well-separated revision markers on row 0 with edge-safe anchors', () => {
    const markers = [
      makeMarker('m1', 5, '↑ ACUTAAS'),
      makeMarker('m2', 50, '↔ ACUTAAS'),
      makeMarker('m3', 95, '↓ ACUTAAS'),
    ];
    const res = computeEventLabelLayout(markers, 0, 100);
    assert.equal(res.rowCount, 1);
    assert.equal(res.byId.m1.row, 0);
    assert.equal(res.byId.m2.row, 0);
    assert.equal(res.byId.m3.row, 0);
    assert.equal(res.byId.m1.textAnchor, 'start');
    assert.equal(res.byId.m2.textAnchor, 'middle');
    assert.equal(res.byId.m3.textAnchor, 'end');
    assert.ok(res.recommendedTopMargin >= 24);
  });

  it('staggers closely spaced revision markers into separate lanes and expands top margin', () => {
    const markers = [
      makeMarker('a', 30, '↑ ACUTAAS'),
      makeMarker('b', 33, '↔ ACUTAAS'),
      makeMarker('c', 36, '↓ ACUTAAS'),
      makeMarker('d', 75, '↑ ACUTAAS'),
    ];
    const res = computeEventLabelLayout(markers, 0, 100, EVENT_LABEL_MAX_ROWS, 280);
    assert.equal(res.byId.a.row, 0);
    assert.equal(res.byId.b.row, 1);
    assert.equal(res.byId.c.row, 2);
    assert.equal(res.byId.d.row, 0);
    assert.equal(res.rowCount, 3);
    assert.ok(res.recommendedTopMargin >= 48);
  });

  it('uses fewer rows on wide desktop charts than on narrow mobile charts', () => {
    const markers = [
      makeMarker('m1', 20, '↔ ACUTAAS'),
      makeMarker('m2', 35, '↔ ACUTAAS'),
    ];
    const mobile = computeEventLabelLayout(markers, 0, 100, EVENT_LABEL_MAX_ROWS, 280);
    const desktop = computeEventLabelLayout(markers, 0, 100, EVENT_LABEL_MAX_ROWS, 1200);
    assert.equal(mobile.byId.m1.row, 0);
    assert.equal(mobile.byId.m2.row, 1);
    assert.equal(desktop.byId.m1.row, 0);
    assert.equal(desktop.byId.m2.row, 0);
  });
});
