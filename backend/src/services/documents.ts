import db from '../db/client.js';
import { v4 as uuidv4 } from 'uuid';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { join } from 'path';
import pdfParse from 'pdf-parse';
import { addDocumentChunks, deleteDocumentChunks, initializeBotCollection, isChromaAvailable } from './embeddings.js';
import { chunkText, estimateTokenCount } from './textUtils.js';

const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';

// Ensure upload directory exists
if (!existsSync(UPLOAD_DIR)) {
  mkdirSync(UPLOAD_DIR, { recursive: true });
}

export async function uploadDocument(
  botId: string,
  fileName: string,
  fileBuffer: Buffer,
  fileType: string
): Promise<{ id: string; status: string }> {
  const docId = uuidv4();
  const fileExtension = fileName.split('.').pop()?.toLowerCase() || '';
  const filePath = join(UPLOAD_DIR, `${docId}_${fileName}`);
  
  // Save file
  writeFileSync(filePath, fileBuffer);
  
  // Insert document record
  await db.query(
    `INSERT INTO documents (id, bot_id, name, type, file_path, status)
     VALUES ($1, $2, $3, $4, $5, 'processing')`,
    [docId, botId, fileName, fileType, filePath]
  );
  
  // Process asynchronously (non-blocking)
  processDocumentAsync(docId, botId, filePath, fileType).catch((err) => {
    console.error(`Fatal error in async processing for ${docId}:`, err);
    // Fallback: mark as error if async handler fails
    db.query(
      'UPDATE documents SET status = $1, error_message = $2 WHERE id = $3',
      ['error', 'Processing failed: ' + (err.message || 'Unknown error'), docId]
    ).catch(console.error);
  });
  
  return { id: docId, status: 'processing' };
}

async function processDocumentAsync(
  docId: string,
  botId: string,
  filePath: string,
  fileType: string
): Promise<void> {
  console.log(`🔄 Starting async processing for document ${docId}`);
  
  try {
    // File reading
    console.log(`📖 Reading file: ${filePath}`);
    let textContent: string;
    
    if (fileType === 'pdf') {
      const pdfBuffer = readFileSync(filePath);
      const pdfData = await pdfParse(pdfBuffer);
      textContent = pdfData.text;
      console.log(`✅ PDF parsed: ${textContent.length} characters`);
    } else {
      textContent = readFileSync(filePath, 'utf-8');
      console.log(`✅ Text file read: ${textContent.length} characters`);
    }
    
    if (!textContent || textContent.trim().length === 0) {
      throw new Error('File is empty or contains no text');
    }
    
    // Chunk the text
    console.log(`✂️ Chunking text...`);
    const chunks = chunkText(textContent);
    const tokenCount = estimateTokenCount(textContent);
    console.log(`✅ Created ${chunks.length} chunks, ~${tokenCount} tokens`);
    
    // Initialize collection if needed and add chunks to ChromaDB
    let embeddingsSuccess = false;
    try {
      console.log(`🔧 Initializing ChromaDB collection...`);
      await initializeBotCollection(botId);
      
      console.log(`💾 Adding chunks to ChromaDB...`);
      await addDocumentChunks(botId, docId, chunks.map(text => ({ text })));
      console.log(`✅ Chunks added to ChromaDB`);
      embeddingsSuccess = true;
    } catch (embedError: any) {
      console.warn(`⚠️ Embeddings failed for ${docId}, but document will still be saved:`, embedError.message);
      // Continua comunque - il documento può essere usato senza RAG
    }
    
    // Update document status (always, even if embeddings failed)
    console.log(`💾 Updating document status to 'indexed'...`);
    await db.query(
      `UPDATE documents 
       SET status = 'indexed', content_text = $1, token_count = $2, chunk_count = $3, has_embeddings = $4, indexed_at = NOW()
       WHERE id = $5`,
      [textContent.substring(0, 10000), tokenCount, chunks.length, embeddingsSuccess, docId] // Store first 10k chars
    );
    console.log(`✅ Document ${docId} successfully indexed! ${embeddingsSuccess ? '(with embeddings)' : '(without embeddings - RAG limited)'}`);
  } catch (error: any) {
    console.error(`❌ Error processing document ${docId}:`, error);
    console.error(`Stack:`, error.stack);
    
    try {
      await db.query(
        'UPDATE documents SET status = $1, error_message = $2 WHERE id = $3',
        ['error', error.message?.substring(0, 500) || 'Unknown error', docId]
      );
      console.log(`✅ Document ${docId} marked as error`);
    } catch (dbError) {
      console.error(`❌ Failed to update error status for ${docId}:`, dbError);
    }
  }
}

export async function getDocumentsByBot(botId: string): Promise<any[]> {
  const result = await db.query(
    `SELECT id, name, type, status, has_embeddings, token_count, chunk_count, uploaded_at, indexed_at, error_message
     FROM documents WHERE bot_id = $1 ORDER BY uploaded_at DESC`,
    [botId]
  );
  return result.rows;
}

export async function deleteDocument(docId: string, botId: string): Promise<void> {
  // Delete from ChromaDB
  await deleteDocumentChunks(botId, docId);
  
  // Delete file
  const result = await db.query('SELECT file_path FROM documents WHERE id = $1 AND bot_id = $2', [docId, botId]);
  if (result.rows[0]?.file_path) {
    try {
      const { unlinkSync } = await import('fs');
      unlinkSync(result.rows[0].file_path);
    } catch (error) {
      console.error('Error deleting file:', error);
    }
  }
  
  // Delete from database
  await db.query('DELETE FROM documents WHERE id = $1 AND bot_id = $2', [docId, botId]);
}


