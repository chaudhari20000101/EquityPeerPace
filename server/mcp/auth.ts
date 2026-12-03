import crypto from 'node:crypto';
import type { Request } from 'express';
import type { AdminAuthService } from '../adminAuth.ts';

export type McpAuthMethod =
  | 'mcp_api_key'
  | 'admin_passcode'
  | 'firebase_admin'
  | 'stdio_local'
  | 'guest';

export interface McpAccessContext {
  canWrite: boolean;
  authMethod: McpAuthMethod;
  actorLabel: string;
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function extractRequestApiToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string') {
    const match = authHeader.match(/^Bearer\s+([^\s]+)$/i);
    if (match?.[1]) return match[1].trim();
  }
  const apiKeyHeader = req.headers['x-mcp-api-key'];
  if (typeof apiKeyHeader === 'string' && apiKeyHeader.trim().length > 0) {
    return apiKeyHeader.trim();
  }
  return null;
}

/**
 * Verifies HTTP MCP request credentials without exposing secrets.
 * - Matches `process.env.MCP_API_KEY` (timing-safe) via `Authorization: Bearer <key>` or `x-mcp-api-key`
 * - Or delegates to `AdminAuthService` (admin passcode HMAC token or verified Admin Firebase ID token)
 * - Unauthenticated callers receive read-only guest access (`canWrite: false`).
 */
export async function verifyMcpHttpRequest(
  req: Request,
  adminAuth: AdminAuthService,
  options?: { mcpApiKeyProvider?: () => string },
): Promise<McpAccessContext> {
  const configuredApiKey = (
    options?.mcpApiKeyProvider ? options.mcpApiKeyProvider() : process.env.MCP_API_KEY ?? ''
  ).trim();
  const providedToken = extractRequestApiToken(req);

  if (configuredApiKey.length > 0 && providedToken && timingSafeStringEqual(providedToken, configuredApiKey)) {
    return {
      canWrite: true,
      authMethod: 'mcp_api_key',
      actorLabel: 'MCP API Key',
    };
  }

  const adminCheck = await adminAuth.verifyRequestAdmin(req);
  if (adminCheck.authenticated) {
    return {
      canWrite: true,
      authMethod: adminCheck.method === 'firebase_google' ? 'firebase_admin' : 'admin_passcode',
      actorLabel: adminCheck.email ? `Admin (${adminCheck.email})` : 'Admin Session',
    };
  }

  return {
    canWrite: false,
    authMethod: 'guest',
    actorLabel: 'Guest (Read-Only)',
  };
}

/**
 * Resolves access context for the local stdio MCP server (`npm run mcp`).
 * Runs with full access unless `MCP_READ_ONLY=true` is explicitly set.
 */
export function resolveStdioAccessContext(readOnlyEnv = process.env.MCP_READ_ONLY): McpAccessContext {
  const isReadOnly = String(readOnlyEnv ?? '').trim().toLowerCase() === 'true';
  if (isReadOnly) {
    return {
      canWrite: false,
      authMethod: 'guest',
      actorLabel: 'Local Stdio (Read-Only)',
    };
  }
  return {
    canWrite: true,
    authMethod: 'stdio_local',
    actorLabel: 'Local Stdio Owner',
  };
}
