import { searchSimilarChunks, isChromaAvailable } from './embeddings.js';
import { getBotByPublicKey } from './bots.js';
import db from '../db/client.js';
import { incrementMessageCount, getCompanyById } from './companies.js';
import { generateChatCompletion, getProviderForPlan, AIMessage } from './aiProvider.js';
import dotenv from 'dotenv';

dotenv.config();

// Fallback: cerca nel contenuto testuale salvato nel DB se ChromaDB non disponibile
async function getTextFallbackContext(botId: string, query: string, limit: number = 5): Promise<string> {
  // Cerca nei documenti
  const docsResult = await db.query(
    `SELECT name, content_text FROM documents 
     WHERE bot_id = $1 AND status = 'indexed' AND content_text IS NOT NULL
     ORDER BY indexed_at DESC LIMIT $2`,
    [botId, limit]
  );

  // Cerca nelle pagine crawlate (include URL e immagini)
  const pagesResult = await db.query(
    `SELECT title, url, content_text, images FROM crawled_pages
     WHERE bot_id = $1 AND status = 'indexed' AND content_text IS NOT NULL
     ORDER BY indexed_at DESC LIMIT $2`,
    [botId, limit]
  );

  const parts: string[] = [];

  // Aggiungi contenuto documenti (primi 2000 char ciascuno)
  for (const doc of docsResult.rows) {
    if (doc.content_text) {
      parts.push(`[Documento: ${doc.name}]\n${doc.content_text.substring(0, 2000)}`);
    }
  }

  // Aggiungi contenuto pagine con URL e immagini (primi 2000 char ciascuno)
  for (const page of pagesResult.rows) {
    if (page.content_text) {
      const pageInfo = [];
      if (page.title) pageInfo.push(`Titolo: ${page.title}`);
      if (page.url) pageInfo.push(`URL: ${page.url}`);

      // Parse images if available
      let imageSection = '';
      try {
        const images = typeof page.images === 'string' ? JSON.parse(page.images) : page.images;
        if (Array.isArray(images) && images.length > 0) {
          imageSection = `\nImmagini: ${images.slice(0, 3).join(', ')}`;
        }
      } catch { /* ignore */ }

      parts.push(`[Sito web${pageInfo.length > 0 ? ' - ' + pageInfo.join(' | ') : ''}]${imageSection}\n${page.content_text.substring(0, 2000)}`);
    }
  }

  return parts.join('\n\n---\n\n');
}

// Helper: get images for a crawled page URL
async function getImagesForUrl(botId: string, url: string): Promise<string[]> {
  if (!url) return [];
  try {
    const result = await db.query(
      `SELECT images FROM crawled_pages WHERE bot_id = $1 AND url = $2`,
      [botId, url]
    );
    if (result.rows[0]?.images) {
      const images = typeof result.rows[0].images === 'string'
        ? JSON.parse(result.rows[0].images)
        : result.rows[0].images;
      return Array.isArray(images) ? images : [];
    }
  } catch { /* ignore */ }
  return [];
}

// Cache for images to avoid multiple DB calls for same URL
const imageCache = new Map<string, string[]>();

async function getCachedImages(botId: string, url: string): Promise<string[]> {
  const cacheKey = `${botId}:${url}`;
  if (imageCache.has(cacheKey)) {
    return imageCache.get(cacheKey)!;
  }
  const images = await getImagesForUrl(botId, url);
  imageCache.set(cacheKey, images);
  // Clear cache entry after 5 minutes
  setTimeout(() => imageCache.delete(cacheKey), 300000);
  return images;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface PageContext {
  url?: string;
  title?: string;
  content?: string;
  meta?: Record<string, string>;
  structuredData?: any[];
  product?: any;
}

// Format page context for LLM consumption
function formatPageContext(pageContext: PageContext): string {
  const parts: string[] = [];

  if (pageContext.url) {
    parts.push(`URL: ${pageContext.url}`);
  }

  if (pageContext.title) {
    parts.push(`Page Title: ${pageContext.title}`);
  }

  // Format product info if available (schema.org Product)
  if (pageContext.product) {
    const p = pageContext.product;
    parts.push('\n--- PRODUCT DETAILS (from this page) ---');
    if (p.name) parts.push(`Product Name: ${p.name}`);
    if (p.description) parts.push(`Description: ${p.description}`);
    if (p.offers?.price) parts.push(`Price: ${p.offers.priceCurrency || '€'}${p.offers.price}`);
    if (p.offers?.availability) parts.push(`Availability: ${p.offers.availability.replace('https://schema.org/', '')}`);
    if (p.brand?.name) parts.push(`Brand: ${p.brand.name}`);
    if (p.sku) parts.push(`SKU: ${p.sku}`);
    if (p.aggregateRating) {
      parts.push(`Rating: ${p.aggregateRating.ratingValue}/5 (${p.aggregateRating.reviewCount || 0} reviews)`);
    }
  }

  // Add page content
  if (pageContext.content) {
    parts.push('\n--- PAGE CONTENT ---');
    parts.push(pageContext.content.substring(0, 4000)); // Limit to avoid token overflow
  }

  return parts.join('\n');
}

export async function generateResponse(
  botPublicKey: string,
  userMessage: string,
  history: ChatMessage[] = [],
  pageContext?: PageContext,
  isDeveloperTest: boolean = false
): Promise<{ response: string; tokensUsed: number; provider?: string; model?: string }> {
  // Get bot
  const bot = await getBotByPublicKey(botPublicKey);
  if (!bot || !bot.is_active) {
    throw new Error('Bot not found or inactive');
  }

  // Check rate limits
  const company = await getCompanyById(bot.company_id);
  if (company && company.used_messages >= company.monthly_limit) {
    throw new Error('Monthly message limit reached');
  }

  // Search for relevant chunks from knowledge base (con fallback testuale)
  // Cerca più risultati per poter filtrare e priorizzare prodotti
  let knowledgeBaseContext = '';
  let hasRelevantContext = false;

  // 1. Controlla se il messaggio contiene un URL già crawllato
  const urlInMessage = userMessage.match(/https?:\/\/[^\s]+/g);
  let explicitPageContext = '';
  if (urlInMessage) {
    for (const url of urlInMessage) {
      const cleanUrl = url.split('?')[0].replace(/\/$/, '');
      const pageResult = await db.query(
        'SELECT content_text, title FROM crawled_pages WHERE bot_id = $1 AND (url = $2 OR url = $3)',
        [bot.id, cleanUrl, cleanUrl + '/']
      );
      if (pageResult.rows.length > 0) {
        explicitPageContext += `\n[INFO DIRETTA DAL LINK: ${cleanUrl}]\n${pageResult.rows[0].content_text.substring(0, 3000)}\n`;
      }
    }
  }

  const relevantChunks = await searchSimilarChunks(bot.id, userMessage, 10); // Cerca 10 per filtrare

  // Funzione per determinare se un URL è una pagina prodotto o contatti
  const isProductPage = (url: string | undefined): boolean => {
    if (!url) return false;
    const urlLower = url.toLowerCase();
    return urlLower.includes('/product') ||
      urlLower.includes('/prodotto') ||
      urlLower.includes('/p/') ||
      urlLower.includes('/shop/') ||
      urlLower.includes('/catalogo/');
  };

  const isContactPage = (url: string | undefined): boolean => {
    if (!url) return false;
    const urlLower = url.toLowerCase();
    return urlLower.includes('contatt') ||
      urlLower.includes('contact') ||
      urlLower.includes('about') ||
      urlLower.includes('info') ||
      urlLower.includes('dove-siamo');
  };

  // Priorizza pagine: separa contatti e prodotti da altri contenuti
  const contactChunks = relevantChunks.filter(chunk => isContactPage(chunk.metadata?.url));
  const productChunks = relevantChunks.filter(chunk => isProductPage(chunk.metadata?.url) && !isContactPage(chunk.metadata?.url));
  const otherChunks = relevantChunks.filter(chunk => !isProductPage(chunk.metadata?.url) && !isContactPage(chunk.metadata?.url));

  // Prendi prima contatti (max 3), poi prodotti (max 4), poi altri (max 2)
  const prioritizedChunks = [
    ...contactChunks.slice(0, 3),
    ...productChunks.slice(0, 4),
    ...otherChunks.slice(0, 2)
  ].slice(0, 8);

  // Threshold per rilevanza: distance < 0.8 significa abbastanza rilevante
  // (ChromaDB usa cosine distance: 0 = identico, 1 = completamente diverso)
  const RELEVANCE_THRESHOLD = 0.8;
  const highlyRelevantChunks = prioritizedChunks.filter(chunk =>
    chunk.distance < RELEVANCE_THRESHOLD
  );

  if (highlyRelevantChunks.length > 0) {
    // Include URL, title, e immagini dai metadata quando disponibili
    const contextParts = await Promise.all(highlyRelevantChunks.map(async chunk => {
      const url = chunk.metadata?.url;
      const title = chunk.metadata?.title;
      const isProduct = isProductPage(url);
      const isContact = isContactPage(url);
      let source = 'Documento';
      if (isProduct) source = 'PRODOTTO';
      else if (isContact) source = 'CONTATTI';
      else if (chunk.metadata?.source === 'crawler') source = 'Sito web';

      // Fetch images for this URL
      const images = url ? await getCachedImages(bot.id, url) : [];

      let context = chunk.text;
      if (url || title) {
        const sourceInfo = [];
        if (title) sourceInfo.push(`Titolo: ${title}`);
        if (url) sourceInfo.push(`URL: ${url}`);
        if (images.length > 0) {
          sourceInfo.push(`Immagine: ${images[0]}`); // Include primary image
        }
        context = `[${source}${sourceInfo.length > 0 ? ' - ' + sourceInfo.join(' | ') : ''}]\n${context}`;
      }
      return context;
    }));
    knowledgeBaseContext = (explicitPageContext + '\n\n' + contextParts.join('\n\n---\n\n')).trim();
    hasRelevantContext = true;
  } else if (prioritizedChunks.length > 0 || explicitPageContext) {
    // Se ci sono chunks ma non molto rilevanti, usali comunque
    const contextParts = await Promise.all(prioritizedChunks.map(async chunk => {
      const url = chunk.metadata?.url;
      const title = chunk.metadata?.title;
      const isProduct = isProductPage(url);
      const isContact = isContactPage(url);
      let source = 'Documento';
      if (isProduct) source = 'PRODOTTO';
      else if (isContact) source = 'CONTATTI';
      else if (chunk.metadata?.source === 'crawler') source = 'Sito web';

      // Fetch images for this URL
      const images = url ? await getCachedImages(bot.id, url) : [];

      let context = chunk.text;
      if (url || title) {
        const sourceInfo = [];
        if (title) sourceInfo.push(`Titolo: ${title}`);
        if (url) sourceInfo.push(`URL: ${url}`);
        if (images.length > 0) {
          sourceInfo.push(`Immagine: ${images[0]}`);
        }
        context = `[${source}${sourceInfo.length > 0 ? ' - ' + sourceInfo.join(' | ') : ''}]\n${context}`;
      }
      return context;
    }));
    knowledgeBaseContext = (explicitPageContext + '\n\n' + contextParts.join('\n\n---\n\n')).trim();
    hasRelevantContext = true;
  } else if (!isChromaAvailable()) {
    // Fallback: usa contenuto testuale dal DB se ChromaDB non disponibile
    console.log('⚠️ ChromaDB down - usando fallback testuale dal DB');
    const fallbackContext = await getTextFallbackContext(bot.id, userMessage, 3);
    if (fallbackContext.trim().length > 0 || explicitPageContext) {
      knowledgeBaseContext = (explicitPageContext + '\n\n' + fallbackContext).trim();
      hasRelevantContext = true;
    }
  }

  // Verifica se c'è contesto dalla pagina corrente
  const hasPageContext = pageContext ? (
    (pageContext.content?.trim().length ?? 0) > 0 ||
    !!pageContext.product
  ) : false;

  // Se non c'è contesto rilevante, il bot deve dire che non può rispondere
  const hasAnyContext = hasRelevantContext || hasPageContext;

  // Format current page context
  const currentPageInfo = pageContext ? formatPageContext(pageContext) : '';

  // Estrai il topic/argomento principale dal contesto per permettere consigli generali sul tema
  const extractMainTopic = (): string => {
    if (bot.description) return bot.description;
    if (knowledgeBaseContext) {
      // Prova a estrarre il topic principale dai primi chunk
      const firstChunk = knowledgeBaseContext.substring(0, 500).toLowerCase();
      // Cerca parole chiave comuni
      if (firstChunk.includes('elettronica') || firstChunk.includes('elettro')) return 'elettronica e tecnologia';
      if (firstChunk.includes('prodotto') || firstChunk.includes('product')) return 'prodotti e servizi';
      if (firstChunk.includes('azienda') || firstChunk.includes('company')) return 'azienda e servizi';
    }
    return 'i prodotti e servizi di questa azienda';
  };

  const mainTopic = extractMainTopic();

  // Messaggi di fallback compatti
  const noContextMsg = bot.language === 'it'
    ? `Non ho info specifiche su questo argomento. Posso aiutarti con info dal sito/documenti e consigli generali su ${mainTopic}.`
    : `No specific info on this topic. I can help with site/documents info and general advice on ${mainTopic}.`;

  const noContextAvailMsg = bot.language === 'it'
    ? "KB non configurata. Posso comunque dare consigli generali su argomenti correlati."
    : "KB not configured. I can still provide general advice on related topics.";

  // System instruction ottimizzato
  const systemInstruction = [
    `Sei ${bot.name}, assistente AI esperto e professionale di ${mainTopic}.`,
    bot.description ? `Chi sei: ${bot.description}` : '',
    `Lingua: ${bot.language} | Tono: ${bot.tone}`,
    bot.system_instruction || '',
    `REGOLE DI COMPORTAMENTO:
1. RISPOSTE DIRETTE: Rispondi sempre in modo diretto e naturale. NON dire mai "in base ai documenti forniti" o "secondo le informazioni".
2. SUPPORTO E CONTATTI: Se l'utente chiede come contattarvi, fornire un'email o assistenza, cerca queste info nei dati. Se non le trovi, scusati e suggerisci di riprovare con un'altra domanda su ${mainTopic}.
3. NO ALLUCINAZIONI: Se non hai un'info specifica (prezzo, email, ecc.), non inventarla. Dì che non hai quel dettaglio specifico al momento.
4. GESTIONE NEGATIVE: Se l'utente dice "no" o corregge una tua risposta, accetta il feedback e prova a dare l'informazione corretta se presente, altrimenti chiedi come altro puoi essere utile su ${mainTopic}.
5. TOPIC: Il tuo ambito principale è ${mainTopic}. Se la richiesta è totalmente fuori tema, scusati e riporta il discorso sul tuo ambito.`,
    currentPageInfo ? `INFO PAGINA CORRENTE (Contesto immediato):\n${currentPageInfo}` : '',
    hasRelevantContext ? `CONOSCENZA AZIENDALE:\n${knowledgeBaseContext}` : '',
    `FORMATTAZIONE:
- LINK: Includi link cliccabili: [Testo](URL)
- IMMAGINI: Se hai un'immagine disponibile, mostrala: ![desc](URL)
- CHIUSURA: Finisci sempre con una domanda o un suggerimento CORRELATO a ciò di cui stiamo parlando per aiutare l'utente a proseguire.`
  ].filter(Boolean).join('\n\n');

  // Build conversation history
  const messages: AIMessage[] = [
    { role: 'system', content: systemInstruction },
    ...history.map(msg => ({
      role: msg.role as 'user' | 'assistant',
      content: msg.content,
    })),
    { role: 'user', content: userMessage },
  ];

  // Determine which AI provider to use based on company plan
  let aiProvider = getProviderForPlan(company?.plan || 'basic', company?.ai_provider);
  let overrideModel: string | undefined = undefined;

  // Se è un test dello sviluppatore, possiamo usare un modello più veloce/economico
  // per non sprecare token e tempo
  if (isDeveloperTest) {
    if (aiProvider === 'groq') {
      overrideModel = 'llama-3.1-8b-instant'; // Modello ultra-veloce ed economico di Groq
    }
  }

  // Generate response with the selected provider
  const result = await generateChatCompletion(aiProvider, messages, 0.7, overrideModel);

  const response = result.content;
  const tokensUsed = result.tokensUsed;

  // Save conversation
  await db.query(
    `INSERT INTO conversations (bot_id, user_message, bot_response, tokens_used)
     VALUES ($1, $2, $3, $4)`,
    [bot.id, userMessage, response, tokensUsed]
  );

  // Increment message count (skip for developer tests)
  if (company && !isDeveloperTest) {
    await incrementMessageCount(company.id);
  }

  return {
    response,
    tokensUsed,
    provider: result.provider,
    model: result.model
  };
}

export async function getConversations(botId: string, limit: number = 20): Promise<any[]> {
  const result = await db.query(
    `SELECT id, user_message, bot_response, created_at
     FROM conversations WHERE bot_id = $1
     ORDER BY created_at DESC LIMIT $2`,
    [botId, limit]
  );
  return result.rows;
}

export async function deleteConversation(botId: string, conversationId: string): Promise<void> {
  await db.query(
    'DELETE FROM conversations WHERE id = $1 AND bot_id = $2',
    [conversationId, botId]
  );
}

export async function deleteAllConversations(botId: string): Promise<void> {
  await db.query(
    'DELETE FROM conversations WHERE bot_id = $1',
    [botId]
  );
}


