import { integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/**
 * Shared global stock cache — fetched once for all users.
 * Fundamentals (Screener.in) and Weekly Prices (Yahoo / Moneycontrol / Groww / CSV)
 * maintain independent fetch timestamps so each domain can be refetched granularly.
 */
export const stocks = sqliteTable('stocks', {
  ticker: text('ticker').primaryKey(),
  yahooSymbol: text('yahoo_symbol').notNull(),
  companyName: text('company_name').notNull(),
  currency: text('currency').notNull().default('INR'),
  latestPrice: real('latest_price'),
  dayChangePct: real('day_change_pct'),
  screenerJson: text('screener_json').notNull(),
  weeklyPricesJson: text('weekly_prices_json').notNull(),
  dataSource: text('data_source').notNull().default('live'),
  priceHistoryStatus: text('price_history_status').notNull().default('live'),
  priceSource: text('price_source').notNull().default('yahoo'),
  sourceNote: text('source_note'),
  fundamentalsFetchedAt: text('fundamentals_fetched_at'),
  pricesFetchedAt: text('prices_fetched_at'),
  fetchedAt: text('fetched_at').notNull(),
  lastError: text('last_error'),
  lastAttemptAt: text('last_attempt_at'),
});

/**
 * Shared management guidance table per stock.
 * Individual entries & drivers carry `origin: 'ai_web' | 'manual' | 'document'`
 * so AI refetches replace only `ai_web` records while preserving manual/document entries.
 */
export const stockGuidance = sqliteTable('stock_guidance', {
  ticker: text('ticker').primaryKey(),
  companyName: text('company_name').notNull(),
  guidanceJson: text('guidance_json').notNull(),
  aiFetchedAt: text('ai_fetched_at'),
  updatedAt: text('updated_at').notNull(),
});

/**
 * Archived snapshots of previous AI-fetched guidance stored automatically
 * right before an AI guidance refetch replaces earlier AI entries.
 */
export const guidanceSnapshots = sqliteTable('guidance_snapshots', {
  id: text('id').primaryKey(),
  ticker: text('ticker').notNull(),
  snapshotJson: text('snapshot_json').notNull(),
  aiFetchedAt: text('ai_fetched_at'),
  archivedAt: text('archived_at').notNull(),
  entryCount: integer('entry_count').notNull().default(0),
  reason: text('reason').notNull().default('pre_refetch_archive'),
});

/**
 * Shared Screener.in /market/ industry directory & industry company page cache.
 */
export const screenerMarketCache = sqliteTable('screener_market_cache', {
  cacheKey: text('cache_key').primaryKey(),
  kind: text('kind').notNull(), // 'directory' | 'industry'
  payloadJson: text('payload_json').notNull(),
  fetchedAt: text('fetched_at').notNull(),
});

/**
 * Saved peer lists (multi-user ready: ownerId nullable until auth is added;
 * visibility defaults to 'public' so community/team lists are discoverable).
 */
export const peerLists = sqliteTable('peer_lists', {
  id: text('id').primaryKey(),
  ownerId: text('owner_id'),
  ownerLabel: text('owner_label').notNull().default('Workspace'),
  name: text('name').notNull(),
  tickersJson: text('tickers_json').notNull(),
  sectorTag: text('sector_tag'),
  notes: text('notes'),
  visibility: text('visibility').notNull().default('public'), // 'public' | 'private'
  pinned: integer('pinned').notNull().default(0),
  sourceIndustryPath: text('source_industry_path'),
  sourceIndustryName: text('source_industry_name'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

/**
 * Per-user chart layout & preference settings (uses 'default' key in single-user mode,
 * switches cleanly to Firebase UID in multi-user mode).
 */
export const userChartSettings = sqliteTable('user_chart_settings', {
  userId: text('user_id').primaryKey(),
  settingsJson: text('settings_json').notNull(),
  updatedAt: text('updated_at').notNull(),
});

/**
 * Server-side application metadata & first-run claimed admin credential hash.
 */
export const appConfig = sqliteTable('app_config', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: text('updated_at').notNull(),
});

/**
 * Community feedback, bug reports, feature requests, guidance corrections,
 * general admin messages, and missing stock fetch requests.
 */
export const feedbackItems = sqliteTable('feedback_items', {
  id: text('id').primaryKey(),
  category: text('category').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  requestedTicker: text('requested_ticker'),
  contactEmail: text('contact_email'),
  authorName: text('author_name'),
  authorUid: text('author_uid'),
  diagnosticsJson: text('diagnostics_json'),
  adminStatus: text('admin_status').notNull().default('new'),
  roadmapStatus: text('roadmap_status').notNull().default('under_review'),
  isPublicRoadmap: integer('is_public_roadmap').notNull().default(0),
  adminReplyNote: text('admin_reply_note'),
  upvoteCount: integer('upvote_count').notNull().default(0),
  requestCount: integer('request_count').notNull().default(1),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

/**
 * Per-voter upvotes for public roadmap feature requests.
 * Composite PK `${itemId}:${voterKey}` prevents duplicate votes server-side.
 */
export const featureUpvotes = sqliteTable('feature_upvotes', {
  id: text('id').primaryKey(),
  itemId: text('item_id').notNull(),
  voterKey: text('voter_key').notNull(),
  createdAt: text('created_at').notNull(),
});

