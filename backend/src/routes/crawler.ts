import { FastifyInstance } from 'fastify';
import { getBotById } from '../services/bots.js';
import {
  getCrawlerConfig,
  upsertCrawlerConfig,
  getCrawledPages,
  getCrawlerStats,
  startCrawl,
  stopCrawl,
  deleteCrawledPage,
  clearAllCrawledPages
} from '../services/crawler.js';
import { resetBotCollection } from '../services/embeddings.js';
import { resetKnowledgeBase, getKnowledgeBaseStats } from '../services/knowledgeBase.js';
import { rateLimitByPlan } from '../middleware/index.js';

export async function crawlerRoutes(fastify: FastifyInstance) {
  // All routes require authentication + rate limiting
  const authOptions = {
    preHandler: [
      fastify.authenticate,
      rateLimitByPlan() // General rate limit
    ]
  };

  // Crawler operations are expensive - more restrictive limits
  const crawlerRateLimited = {
    preHandler: [
      fastify.authenticate,
      rateLimitByPlan({ endpoint: 'crawler' })
    ]
  };

  // Get crawler config for a bot
  fastify.get('/api/bots/:botId/crawler', authOptions, async (request, reply) => {
    const companyId = (request.user as any).companyId;
    const { botId } = request.params as { botId: string };

    // Verify bot belongs to company
    const bot = await getBotById(botId, companyId);
    if (!bot) {
      return reply.code(404).send({ error: 'Bot not found' });
    }

    const config = await getCrawlerConfig(botId);
    const stats = await getCrawlerStats(botId);

    return { config, stats };
  });

  // Update crawler config
  fastify.put('/api/bots/:botId/crawler', authOptions, async (request, reply) => {
    const companyId = (request.user as any).companyId;
    const { botId } = request.params as { botId: string };
    const body = request.body as {
      site_url?: string;
      sitemap_url?: string;
      crawl_frequency?: 'hourly' | 'daily' | 'weekly' | 'manual';
      max_pages?: number;
      include_patterns?: string[];
      exclude_patterns?: string[];
      is_active?: boolean;
    };

    // Verify bot belongs to company
    const bot = await getBotById(botId, companyId);
    if (!bot) {
      return reply.code(404).send({ error: 'Bot not found' });
    }

    // Normalize and validate site_url
    if (body.site_url) {
      let siteUrl = body.site_url.trim();

      // Aggiungi https:// se manca
      if (!/^https?:\/\//i.test(siteUrl)) {
        siteUrl = 'https://' + siteUrl;
      }

      // Valida URL
      try {
        new URL(siteUrl);
        body.site_url = siteUrl; // Usa la versione normalizzata
      } catch {
        return reply.code(400).send({ error: 'Invalid site URL' });
      }
    }

    // Normalize sitemap_url se presente
    if (body.sitemap_url) {
      let sitemapUrl = body.sitemap_url.trim();

      // Aggiungi https:// se manca
      if (!/^https?:\/\//i.test(sitemapUrl)) {
        sitemapUrl = 'https://' + sitemapUrl;
      }

      // Valida URL
      try {
        new URL(sitemapUrl);
        body.sitemap_url = sitemapUrl; // Usa la versione normalizzata
      } catch {
        return reply.code(400).send({ error: 'Invalid sitemap URL' });
      }
    }

    const config = await upsertCrawlerConfig(botId, body);
    return { config };
  });

  // Start crawl manually - rate limited for expensive operations
  fastify.post('/api/bots/:botId/crawler/start', crawlerRateLimited, async (request, reply) => {
    const companyId = (request.user as any).companyId;
    const { botId } = request.params as { botId: string };

    // Verify bot belongs to company
    const bot = await getBotById(botId, companyId);
    if (!bot) {
      return reply.code(404).send({ error: 'Bot not found' });
    }

    try {
      const result = await startCrawl(botId);
      return result;
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  // Stop crawling in progress
  fastify.post('/api/bots/:botId/crawler/stop', authOptions, async (request, reply) => {
    const companyId = (request.user as any).companyId;
    const { botId } = request.params as { botId: string };

    // Verify bot belongs to company
    const bot = await getBotById(botId, companyId);
    if (!bot) {
      return reply.code(404).send({ error: 'Bot not found' });
    }

    try {
      await stopCrawl(botId);
      return { success: true, message: 'Crawling stopped' };
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  // Get crawled pages
  fastify.get('/api/bots/:botId/crawler/pages', authOptions, async (request, reply) => {
    const companyId = (request.user as any).companyId;
    const { botId } = request.params as { botId: string };

    // Verify bot belongs to company
    const bot = await getBotById(botId, companyId);
    if (!bot) {
      return reply.code(404).send({ error: 'Bot not found' });
    }

    const pages = await getCrawledPages(botId);
    return { pages };
  });

  // Delete a crawled page
  fastify.delete('/api/bots/:botId/crawler/pages/:pageId', authOptions, async (request, reply) => {
    const companyId = (request.user as any).companyId;
    const { botId, pageId } = request.params as { botId: string; pageId: string };

    // Verify bot belongs to company
    const bot = await getBotById(botId, companyId);
    if (!bot) {
      return reply.code(404).send({ error: 'Bot not found' });
    }

    await deleteCrawledPage(botId, pageId);
    return { success: true };
  });

  // Clear all crawled pages
  fastify.delete('/api/bots/:botId/crawler/pages', authOptions, async (request, reply) => {
    const companyId = (request.user as any).companyId;
    const { botId } = request.params as { botId: string };

    // Verify bot belongs to company
    const bot = await getBotById(botId, companyId);
    if (!bot) {
      return reply.code(404).send({ error: 'Bot not found' });
    }

    await clearAllCrawledPages(botId);
    return { success: true };
  });

  // Reset ChromaDB collection (fix embedding dimension mismatch)
  fastify.post('/api/bots/:botId/reset-embeddings', authOptions, async (request, reply) => {
    const companyId = (request.user as any).companyId;
    const { botId } = request.params as { botId: string };

    // Verify bot belongs to company
    const bot = await getBotById(botId, companyId);
    if (!bot) {
      return reply.code(404).send({ error: 'Bot not found' });
    }

    await resetBotCollection(botId);
    return { success: true, message: 'Embeddings collection reset. Re-upload documents or re-crawl to rebuild.' };
  });

  // Reset completa knowledge base (documenti + pagine + embeddings)
  fastify.post('/api/bots/:botId/knowledge-base/reset', authOptions, async (request, reply) => {
    const companyId = (request.user as any).companyId;
    const { botId } = request.params as { botId: string };

    // Verify bot belongs to company
    const bot = await getBotById(botId, companyId);
    if (!bot) {
      return reply.code(404).send({ error: 'Bot not found' });
    }

    try {
      await resetKnowledgeBase(botId);
      return {
        success: true,
        message: 'Knowledge base completely reset. The bot will not have access to previous documents or crawled pages.'
      };
    } catch (error: any) {
      return reply.code(500).send({ error: error.message || 'Failed to reset knowledge base' });
    }
  });

  // Get knowledge base statistics
  fastify.get('/api/bots/:botId/knowledge-base/stats', authOptions, async (request, reply) => {
    const companyId = (request.user as any).companyId;
    const { botId } = request.params as { botId: string };

    // Verify bot belongs to company
    const bot = await getBotById(botId, companyId);
    if (!bot) {
      return reply.code(404).send({ error: 'Bot not found' });
    }

    const stats = await getKnowledgeBaseStats(botId);
    return { stats };
  });
}

