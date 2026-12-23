import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type {
  FeedbackAdminStatus,
  FeedbackCategory,
  RoadmapStatus,
} from '../../src/types/financial.ts';
import {
  isValidFeedbackAdminStatus,
  isValidRoadmapStatus,
  normalizeFeedbackTicker,
  stripFeedbackItemForPublicRoadmap,
  stripFeedbackItemForStockQueue,
  validateFeedbackSubmission,
} from '../../src/utils/feedback.ts';
import {
  errText,
  okJson,
  requireWriteAccess,
  type McpServerDeps,
} from './mcpShared.ts';

export function registerCommunityTools(server: McpServer, deps: McpServerDeps): void {
  const { repo, access } = deps;

  server.registerTool(
    'list_public_roadmap_and_requests',
    {
      title: 'List Public Roadmap & Stock Fetch Queue',
      description:
        'Returns the public feature roadmap (sorted by upvotes or newest) and the public stock fetch request queue (all PII stripped).',
      inputSchema: {
        roadmapSort: z.enum(['top', 'newest']).optional().describe('Sort order for feature roadmap (default top)'),
      },
      annotations: { readOnlyHint: true, idempotentHint: true },
    },
    async ({ roadmapSort }) => {
      const [roadmap, stockRequests] = await Promise.all([
        repo.getPublicRoadmapItems(null, roadmapSort ?? 'top'),
        repo.getPublicStockRequestQueue(),
      ]);

      return okJson({
        roadmapCount: roadmap.length,
        roadmap,
        stockRequestCount: stockRequests.length,
        stockRequests,
      });
    },
  );

  server.registerTool(
    'submit_feedback',
    {
      title: 'Submit Feedback, Feature Idea, or Stock Request',
      description:
        'Submits a structured bug report, feature request, stock fetch request, guidance correction, or general message into the shared workspace database. Requires write access.',
      inputSchema: {
        category: z.enum([
          'bug_report',
          'feature_request',
          'stock_request',
          'guidance_correction',
          'general_message',
        ]),
        title: z.string().min(3).max(120).describe('Short summary title'),
        description: z.string().min(5).max(2000).describe('Detailed description'),
        requestedTicker: z
          .string()
          .max(24)
          .optional()
          .describe('Stock ticker (required for stock_request)'),
      },
      annotations: { readOnlyHint: false },
    },
    async ({ category, title, description, requestedTicker }) => {
      const denied = requireWriteAccess(access, 'submit_feedback');
      if (denied) return denied;

      const validation = validateFeedbackSubmission({
        category: category as FeedbackCategory,
        title,
        description,
        requestedTicker,
      });
      if (!validation.ok) {
        return errText(validation.error);
      }

      const normalizedTicker = requestedTicker ? normalizeFeedbackTicker(requestedTicker) : null;
      const created = await repo.createFeedbackItem(
        {
          ...validation.value,
          requestedTicker: normalizedTicker ?? validation.value.requestedTicker,
        },
        {
          authorName: access.actorLabel,
          authorUid: `mcp_${access.authMethod}`,
        },
      );

      const publicView =
        created.item.category === 'stock_request'
          ? stripFeedbackItemForStockQueue(created.item, null)
          : created.item.isPublicRoadmap
            ? stripFeedbackItemForPublicRoadmap(created.item, false)
            : {
                id: created.item.id,
                category: created.item.category,
                title: created.item.title,
                adminStatus: created.item.adminStatus,
                createdAt: created.item.createdAt,
              };

      return okJson({
        submitted: true,
        deduplicated: created.mergedExistingRequest,
        item: publicView,
      });
    },
  );

  server.registerTool(
    'manage_admin_inbox',
    {
      title: 'List or Update Admin Feedback Inbox',
      description:
        'Admin triage tool to list feedback/stock-request inbox items or update an item’s adminStatus, roadmapStatus, isPublicRoadmap visibility, or adminReplyNote. Requires write access.',
      inputSchema: {
        action: z.enum(['list', 'update']).describe('Action to perform: list or update'),
        category: z
          .enum(['all', 'bug_report', 'feature_request', 'stock_request', 'guidance_correction', 'general_message'])
          .optional()
          .describe('Filter category when action=list'),
        adminStatus: z
          .enum(['all', 'new', 'reviewed', 'in_progress', 'resolved', 'archived'])
          .optional()
          .describe('Filter status when action=list'),
        itemId: z.string().max(128).optional().describe('Inbox item ID (required when action=update)'),
        setAdminStatus: z
          .enum(['new', 'reviewed', 'in_progress', 'resolved', 'archived'])
          .optional()
          .describe('New adminStatus when action=update'),
        setRoadmapStatus: z
          .enum(['under_review', 'planned', 'in_progress', 'shipped'])
          .optional()
          .describe('New roadmapStatus when action=update'),
        setIsPublicRoadmap: z.boolean().optional().describe('Publish/unpublish to public roadmap'),
        setAdminReplyNote: z.string().max(1000).optional().describe('Admin reply note shown to users'),
      },
      annotations: { readOnlyHint: false },
    },
    async ({
      action,
      category,
      adminStatus,
      itemId,
      setAdminStatus,
      setRoadmapStatus,
      setIsPublicRoadmap,
      setAdminReplyNote,
    }) => {
      const denied = requireWriteAccess(access, 'manage_admin_inbox');
      if (denied) return denied;

      if (action === 'list') {
        const [items, counts] = await Promise.all([
          repo.getAdminInboxItems({
            category: category && category !== 'all' ? (category as FeedbackCategory) : undefined,
            adminStatus:
              adminStatus && adminStatus !== 'all' ? (adminStatus as FeedbackAdminStatus) : undefined,
          }),
          repo.getAdminInboxCounts(),
        ]);

        return okJson({
          counts,
          total: items.length,
          items: items.map((item) => ({
            id: item.id,
            category: item.category,
            title: item.title,
            description: item.description,
            requestedTicker: item.requestedTicker,
            authorName: item.authorName,
            adminStatus: item.adminStatus,
            roadmapStatus: item.roadmapStatus,
            isPublicRoadmap: item.isPublicRoadmap,
            adminReplyNote: item.adminReplyNote,
            upvoteCount: item.upvoteCount,
            requestCount: item.requestCount,
            createdAt: item.createdAt,
            updatedAt: item.updatedAt,
          })),
        });
      }

      if (!itemId?.trim()) {
        return errText('itemId is required when action is "update".');
      }
      if (setAdminStatus && !isValidFeedbackAdminStatus(setAdminStatus)) {
        return errText('Invalid adminStatus.');
      }
      if (setRoadmapStatus && !isValidRoadmapStatus(setRoadmapStatus)) {
        return errText('Invalid roadmapStatus.');
      }

      const updated = await repo.updateAdminInboxItem(itemId.trim(), {
        ...(setAdminStatus ? { adminStatus: setAdminStatus as FeedbackAdminStatus } : {}),
        ...(setRoadmapStatus ? { roadmapStatus: setRoadmapStatus as RoadmapStatus } : {}),
        ...(typeof setIsPublicRoadmap === 'boolean' ? { isPublicRoadmap: setIsPublicRoadmap } : {}),
        ...(setAdminReplyNote !== undefined ? { adminReplyNote: setAdminReplyNote } : {}),
      });

      if (!updated) {
        return errText(`Inbox item '${itemId}' was not found.`);
      }

      return okJson({
        updated: true,
        item: {
          id: updated.id,
          category: updated.category,
          title: updated.title,
          adminStatus: updated.adminStatus,
          roadmapStatus: updated.roadmapStatus,
          isPublicRoadmap: updated.isPublicRoadmap,
          adminReplyNote: updated.adminReplyNote,
          updatedAt: updated.updatedAt,
        },
      });
    },
  );
}
