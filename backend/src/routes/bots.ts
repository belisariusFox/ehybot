import { FastifyInstance } from 'fastify';

export async function botRoutes(fastify: FastifyInstance) {
  const { getBotsByCompany, getBotById, updateBot, createBot, getBotStats } = await import('../services/bots.js');
  
  // Get all bots for company
  fastify.get('/api/bots', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const companyId = (request.user as any).companyId;
    const bots = await getBotsByCompany(companyId);
    return { bots };
  });
  
  // Get single bot
  fastify.get('/api/bots/:id', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const companyId = (request.user as any).companyId;
    const { id } = request.params as { id: string };
    const bot = await getBotById(id, companyId);
    
    if (!bot) {
      return reply.code(404).send({ error: 'Bot not found' });
    }
    
    return { bot };
  });
  
  // Create bot
  fastify.post('/api/bots', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const companyId = (request.user as any).companyId;
    const { name, description } = request.body as { name: string; description?: string };
    
    if (!name) {
      return reply.code(400).send({ error: 'Bot name required' });
    }
    
    const bot = await createBot(companyId, name, description);
    return { bot };
  });
  
  // Update bot
  fastify.patch('/api/bots/:id', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const companyId = (request.user as any).companyId;
    const { id } = request.params as { id: string };
    const updates = request.body as any;
    
    const bot = await updateBot(id, companyId, updates);
    return { bot };
  });
  
  // Get bot stats
  fastify.get('/api/bots/:id/stats', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const companyId = (request.user as any).companyId;
    const { id } = request.params as { id: string };
    
    const bot = await getBotById(id, companyId);
    if (!bot) {
      return reply.code(404).send({ error: 'Bot not found' });
    }
    
    const stats = await getBotStats(id);
    return { stats };
  });
}


