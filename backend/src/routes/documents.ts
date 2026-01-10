import { FastifyInstance } from 'fastify';
import { uploadDocument, getDocumentsByBot, deleteDocument } from '../services/documents.js';
import { getBotById } from '../services/bots.js';
import { rateLimitByPlan } from '../middleware/index.js';

export async function documentRoutes(fastify: FastifyInstance) {
  // Upload document - rate limited to prevent abuse
  fastify.post('/api/documents', {
    preHandler: [
      fastify.authenticate,
      rateLimitByPlan({ endpoint: 'documents' })
    ]
  }, async (request, reply) => {
    try {
      fastify.log.info('📤 Document upload started');
      const companyId = (request.user as any).companyId;

      const parts = request.parts();
      let botId: string | undefined;
      let fileBuffer: Buffer | null = null;
      let fileName: string | undefined;

      fastify.log.info('📥 Parsing multipart data...');
      for await (const part of parts) {
        if (part.type === 'file') {
          fastify.log.info(`📄 File received: ${part.filename}`);
          fileName = part.filename;
          // Consumiamo subito il buffer per liberare lo stream
          fileBuffer = await part.toBuffer();
          fastify.log.info(`📊 Buffer size: ${fileBuffer.length} bytes`);
        } else if (part.type === 'field' && part.fieldname === 'botId') {
          botId = await part.value as string;
          fastify.log.info(`🤖 BotId found: ${botId}`);
        }
      }

      if (!fileBuffer || !fileName) {
        fastify.log.warn('❌ No file uploaded');
        return reply.code(400).send({ error: 'No file uploaded' });
      }

      if (!botId) {
        fastify.log.warn('❌ BotId missing');
        return reply.code(400).send({ error: 'botId required' });
      }

      // Verify bot belongs to company
      const bot = await getBotById(botId, companyId);
      if (!bot) {
        fastify.log.warn(`❌ Bot not found: ${botId}`);
        return reply.code(404).send({ error: 'Bot not found' });
      }

      fastify.log.info('💾 Processing file...');
      const ext = fileName.split('.').pop()?.toLowerCase() || '';
      const fileType = ext === 'pdf' ? 'pdf' : 'text'; // .txt, .md, .json sono tutti text

      fastify.log.info('📝 Uploading document...');
      const doc = await uploadDocument(botId, fileName, fileBuffer, fileType);
      fastify.log.info(`✅ Document uploaded: ${doc.id}`);
      return { document: doc };
    } catch (error: any) {
      fastify.log.error('❌ Upload error:', error);
      return reply.code(500).send({ error: error.message || 'Upload failed' });
    }
  });

  // Get documents for bot
  fastify.get('/api/bots/:botId/documents', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const companyId = (request.user as any).companyId;
    const { botId } = request.params as { botId: string };

    // Verify bot belongs to company
    const bot = await getBotById(botId, companyId);
    if (!bot) {
      return reply.code(404).send({ error: 'Bot not found' });
    }

    const documents = await getDocumentsByBot(botId);
    return { documents };
  });

  // Delete document
  fastify.delete('/api/documents/:id', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const companyId = (request.user as any).companyId;
    const { id } = request.params as { id: string };

    // Get bot from document
    const { db } = await import('../db/client.js');
    const docResult = await db.query('SELECT bot_id FROM documents WHERE id = $1', [id]);
    if (docResult.rows.length === 0) {
      return reply.code(404).send({ error: 'Document not found' });
    }

    const botId = docResult.rows[0].bot_id;
    const bot = await getBotById(botId, companyId);
    if (!bot) {
      return reply.code(404).send({ error: 'Bot not found' });
    }

    await deleteDocument(id, botId);
    return { success: true };
  });
}


