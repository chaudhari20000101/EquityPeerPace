import fs from 'node:fs';
import path from 'node:path';
import { createClient, type Client } from '@libsql/client';
import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql';
import * as schema from './schema.ts';

export type AppDatabase = LibSQLDatabase<typeof schema>;

export interface DbContext {
  client: Client;
  db: AppDatabase;
  driver: 'turso' | 'local_sqlite';
}

const BOOTSTRAP_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS stocks (
    ticker TEXT PRIMARY KEY,
    yahoo_symbol TEXT NOT NULL,
    company_name TEXT NOT NULL,
    currency TEXT NOT NULL DEFAULT 'INR',
    latest_price REAL,
    day_change_pct REAL,
    screener_json TEXT NOT NULL,
    weekly_prices_json TEXT NOT NULL,
    data_source TEXT NOT NULL DEFAULT 'live',
    price_history_status TEXT NOT NULL DEFAULT 'live',
    price_source TEXT NOT NULL DEFAULT 'yahoo',
    source_note TEXT,
    fundamentals_fetched_at TEXT,
    prices_fetched_at TEXT,
    fetched_at TEXT NOT NULL,
    last_error TEXT,
    last_attempt_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS stock_guidance (
    ticker TEXT PRIMARY KEY,
    company_name TEXT NOT NULL,
    guidance_json TEXT NOT NULL,
    ai_fetched_at TEXT,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS guidance_snapshots (
    id TEXT PRIMARY KEY,
    ticker TEXT NOT NULL,
    snapshot_json TEXT NOT NULL,
    ai_fetched_at TEXT,
    archived_at TEXT NOT NULL,
    entry_count INTEGER NOT NULL DEFAULT 0,
    reason TEXT NOT NULL DEFAULT 'pre_refetch_archive'
  )`,
  `CREATE INDEX IF NOT EXISTS idx_guidance_snapshots_ticker_archived
    ON guidance_snapshots (ticker, archived_at DESC)`,
  `CREATE TABLE IF NOT EXISTS screener_market_cache (
    cache_key TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    fetched_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS peer_lists (
    id TEXT PRIMARY KEY,
    owner_id TEXT,
    owner_label TEXT NOT NULL DEFAULT 'Workspace',
    name TEXT NOT NULL,
    tickers_json TEXT NOT NULL,
    sector_tag TEXT,
    notes TEXT,
    visibility TEXT NOT NULL DEFAULT 'public',
    pinned INTEGER NOT NULL DEFAULT 0,
    source_industry_path TEXT,
    source_industry_name TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS user_chart_settings (
    user_id TEXT PRIMARY KEY,
    settings_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS app_config (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS feedback_items (
    id TEXT PRIMARY KEY,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    requested_ticker TEXT,
    contact_email TEXT,
    author_name TEXT,
    author_uid TEXT,
    diagnostics_json TEXT,
    admin_status TEXT NOT NULL DEFAULT 'new',
    roadmap_status TEXT NOT NULL DEFAULT 'under_review',
    is_public_roadmap INTEGER NOT NULL DEFAULT 0,
    admin_reply_note TEXT,
    upvote_count INTEGER NOT NULL DEFAULT 0,
    request_count INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_feedback_category_created
    ON feedback_items (category, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_feedback_admin_status
    ON feedback_items (admin_status, updated_at DESC)`,
  `CREATE TABLE IF NOT EXISTS feature_upvotes (
    id TEXT PRIMARY KEY,
    item_id TEXT NOT NULL,
    voter_key TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_feature_upvotes_item
    ON feature_upvotes (item_id)`,
];

export async function initializeSchema(client: Client): Promise<void> {
  for (const sql of BOOTSTRAP_STATEMENTS) {
    await client.execute(sql);
  }
}

export async function createDbContext(options?: {
  url?: string;
  authToken?: string;
}): Promise<DbContext> {
  const configuredUrl = (options?.url ?? process.env.TURSO_DATABASE_URL ?? '').trim();
  const configuredToken = (options?.authToken ?? process.env.TURSO_AUTH_TOKEN ?? '').trim();

  let url: string;
  let driver: 'turso' | 'local_sqlite';

  if (configuredUrl) {
    url = configuredUrl;
    driver =
      configuredUrl === ':memory:' || configuredUrl.startsWith('file:')
        ? 'local_sqlite'
        : 'turso';
  } else {
    const dataDir = path.resolve(process.cwd(), 'data');
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    const dbFilePath = path.resolve(dataDir, 'equitypeerpace.db');
    url = `file:${dbFilePath}`;
    driver = 'local_sqlite';
  }

  const client = createClient(
    configuredToken && driver === 'turso' ? { url, authToken: configuredToken } : { url },
  );

  await initializeSchema(client);
  const db = drizzle(client, { schema });

  return { client, db, driver };
}
