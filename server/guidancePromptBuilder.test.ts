import assert from 'node:assert/strict';
import test from 'node:test';
import { buildGeminiGuidancePrompt } from './guidance/guidancePromptBuilder.ts';

test('buildGeminiGuidancePrompt embeds company context, metrics, half-year rule, and JSON rule', () => {
  const prompt = buildGeminiGuidancePrompt({
    ticker: 'TITAN',
    companyName: 'Titan Company Ltd',
    baselineSummary: 'Sales ₹55,000 Cr, OPM 11.2%',
    quartersContext: 'Sep 2025 (Sales 14500), Dec 2025 (Sales 16200)',
  });

  assert.ok(prompt.includes('Titan Company Ltd'));
  assert.ok(prompt.includes('Ticker: TITAN'));
  assert.ok(prompt.includes('Sales ₹55,000 Cr, OPM 11.2%'));
  assert.ok(prompt.includes('Sep 2025 (Sales 14500), Dec 2025 (Sales 16200)'));
  assert.ok(prompt.includes('HALF-YEAR RULE'));
  assert.ok(prompt.includes('"guidanceBasis": "estimated"'));
  assert.ok(prompt.includes('"gross_npa"'));
  assert.ok(prompt.includes('```json'));
});

test('buildGeminiGuidancePrompt handles empty baseline summary cleanly', () => {
  const prompt = buildGeminiGuidancePrompt({
    ticker: 'NEWCO',
    companyName: 'New Co Ltd',
    baselineSummary: '',
    quartersContext: 'None',
  });

  assert.ok(prompt.includes('Not provided'));
  assert.ok(prompt.includes('Ticker: NEWCO'));
});
