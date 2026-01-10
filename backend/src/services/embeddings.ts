import { ChromaClient } from 'chromadb';
import dotenv from 'dotenv';

dotenv.config();

// ChromaDB può essere configurato con URL (server) o path (file-based)
// Se CHROMA_URL è definito, usa il server, altrimenti prova il path
const chromaConfig: { path?: string; host?: string; port?: number } = {};

if (process.env.CHROMA_URL) {
  // Modalità server: usa URL completo
  const url = new URL(process.env.CHROMA_URL);
  chromaConfig.host = url.hostname;
  chromaConfig.port = parseInt(url.port) || 8000;
} else if (process.env.CHROMA_PATH) {
  // Modalità file-based: usa percorso
  chromaConfig.path = process.env.CHROMA_PATH;
} else {
  // Default: prova a connettersi al server locale
  chromaConfig.host = 'localhost';
  chromaConfig.port = 8000;
}

const chromaClient = new ChromaClient(chromaConfig);

// ChromaDB genera embeddings automaticamente con il suo modello interno (all-MiniLM-L6-v2)

// Collection name format: bot_{botId}
function getCollectionName(botId: string): string {
  return `bot_${botId}`;
}

let chromaAvailable = true;
let lastChromaCheck = 0;
const CHROMA_CHECK_INTERVAL = 30000; // Retry ogni 30 secondi

// Tenta di riconnettersi a ChromaDB periodicamente
async function checkChromaAvailability(): Promise<boolean> {
  const now = Date.now();
  if (chromaAvailable || now - lastChromaCheck < CHROMA_CHECK_INTERVAL) {
    return chromaAvailable;
  }
  
  lastChromaCheck = now;
  try {
    await chromaClient.heartbeat();
    if (!chromaAvailable) {
      console.log('✅ ChromaDB riconnesso!');
      chromaAvailable = true;
    }
    return true;
  } catch {
    return false;
  }
}

export async function initializeBotCollection(botId: string): Promise<void> {
  // Tenta riconnessione se necessario
  await checkChromaAvailability();
  if (!chromaAvailable) return;
  
  const collectionName = getCollectionName(botId);
  try {
    await chromaClient.getOrCreateCollection({
      name: collectionName,
      metadata: { botId },
    });
  } catch (error: any) {
    if (error.message?.includes('connect') || error.cause?.code === 'ECONNREFUSED') {
      console.warn(`⚠️ ChromaDB non disponibile - documenti salvati solo in DB (no embeddings)`);
      chromaAvailable = false;
      return;
    }
    console.error(`Error initializing collection for bot ${botId}:`, error);
    throw error;
  }
}

// ChromaDB genera embeddings automaticamente - non serve più questa funzione
// Usa il modello "all-MiniLM-L6-v2" integrato (gratuito, locale, veloce)

export async function addDocumentChunks(
  botId: string,
  documentId: string,
  chunks: { text: string; metadata?: Record<string, any> }[]
): Promise<void> {
  if (!chromaAvailable) {
    console.log(`⚠️ Skipping embeddings for ${documentId} - ChromaDB non disponibile`);
    return;
  }
  
  try {
    const collectionName = getCollectionName(botId);
    const collection = await chromaClient.getOrCreateCollection({
      name: collectionName,
    });

    // Prepara i dati - ChromaDB genera embeddings automaticamente!
    const ids: string[] = [];
    const texts: string[] = [];
    const metadatas: Record<string, any>[] = [];

    console.log(`🔄 Preparando ${chunks.length} chunks per ChromaDB...`);
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      ids.push(`${documentId}_chunk_${i}`);
      texts.push(chunk.text);
      metadatas.push({
        document_id: documentId,
        chunk_index: i,
        ...chunk.metadata,
      });
    }

    console.log(`💾 Adding ${chunks.length} chunks to ChromaDB (embeddings generati automaticamente)...`);
    await collection.add({
      ids,
      documents: texts,  // ChromaDB genera embeddings da questi testi
      metadatas,
    });
    console.log(`✅ Successfully added ${chunks.length} chunks to ChromaDB`);
  } catch (error: any) {
    if (error.message?.includes('connect') || error.cause?.code === 'ECONNREFUSED') {
      console.warn(`⚠️ ChromaDB non disponibile - chunks non salvati`);
      chromaAvailable = false;
      return;
    }
    throw error;
  }
}

// Esponi lo stato per il RAG fallback
export function isChromaAvailable(): boolean {
  return chromaAvailable;
}

export async function searchSimilarChunks(
  botId: string,
  query: string,
  nResults: number = 5
): Promise<Array<{ text: string; metadata: Record<string, any>; distance: number }>> {
  // Tenta riconnessione prima di dichiarare fallimento
  await checkChromaAvailability();
  if (!chromaAvailable) {
    return []; // RAG non disponibile senza ChromaDB
  }
  
  const collectionName = getCollectionName(botId);
  
  try {
    const collection = await chromaClient.getOrCreateCollection({ name: collectionName });
    
    // ChromaDB genera l'embedding della query automaticamente!
    const results = await collection.query({
      queryTexts: [query],
      nResults,
    });
    
    if (!results.documents || results.documents[0].length === 0) {
      return [];
    }
    
    return results.documents[0]
      .filter((text): text is string => text !== null)
      .map((text, index) => ({
        text,
        metadata: (results.metadatas?.[0]?.[index] as Record<string, any>) || {},
        distance: results.distances?.[0]?.[index] || 0,
      }));
  } catch (error: any) {
    if (error.message?.includes('connect') || error.cause?.code === 'ECONNREFUSED') {
      chromaAvailable = false;
    }
    console.error(`Error searching chunks for bot ${botId}:`, error);
    return [];
  }
}

export async function deleteDocumentChunks(botId: string, documentId: string): Promise<void> {
  if (!chromaAvailable) return;
  
  const collectionName = getCollectionName(botId);
  try {
    const collection = await chromaClient.getOrCreateCollection({ name: collectionName });
    await collection.delete({
      where: { document_id: documentId },
    });
  } catch (error: any) {
    if (error.message?.includes('connect') || error.cause?.code === 'ECONNREFUSED') {
      chromaAvailable = false;
      return;
    }
    console.error(`Error deleting chunks for document ${documentId}:`, error);
  }
}

// Reset entire collection (useful when embedding dimensions change)
export async function resetBotCollection(botId: string): Promise<void> {
  if (!chromaAvailable) return;
  
  const collectionName = getCollectionName(botId);
  try {
    // Delete and recreate the collection
    await chromaClient.deleteCollection({ name: collectionName });
    console.log(`🗑️ Deleted collection ${collectionName}`);
    
    await chromaClient.getOrCreateCollection({
      name: collectionName,
      metadata: { botId },
    });
    console.log(`✅ Recreated collection ${collectionName}`);
  } catch (error: any) {
    if (error.message?.includes('connect') || error.cause?.code === 'ECONNREFUSED') {
      chromaAvailable = false;
      return;
    }
    // Collection might not exist, that's fine
    if (!error.message?.includes('does not exist')) {
      console.error(`Error resetting collection for bot ${botId}:`, error);
    }
  }
}

