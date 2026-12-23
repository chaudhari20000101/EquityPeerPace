/**
 * Barrel re-export for external LLM guidance prompt & parser utilities.
 * Implementation split into focused modules under `./guidancePrompt/`.
 */
export { SECTOR_TEMPLATE_OPTIONS } from './guidancePrompt/promptTypes.ts';
export type {
  ParsedCompanyGuidanceSummary,
  ParsedExternalGuidanceResult,
  PeerPromptContext,
  PeerPromptQuarterRow,
  PeerSectorProfile,
  PromptSectorArchetype,
  PromptTemplateOptions,
  SectorTemplateOption,
} from './guidancePrompt/promptTypes.ts';
export {
  detectPeerSectorProfile,
  getSectorProfileByArchetype,
} from './guidancePrompt/sectorProfiles.ts';
export {
  buildBatchPeersGuidancePrompt,
  buildSingleStockGuidancePrompt,
  extractPeerPromptContext,
} from './guidancePrompt/promptBuilder.ts';
export {
  extractRawJsonFromLlmText,
  parseExternalLlmGuidanceText,
} from './guidancePrompt/promptParser.ts';
