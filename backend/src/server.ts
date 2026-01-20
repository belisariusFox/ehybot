// Polyfill for Node 18 compatibility (undici requires File/Blob globals)
import { Blob } from 'buffer';
import { webcrypto } from 'crypto';

if (typeof globalThis.Blob === 'undefined') {
  (globalThis as any).Blob = Blob;
}
if (typeof globalThis.File === 'undefined') {
  (globalThis as any).File = class File extends Blob {
    name: string;
    lastModified: number;
    constructor(chunks: any[], name: string, options?: any) {
      super(chunks, options);
      this.name = name;
      this.lastModified = options?.lastModified || Date.now();
    }
  };
}
if (typeof globalThis.crypto === 'undefined') {
  (globalThis as any).crypto = webcrypto;
}

import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { authRoutes } from './routes/auth.js';
import { botRoutes } from './routes/bots.js';
import { documentRoutes } from './routes/documents.js';
import { chatRoutes } from './routes/chat.js';
import { widgetRoutes } from './routes/widget.js';
import { crawlerRoutes } from './routes/crawler.js';
import plansRoutes from './routes/plans.js';
import analyticsRoutes from './routes/analytics.js';
import { paymentsRoutes } from './routes/payments.js';
import db from './db/client.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config();

// Verifica e aggiunge colonne mancanti (fix per database esistenti)
async function ensureRequiredColumns() {
  try {
    // Verifica ai_provider in companies
    const aiProviderCheck = await db.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.columns 
        WHERE table_name = 'companies' AND column_name = 'ai_provider'
      )
    `);

    if (!aiProviderCheck.rows[0].exists) {
      console.log('🔧 Adding missing column: companies.ai_provider');
      await db.query(`
        ALTER TABLE companies 
        ADD COLUMN ai_provider VARCHAR(50) DEFAULT 'groq'
      `);
      await db.query(`
        UPDATE companies SET ai_provider = 'groq' WHERE ai_provider IS NULL
      `);
      console.log('✅ Column companies.ai_provider added');
    }

    // Verifica has_embeddings in documents
    const docEmbedCheck = await db.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.columns 
        WHERE table_name = 'documents' AND column_name = 'has_embeddings'
      )
    `);

    if (!docEmbedCheck.rows[0].exists) {
      console.log('🔧 Adding missing column: documents.has_embeddings');
      await db.query(`
        ALTER TABLE documents 
        ADD COLUMN has_embeddings BOOLEAN DEFAULT false
      `);
      console.log('✅ Column documents.has_embeddings added');
    }

    // Verifica has_embeddings in crawled_pages
    const pageEmbedCheck = await db.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.columns 
        WHERE table_name = 'crawled_pages' AND column_name = 'has_embeddings'
      )
    `);

    if (!pageEmbedCheck.rows[0].exists) {
      console.log('🔧 Adding missing column: crawled_pages.has_embeddings');
      await db.query(`
        ALTER TABLE crawled_pages 
        ADD COLUMN has_embeddings BOOLEAN DEFAULT false
      `);
      console.log('✅ Column crawled_pages.has_embeddings added');
    }

    // Verifica colonne progresso crawling
    const crawlProgressCheck = await db.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.columns 
        WHERE table_name = 'crawler_configs' AND column_name = 'crawl_status'
      )
    `);

    if (!crawlProgressCheck.rows[0].exists) {
      console.log('🔧 Adding missing columns: crawler_configs crawl progress tracking');
      await db.query(`
        ALTER TABLE crawler_configs 
        ADD COLUMN crawl_status VARCHAR(50) DEFAULT NULL,
        ADD COLUMN crawl_progress INTEGER DEFAULT NULL,
        ADD COLUMN crawl_total INTEGER DEFAULT NULL
      `);
      console.log('✅ Crawl progress columns added');
    }
  } catch (error: any) {
    // Non bloccare l'avvio se c'è un errore (potrebbe essere un problema di permessi)
    console.warn('⚠️ Could not verify/update columns:', error.message);
  }
}

const fastify = Fastify({ logger: true });

// CORS
fastify.register(cors, {
  origin: process.env.ALLOWED_ORIGINS?.split(',') || ['http://localhost:5173'],
  credentials: true,
});

// JWT
fastify.register(jwt, {
  secret: process.env.JWT_SECRET || 'change-me-in-production',
});

// Multipart (file uploads)
fastify.register(multipart, {
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB
  },
});

// Rate limiting
fastify.register(rateLimit, {
  max: 100,
  timeWindow: '1 minute',
});

// Static files
fastify.register(fastifyStatic, {
  root: path.join(__dirname, '../public'),
  prefix: '/public/', // optional: default '/'
});

// Auth decorator
fastify.decorate('authenticate', async function (request: any, reply: any) {
  try {
    await request.jwtVerify();
  } catch (err) {
    return reply.code(401).send({ error: 'Unauthorized' });
  }
});

// Routes
fastify.register(authRoutes);
fastify.register(botRoutes);
fastify.register(documentRoutes);
fastify.register(chatRoutes);
fastify.register(widgetRoutes);
fastify.register(crawlerRoutes);
fastify.register(plansRoutes, { prefix: '/api' });
fastify.register(analyticsRoutes, { prefix: '/api' });
fastify.register(paymentsRoutes);

// Health check - Migliorato per produzione
fastify.get('/health', async (request, reply) => {
  const health: {
    status: 'ok' | 'degraded' | 'error';
    timestamp: string;
    services: {
      database: 'connected' | 'disconnected';
      chromadb: 'connected' | 'disconnected' | 'unknown';
    };
    uptime: number;
    environment: string;
  } = {
    status: 'ok',
    timestamp: new Date().toISOString(),
    services: {
      database: 'disconnected',
      chromadb: 'unknown',
    },
    uptime: process.uptime(),
    environment: process.env.NODE_ENV || 'development',
  };

  // Check database
  try {
    await db.query('SELECT 1');
    health.services.database = 'connected';
  } catch (error) {
    health.services.database = 'disconnected';
    health.status = 'degraded';
  }

  // Check ChromaDB (optional - non blocca)
  try {
    const chromaUrl = process.env.CHROMA_URL || 'http://localhost:8000';
    const response = await fetch(`${chromaUrl}/api/v1/heartbeat`, {
      signal: AbortSignal.timeout(2000)
    });
    health.services.chromadb = response.ok ? 'connected' : 'disconnected';
  } catch {
    health.services.chromadb = 'unknown';
  }

  // Se il database non è connesso, è un errore critico
  if (health.services.database === 'disconnected') {
    health.status = 'error';
    return reply.code(503).send(health);
  }

  return health;
});

// Start server
const start = async () => {
  try {
    // Verifica colonne mancanti prima di avviare
    await ensureRequiredColumns();

    const port = Number(process.env.PORT) || 3000;
    await fastify.listen({ port, host: '0.0.0.0' });
    console.log(`🚀 Server running on http://localhost:${port}`);

    // Start cleanup service
    import('./services/cleanup.js').then(({ startCleanupTask }) => {
      startCleanupTask();
      console.log('🧹 Cleanup service started');
    });

  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

// Graceful shutdown
const signals = ['SIGINT', 'SIGTERM'];
signals.forEach((signal) => {
  process.on(signal, async () => {
    console.log(`\nReceived ${signal}, shutting down...`);
    await fastify.close();
    process.exit(0);
  });
});

start();

