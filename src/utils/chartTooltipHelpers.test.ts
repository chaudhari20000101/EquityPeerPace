import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatBackupPriceSourceLabel,
  formatDirectionSummary,
  formatTooltipValue,
  formatVerdictLabel,
  getMarkerVerdictColor,
} from '../components/charts/chartTooltipHelpers.ts';

describe('chartTooltipHelpers', () => {
  it('formats tooltip values across units and fair comparison mode', () => {
    assert.equal(formatTooltipValue(12.34, 'INR', true), '+12.3%');
    assert.equal(formatTooltipValue(1450.2, 'INR', false), '₹1,450.2');
    assert.equal(formatTooltipValue(45, 'days', false), '45 days');
    assert.equal(formatTooltipValue(24.6, 'x', false), '24.6x');
    assert.equal(formatTooltipValue(1200.4, 'count', false), '1,200');
  });

  it('returns dark/light verdict colors and semantic labels', () => {
    assert.equal(getMarkerVerdictColor('beat', false), '#15803D');
    assert.equal(getMarkerVerdictColor('beat', true), '#34D399');
    assert.equal(getMarkerVerdictColor('missed', false), '#DC2626');
    assert.equal(formatVerdictLabel('beat').text, 'Beat');
    assert.equal(formatVerdictLabel('missed').text, 'Missed');
    assert.equal(formatVerdictLabel('in_range').text, 'In-Range');
    assert.equal(formatVerdictLabel('pending').text, 'Forward Target');
  });

  it('flips raised/lowered color polarity for lower-is-better metrics', () => {
    const revRaised = formatDirectionSummary('raised', 'sales');
    assert.match(revRaised.className, /emerald/);
    const debtRaised = formatDirectionSummary('raised', 'borrowings');
    assert.match(debtRaised.className, /red/);
    const debtLowered = formatDirectionSummary('lowered', 'borrowings');
    assert.match(debtLowered.className, /emerald/);
    assert.equal(formatDirectionSummary('reiterated').text, '→ Reiterated');
  });

  it('maps backup price sources to display labels', () => {
    assert.equal(formatBackupPriceSourceLabel('moneycontrol'), 'Moneycontrol');
    assert.equal(formatBackupPriceSourceLabel('groww'), 'Groww');
    assert.equal(formatBackupPriceSourceLabel('csv'), 'CSV');
    assert.equal(formatBackupPriceSourceLabel('yahoo'), null);
  });
});
