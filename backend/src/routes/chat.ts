import { FastifyInstance } from 'fastify';
import { generateResponse, getConversations, deleteConversation, deleteAllConversations } from '../services/rag.js';
import { getBotById } from '../services/bots.js';
import { rateLimitByIP, rateLimitByPlan, checkMessageLimit } from '../middleware/index.js';

export async function chatRoutes(fastify: FastifyInstance) {
  // Public chat endpoint (used by widget) - with IP-based rate limiting
  fastify.post('/api/chat/:botId', {
    preHandler: [rateLimitByIP(30, 60000)] // 30 requests per minute per IP
  }, async (request, reply) => {
    const { botId } = request.params as { botId: string };
    const { message, history = [], publicKey, pageContext } = request.body as {
      message: string;
      history?: Array<{ role: 'user' | 'assistant'; content: string }>;
      publicKey?: string;
      pageContext?: {
        url?: string;
        title?: string;
        content?: string;
        meta?: Record<string, string>;
        structuredData?: any[];
        product?: any;
      };
    };

    if (!message) {
      return reply.code(400).send({ error: 'Message required' });
    }

    // Use publicKey if provided, otherwise botId
    const botPublicKey = publicKey || botId;

    // Developer Test Detection: se la richiesta ha un token valido, non contare i messaggi
    let isDeveloperTest = false;
    const authHeader = request.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        await request.jwtVerify();
        isDeveloperTest = true;
      } catch (e) {
        // Token invalido, procedi come utente anonimo
      }
    }

    try {
      const result = await generateResponse(botPublicKey, message, history, pageContext, isDeveloperTest);

      // Add usage info to response headers
      if (!isDeveloperTest && (request as any).messageUsage) {
        const usage = (request as any).messageUsage;
        reply.header('X-Message-Usage', `${usage.used}/${usage.limit}`);
        reply.header('X-Message-Remaining', String(usage.remaining));
      }

      return {
        response: result.response,
        tokensUsed: result.tokensUsed,
        isTest: isDeveloperTest,
        model: isDeveloperTest ? result.model : undefined
      };
    } catch (error: any) {
      return reply.code(400).send({ error: error.message || 'Chat error' });
    }
  });

  // Get conversations (authenticated) - with plan-based rate limiting
  fastify.get('/api/bots/:botId/conversations', {
    preHandler: [
      fastify.authenticate,
      rateLimitByPlan({ endpoint: 'analytics' })
    ]
  }, async (request, reply) => {
    const companyId = (request.user as any).companyId;
    const { botId } = request.params as { botId: string };

    // Verify bot belongs to company
    const bot = await getBotById(botId, companyId);
    if (!bot) {
      return reply.code(404).send({ error: 'Bot not found' });
    }

    const conversations = await getConversations(botId, 20);
    return { conversations };
  });

  // Delete all conversations (authenticated)
  fastify.delete('/api/bots/:botId/conversations', {
    preHandler: [fastify.authenticate]
  }, async (request, reply) => {
    const companyId = (request.user as any).companyId;
    const { botId } = request.params as { botId: string };

    const bot = await getBotById(botId, companyId);
    if (!bot) {
      return reply.code(404).send({ error: 'Bot not found' });
    }

    await deleteAllConversations(botId);
    return { success: true };
  });

  // Delete single conversation (authenticated)
  fastify.delete('/api/bots/:botId/conversations/:conversationId', {
    preHandler: [fastify.authenticate]
  }, async (request, reply) => {
    const companyId = (request.user as any).companyId;
    const { botId, conversationId } = request.params as { botId: string; conversationId: string };

    const bot = await getBotById(botId, companyId);
    if (!bot) {
      return reply.code(404).send({ error: 'Bot not found' });
    }

    await deleteConversation(botId, conversationId);
    return { success: true };
  });
}


