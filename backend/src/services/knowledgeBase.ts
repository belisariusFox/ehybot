/**
 * Servizio per gestire la knowledge base completa del bot
 * (documenti + pagine crawlate + embeddings)
 */

import db from '../db/client.js';
import { deleteDocument, getDocumentsByBot } from './documents.js';
import { clearAllCrawledPages } from './crawler.js';
import { resetBotCollection } from './embeddings.js';

/**
 * Resetta completamente la knowledge base del bot:
 * - Elimina tutti i documenti (file + DB + ChromaDB)
 * - Elimina tutte le pagine crawlate (DB + ChromaDB)
 * - Resetta la collection ChromaDB
 */
export async function resetKnowledgeBase(botId: string): Promise<void> {
  console.log(`🔄 Resetting knowledge base for bot ${botId}...`);
  
  // 1. Elimina tutti i documenti
  const documents = await getDocumentsByBot(botId);
  for (const doc of documents) {
    try {
      await deleteDocument(doc.id, botId);
    } catch (error: any) {
      console.warn(`⚠️ Could not delete document ${doc.id}:`, error.message);
    }
  }
  console.log(`✅ Deleted ${documents.length} documents`);
  
  // 2. Elimina tutte le pagine crawlate (questo resetta anche ChromaDB)
  await clearAllCrawledPages(botId);
  console.log(`✅ Cleared all crawled pages`);
  
  // 3. Reset completo ChromaDB (per sicurezza, elimina eventuali chunks residui)
  try {
    await resetBotCollection(botId);
    console.log(`✅ Reset ChromaDB collection`);
  } catch (error: any) {
    console.warn(`⚠️ Could not reset ChromaDB:`, error.message);
  }
  
  console.log(`✅ Knowledge base reset complete for bot ${botId}`);
}

/**
 * Ottiene statistiche sulla knowledge base
 */
export async function getKnowledgeBaseStats(botId: string): Promise<{
  documents: number;
  documentsWithEmbeddings: number;
  crawledPages: number;
  crawledPagesWithEmbeddings: number;
  totalChunks: number;
}> {
  const docsResult = await db.query(
    `SELECT 
      COUNT(*) as total,
      COUNT(*) FILTER (WHERE has_embeddings = true) as with_embeddings,
      COALESCE(SUM(chunk_count), 0) as total_chunks
     FROM documents WHERE bot_id = $1`,
    [botId]
  );
  
  const pagesResult = await db.query(
    `SELECT 
      COUNT(*) as total,
      COUNT(*) FILTER (WHERE has_embeddings = true) as with_embeddings,
      COALESCE(SUM(chunk_count), 0) as total_chunks
     FROM crawled_pages WHERE bot_id = $1`,
    [botId]
  );
  
  const docs = docsResult.rows[0];
  const pages = pagesResult.rows[0];
  
  return {
    documents: parseInt(docs.total) || 0,
    documentsWithEmbeddings: parseInt(docs.with_embeddings) || 0,
    crawledPages: parseInt(pages.total) || 0,
    crawledPagesWithEmbeddings: parseInt(pages.with_embeddings) || 0,
    totalChunks: parseInt(docs.total_chunks) + parseInt(pages.total_chunks) || 0,
  };
}

