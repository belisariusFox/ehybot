import db from '../db/client.js';
import { v4 as uuidv4 } from 'uuid';
import { createHash } from 'crypto';
import { addDocumentChunks, deleteDocumentChunks, initializeBotCollection } from './embeddings.js';
import { chunkText } from './textUtils.js';
import fetch from 'node-fetch';

// Types
export interface CrawlerConfig {
  id: string;
  bot_id: string;
  site_url: string;
  sitemap_url?: string;
  crawl_frequency: 'hourly' | 'daily' | 'weekly' | 'manual';
  max_pages: number;
  include_patterns?: string[];
  exclude_patterns?: string[];
  last_crawl_at?: Date;
  next_crawl_at?: Date;
  is_active: boolean;
  crawl_status?: 'running' | 'completed' | 'error' | null;
  crawl_progress?: number | null;
  crawl_total?: number | null;
}

export interface CrawledPage {
  id: string;
  bot_id: string;
  url: string;
  title?: string;
  content_text?: string;
  structured_data?: any;
  meta_data?: Record<string, string>;
  images?: string[]; // Array of image URLs
  content_hash?: string;
  status: 'pending' | 'indexed' | 'error';
  error_message?: string;
  chunk_count: number;
  crawled_at: Date;
  indexed_at?: Date;
}

interface ParsedPage {
  title: string;
  content: string;
  structuredData: any[];
  meta: Record<string, string>;
  images: string[]; // Extracted image URLs
}

// Generate content hash
function hashContent(content: string): string {
  return createHash('sha256').update(content).digest('hex');
}

// Parse HTML to extract content
async function parsePage(html: string, url: string): Promise<ParsedPage> {
  // Dynamic import for cheerio (ES modules)
  const cheerio = await import('cheerio');
  const $ = cheerio.load(html);
  const baseUrl = new URL(url).origin;

  // Remove unwanted elements - Keep footer, nav, aside as they often contain contact/info
  $('script, style, .cookie-banner, .popup, .modal, #cookie-consent').remove();

  // Extract title
  const title = $('title').text().trim() ||
    $('h1').first().text().trim() ||
    $('meta[property="og:title"]').attr('content') || '';

  // Extract structured data (JSON-LD)
  const structuredData: any[] = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const data = JSON.parse($(el).html() || '');
      structuredData.push(data);
    } catch (e) {
      // Invalid JSON, skip
    }
  });

  // Extract meta tags
  const meta: Record<string, string> = {};
  $('meta[name], meta[property]').each((_, el) => {
    const key = $(el).attr('name') || $(el).attr('property');
    const value = $(el).attr('content');
    if (key && value) {
      meta[key] = value;
    }
  });

  // ========== EXTRACT IMAGES ==========
  const images: string[] = [];
  const seenImages = new Set<string>();

  // Helper to add unique image URL
  const addImage = (imgUrl: string | undefined) => {
    if (!imgUrl) return;
    try {
      // Resolve relative URLs
      const absoluteUrl = imgUrl.startsWith('http') ? imgUrl : new URL(imgUrl, baseUrl).toString();
      // Skip tiny images (likely icons), data URLs, and duplicates
      if (seenImages.has(absoluteUrl)) return;
      if (absoluteUrl.startsWith('data:')) return;
      if (/\.(svg|ico|gif)$/i.test(absoluteUrl)) return; // Skip icons/vectors
      seenImages.add(absoluteUrl);
      images.push(absoluteUrl);
    } catch {
      // Invalid URL, skip
    }
  };

  // 1. Priority: og:image (usually the main product/page image)
  const ogImage = $('meta[property="og:image"]').attr('content');
  addImage(ogImage);

  // 2. Schema.org Product images from JSON-LD
  for (const schema of structuredData) {
    // Handle @graph structure (common in WordPress/WooCommerce)
    const items = schema['@graph'] || [schema];
    for (const item of items) {
      if (item['@type'] === 'Product' || item['@type'] === 'product') {
        // Product image can be string or array
        const productImage = item.image;
        if (typeof productImage === 'string') {
          addImage(productImage);
        } else if (Array.isArray(productImage)) {
          productImage.slice(0, 3).forEach((img: any) => {
            addImage(typeof img === 'string' ? img : img?.url);
          });
        } else if (productImage?.url) {
          addImage(productImage.url);
        }
      }
    }
  }

  // 3. Product gallery images (common WooCommerce/ecommerce selectors)
  const productImageSelectors = [
    '.woocommerce-product-gallery img',
    '.product-gallery img',
    '.product-images img',
    '.product-image img',
    '[data-product-image]',
    '.single-product img.wp-post-image',
    '.attachment-woocommerce_single',
    '.gallery-item img'
  ];

  for (const selector of productImageSelectors) {
    $(selector).each((_, el) => {
      // Prefer data-src (lazy loading) or src
      const imgSrc = $(el).attr('data-large_image') ||
        $(el).attr('data-src') ||
        $(el).attr('src');
      addImage(imgSrc);
    });
    if (images.length >= 5) break; // Limit images per page
  }

  // 4. Fallback: main content images if we still have no images
  if (images.length === 0) {
    const mainSelectors = ['main', 'article', '.product', '#content', '.content'];
    for (const selector of mainSelectors) {
      const mainEl = $(selector);
      if (mainEl.length) {
        mainEl.find('img').each((_, el) => {
          const imgSrc = $(el).attr('data-src') || $(el).attr('src');
          const imgWidth = parseInt($(el).attr('width') || '0', 10);
          // Only include reasonably sized images (> 100px width if specified)
          if (!imgWidth || imgWidth > 100) {
            addImage(imgSrc);
          }
        });
        break;
      }
    }
  }

  // Limit to max 5 images per page
  const finalImages = images.slice(0, 5);

  // Extract main content
  let content = '';
  const mainSelectors = ['main', 'article', '[role="main"]', '.product', '.product-detail', '#content', '.content'];

  for (const selector of mainSelectors) {
    const mainEl = $(selector);
    if (mainEl.length) {
      content = mainEl.text().replace(/\s+/g, ' ').trim();
      break;
    }
  }

  // Fallback to body
  if (!content) {
    content = $('body').text().replace(/\s+/g, ' ').trim();
  }

  return { title, content, structuredData, meta, images: finalImages };
}

// Common sitemap paths to try
const SITEMAP_PATHS = [
  '/sitemap.xml',           // Standard
  '/wp-sitemap.xml',        // WordPress 5.5+ native
  '/sitemap_index.xml',     // Yoast SEO, Rank Math
  '/sitemap/sitemap.xml',   // Some configurations
  '/sitemaps.xml',          // Alternative
];

// Pattern di esclusione di default per WordPress e siti comuni
// Usati principalmente durante link discovery, non per sitemap (che già contiene URL validi)
const DEFAULT_EXCLUDE_PATTERNS = [
  '/wp-admin/',             // WordPress admin (con trailing slash per essere più specifico)
  '/wp-content/',           // WordPress assets
  '/wp-includes/',          // WordPress core
  '/wp-login',              // Login page
  '/wp-cron',               // Cron jobs
  '/xmlrpc.php',            // XML-RPC
  '/feed/',                 // RSS feeds (con trailing slash)
  '/author/',               // Author pages (spesso poco utili)
  '/tag/',                  // Tag pages (spesso poco utili)
  '/category/',             // Category archive (spesso poco utili)
  '/page/[0-9]',            // Pagination (es: /page/2) - più specifico
  '/search',                // Search results
  '/404',                   // Error pages
  '/.well-known/',          // System files
  '/robots.txt',            // Robots file
  '/sitemap',               // Sitemap files (già processati)
  '/wp-admin',             // WordPress admin (senza trailing per match esatto)
  '/wp-content',            // WordPress assets (senza trailing)
  '/wp-includes',           // WordPress core (senza trailing)
];

// Parse sitemap.xml
async function parseSitemap(sitemapUrl: string): Promise<string[]> {
  const urls: string[] = [];

  try {
    const response = await fetch(sitemapUrl, {
      headers: {
        'User-Agent': 'EhyBot Crawler/1.0 (https://ehybot.io)',
        'Accept': 'application/xml, text/xml, */*',
      }
    });
    if (!response.ok) {
      console.warn(`Failed to fetch sitemap: ${response.status}`);
      return urls;
    }

    const xml = await response.text();
    const cheerio = await import('cheerio');
    const $ = cheerio.load(xml, { xmlMode: true });

    // Handle sitemap index (multiple sitemaps)
    const sitemapIndexUrls = $('sitemap loc').map((_, el) => $(el).text()).get();

    if (sitemapIndexUrls.length > 0) {
      console.log(`📂 Found sitemap index with ${sitemapIndexUrls.length} sub-sitemaps`);
      // Recursively parse sub-sitemaps
      for (const subSitemapUrl of sitemapIndexUrls.slice(0, 10)) { // Limit sub-sitemaps
        const subUrls = await parseSitemap(subSitemapUrl);
        urls.push(...subUrls);
      }
    }

    // Parse regular sitemap URLs
    $('url loc').each((_, el) => {
      urls.push($(el).text());
    });

  } catch (error: any) {
    console.error(`Error parsing sitemap ${sitemapUrl}:`, error.message);
  }

  return urls;
}

// Try multiple sitemap paths
async function findAndParseSitemap(baseUrl: string, customSitemapUrl?: string): Promise<string[]> {
  // If custom sitemap URL provided, try it first
  if (customSitemapUrl) {
    console.log(`📜 Trying custom sitemap: ${customSitemapUrl}`);
    const urls = await parseSitemap(customSitemapUrl);
    if (urls.length > 0) {
      console.log(`✅ Found ${urls.length} URLs in custom sitemap`);
      return urls;
    }
  }

  // Try common sitemap paths
  for (const path of SITEMAP_PATHS) {
    const sitemapUrl = new URL(path, baseUrl).toString();
    console.log(`📜 Trying sitemap: ${sitemapUrl}`);
    const urls = await parseSitemap(sitemapUrl);
    if (urls.length > 0) {
      console.log(`✅ Found ${urls.length} URLs in ${path}`);
      return urls;
    }
  }

  console.log('⚠️ No sitemap found at common paths');
  return [];
}

// Normalizza dominio per confronto (rimuove www. per confronto)
function normalizeDomain(hostname: string): string {
  return hostname.replace(/^www\./i, '');
}

// Verifica se due URL appartengono allo stesso dominio (ignorando www)
function isSameDomain(url1: string, url2: string): boolean {
  try {
    const u1 = new URL(url1);
    const u2 = new URL(url2);
    return normalizeDomain(u1.hostname) === normalizeDomain(u2.hostname) &&
      u1.protocol === u2.protocol;
  } catch {
    return false;
  }
}

// Filter URLs based on patterns
function filterUrls(
  urls: string[],
  baseUrl: string,
  includePatterns?: string[],
  excludePatterns?: string[],
  useDefaultExcludes: boolean = true
): string[] {
  // Combina exclude patterns: default + custom
  const allExcludePatterns = useDefaultExcludes
    ? [...DEFAULT_EXCLUDE_PATTERNS, ...(excludePatterns || [])]
    : (excludePatterns || []);

  return urls.filter(url => {
    let urlObj: URL;
    // Must be same domain (normalizzato, ignora www)
    try {
      urlObj = new URL(url);
      if (!isSameDomain(url, baseUrl)) {
        return false;
      }

      // Escludi URL non HTML (file statici)
      const path = urlObj.pathname.toLowerCase();
      if (/\.(jpg|jpeg|png|gif|svg|ico|css|js|pdf|zip|rar|mp3|mp4|webp|woff|woff2|ttf|eot)$/i.test(path)) {
        return false;
      }
    } catch {
      return false;
    }

    // Check exclude patterns (default + custom)
    if (allExcludePatterns.length > 0) {
      for (const pattern of allExcludePatterns) {
        // Pattern può essere:
        // - Stringa semplice: match se contenuta nel path
        // - Con *: wildcard (es: '/wp-*')
        // - Con regex: già un pattern regex
        let regex: RegExp;
        if (pattern.startsWith('^') || pattern.includes('\\')) {
          // Sembra già un regex, usalo direttamente
          regex = new RegExp(pattern, 'i');
        } else {
          // Converti wildcard in regex
          const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
          regex = new RegExp(escaped, 'i');
        }

        // Testa sia sull'URL completo che sul pathname
        if (regex.test(url) || regex.test(urlObj.pathname)) {
          return false;
        }
      }
    }

    // Check include patterns (if specified, URL must match at least one)
    if (includePatterns?.length) {
      let matches = false;
      for (const pattern of includePatterns) {
        const regex = new RegExp(pattern.replace(/\*/g, '.*'), 'i');
        if (regex.test(url)) {
          matches = true;
          break;
        }
      }
      if (!matches) return false;
    }

    return true;
  });
}

// Estrai link interni da una pagina HTML
async function extractInternalLinks(html: string, baseUrl: string): Promise<string[]> {
  const cheerio = await import('cheerio');
  const $ = cheerio.load(html);
  const links: Set<string> = new Set();
  const baseOrigin = new URL(baseUrl).origin;

  $('a[href]').each((_, el) => {
    const href = $(el).attr('href');
    if (!href) return;

    // Skip link vuoti, javascript:, mailto:, tel:, etc.
    if (href.trim() === '' ||
      href.startsWith('javascript:') ||
      href.startsWith('mailto:') ||
      href.startsWith('tel:') ||
      href.startsWith('#')) {
      return;
    }

    try {
      // Risolvi URL relativi
      const absoluteUrl = new URL(href, baseUrl).toString();
      const urlObj = new URL(absoluteUrl);

      // Solo stesso dominio
      if (urlObj.origin !== baseOrigin) return;

      // Rimuovi hash e query string per deduplicazione
      urlObj.hash = '';
      urlObj.search = ''; // Rimuovi query string per evitare duplicati

      const cleanUrl = urlObj.toString();

      // Skip se contiene pattern esclusi di default
      const shouldExclude = DEFAULT_EXCLUDE_PATTERNS.some(pattern => {
        const path = urlObj.pathname.toLowerCase();
        return path.includes(pattern.toLowerCase());
      });

      if (!shouldExclude) {
        links.add(cleanUrl);
      }
    } catch {
      // URL invalido, skip
    }
  });

  return Array.from(links);
}

// Crawl ricorsivo dei link interni (BFS)
async function discoverLinksFromHomepage(
  startUrl: string,
  maxPages: number,
  includePatterns?: string[],
  excludePatterns?: string[]
): Promise<string[]> {
  const discovered: Set<string> = new Set([startUrl]);
  const toVisit: string[] = [startUrl];
  const visited: Set<string> = new Set();

  console.log(`🔍 Discovering links from ${startUrl} (max ${maxPages} pages)...`);

  // Combina exclude patterns: default + custom
  const allExcludePatterns = [
    ...DEFAULT_EXCLUDE_PATTERNS,
    ...(excludePatterns || [])
  ];

  let pagesFound = 0;
  let errorsCount = 0;

  // BFS con limite
  while (toVisit.length > 0 && discovered.size < maxPages) {
    const currentUrl = toVisit.shift()!;
    if (visited.has(currentUrl)) continue;
    visited.add(currentUrl);

    try {
      const response = await fetch(currentUrl, {
        headers: {
          'User-Agent': 'EhyBot Crawler/1.0 (https://ehybot.io)',
          'Accept': 'text/html,application/xhtml+xml',
        },
        signal: AbortSignal.timeout(10000) // 10s timeout
      });

      if (!response.ok) {
        errorsCount++;
        continue;
      }

      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('text/html')) {
        continue;
      }

      const html = await response.text();

      // Skip pagine troppo piccole (probabilmente redirect o errori)
      if (html.length < 500) {
        continue;
      }

      const links = await extractInternalLinks(html, currentUrl);
      pagesFound++;

      // Log progress ogni 10 pagine
      if (pagesFound % 10 === 0) {
        console.log(`  📄 Found ${pagesFound} pages, ${discovered.size} unique URLs, ${toVisit.length} in queue`);
      }

      // Filtra e aggiungi nuovi link
      for (const link of links) {
        if (!discovered.has(link) && discovered.size < maxPages) {
          // Applica filtri custom se specificati
          const filtered = filterUrls([link], startUrl, includePatterns, allExcludePatterns);
          if (filtered.length > 0) {
            discovered.add(link);
            toVisit.push(link);
          }
        }
      }

      // Rate limiting leggero durante discovery (evita sovraccarico)
      await new Promise(resolve => setTimeout(resolve, 300));
    } catch (error: any) {
      errorsCount++;
      if (errorsCount <= 5) { // Log solo i primi 5 errori
        console.warn(`⚠️ Error discovering ${currentUrl}:`, error.message);
      }
    }
  }

  console.log(`✅ Discovery complete: ${discovered.size} unique URLs found from ${pagesFound} pages crawled (${errorsCount} errors)`);
  return Array.from(discovered);
}

// ========== CRUD Operations ==========

export async function getCrawlerConfig(botId: string): Promise<CrawlerConfig | null> {
  const result = await db.query(
    'SELECT * FROM crawler_configs WHERE bot_id = $1',
    [botId]
  );
  return result.rows[0] || null;
}

// Interrompi crawling in corso
export async function stopCrawl(botId: string): Promise<void> {
  await db.query(
    `UPDATE crawler_configs 
     SET crawl_status = NULL, crawl_progress = NULL, crawl_total = NULL
     WHERE bot_id = $1`,
    [botId]
  );
  console.log(`🛑 Crawl stopped for bot ${botId}`);
}

export async function upsertCrawlerConfig(
  botId: string,
  config: Partial<CrawlerConfig>
): Promise<CrawlerConfig> {
  const { site_url, sitemap_url, crawl_frequency, max_pages, include_patterns, exclude_patterns, is_active } = config;

  const result = await db.query(`
    INSERT INTO crawler_configs (id, bot_id, site_url, sitemap_url, crawl_frequency, max_pages, include_patterns, exclude_patterns, is_active)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    ON CONFLICT (bot_id) DO UPDATE SET
      site_url = COALESCE(EXCLUDED.site_url, crawler_configs.site_url),
      sitemap_url = COALESCE(EXCLUDED.sitemap_url, crawler_configs.sitemap_url),
      crawl_frequency = COALESCE(EXCLUDED.crawl_frequency, crawler_configs.crawl_frequency),
      max_pages = COALESCE(EXCLUDED.max_pages, crawler_configs.max_pages),
      include_patterns = COALESCE(EXCLUDED.include_patterns, crawler_configs.include_patterns),
      exclude_patterns = COALESCE(EXCLUDED.exclude_patterns, crawler_configs.exclude_patterns),
      is_active = COALESCE(EXCLUDED.is_active, crawler_configs.is_active),
      updated_at = NOW()
    RETURNING *
  `, [
    uuidv4(),
    botId,
    site_url,
    sitemap_url,
    crawl_frequency || 'daily',
    max_pages || 500,
    include_patterns || [],
    exclude_patterns || [],
    is_active !== false
  ]);

  return result.rows[0];
}

export async function getCrawledPages(botId: string): Promise<CrawledPage[]> {
  const result = await db.query(
    'SELECT * FROM crawled_pages WHERE bot_id = $1 ORDER BY crawled_at DESC',
    [botId]
  );
  return result.rows;
}

export async function getCrawlerStats(botId: string): Promise<{
  total_pages: number;
  indexed_pages: number;
  error_pages: number;
  last_crawl: Date | null;
  crawl_progress?: number;
  crawl_total?: number;
  crawl_status?: string;
}> {
  const result = await db.query(`
    SELECT 
      COUNT(*) as total_pages,
      COUNT(*) FILTER (WHERE status = 'indexed') as indexed_pages,
      COUNT(*) FILTER (WHERE status = 'error') as error_pages,
      MAX(crawled_at) as last_crawl
    FROM crawled_pages WHERE bot_id = $1
  `, [botId]);

  // Ottieni anche lo stato del crawling in corso
  const configResult = await db.query(
    `SELECT crawl_progress, crawl_total, crawl_status 
     FROM crawler_configs WHERE bot_id = $1`,
    [botId]
  );

  const config = configResult.rows[0];

  return {
    total_pages: parseInt(result.rows[0].total_pages) || 0,
    indexed_pages: parseInt(result.rows[0].indexed_pages) || 0,
    error_pages: parseInt(result.rows[0].error_pages) || 0,
    last_crawl: result.rows[0].last_crawl,
    crawl_progress: config?.crawl_progress || null,
    crawl_total: config?.crawl_total || null,
    crawl_status: config?.crawl_status || null
  };
}

// ========== Crawling Logic ==========

export async function startCrawl(botId: string): Promise<{
  status: string;
  message: string;
  pagesFound?: number;
}> {
  console.log(`🕷️ Starting crawl for bot ${botId}`);

  const config = await getCrawlerConfig(botId);
  if (!config) {
    throw new Error('Crawler not configured for this bot');
  }

  // Se c'è un crawling in corso, resettalo prima di iniziare uno nuovo
  if (config.crawl_status === 'running') {
    console.log(`⚠️ Found running crawl for bot ${botId}, resetting before starting new one...`);
    await stopCrawl(botId);
  }

  if (!config.is_active) {
    throw new Error('Crawler is disabled for this bot');
  }

  // Try to find sitemap at common paths
  let urls = await findAndParseSitemap(config.site_url, config.sitemap_url || undefined);

  // Normalizza le URL dalla sitemap per usare il dominio configurato (www vs non-www)
  if (urls.length > 0) {
    const baseUrlObj = new URL(config.site_url);
    const baseHostname = baseUrlObj.hostname;

    urls = urls.map(url => {
      try {
        const urlObj = new URL(url);
        // Se il dominio normalizzato è lo stesso, usa il dominio configurato
        if (normalizeDomain(urlObj.hostname) === normalizeDomain(baseHostname)) {
          urlObj.hostname = baseHostname;
          return urlObj.toString();
        }
        return url;
      } catch {
        return url;
      }
    });
  }

  // If no sitemap, discover links from homepage
  if (urls.length === 0) {
    console.log('⚠️ No sitemap found, discovering links from homepage...');
    console.log('📝 Using link discovery (BFS) - this may take a while for large sites');

    // Per discovery, usa un limite più alto per trovare più pagine
    // ma poi limita a max_pages per il crawl effettivo
    const discoveryLimit = Math.min(config.max_pages * 2, 200); // Max 200 per discovery

    urls = await discoverLinksFromHomepage(
      config.site_url,
      discoveryLimit,
      config.include_patterns,
      config.exclude_patterns
    );

    console.log(`📊 Discovery found ${urls.length} URLs, will crawl up to ${config.max_pages}`);
  } else {
    // Filter sitemap URLs
    // NOTA: per sitemap NON usiamo default excludes perché la sitemap dovrebbe già contenere solo URL validi
    // Usiamo solo gli exclude patterns custom se specificati dall'utente
    console.log(`📜 Found ${urls.length} URLs in sitemap`);
    urls = filterUrls(urls, config.site_url, config.include_patterns, config.exclude_patterns, false);
    console.log(`📊 After filtering: ${urls.length} URLs`);

    // Se dopo il filtro rimangono 0 URL, potrebbe essere un problema con i pattern custom
    // Log di debug
    if (urls.length === 0 && urls.length < 100) {
      console.warn(`⚠️ All URLs filtered out! Check exclude_patterns if configured.`);
      console.warn(`   Sample URLs from sitemap (first 3):`,
        (await findAndParseSitemap(config.site_url, config.sitemap_url || undefined)).slice(0, 3));
    }
  }

  // Limit to max_pages
  urls = urls.slice(0, config.max_pages);
  console.log(`🎯 Will crawl ${urls.length} pages`);

  console.log(`📄 Found ${urls.length} pages to crawl`);

  // Inizializza progresso prima di avviare
  await db.query(
    `UPDATE crawler_configs 
     SET crawl_status = 'running', crawl_progress = 0, crawl_total = $1
     WHERE bot_id = $2`,
    [urls.length, botId]
  );

  // Start async crawling (non-blocking)
  crawlPages(botId, urls).catch(async (err) => {
    console.error(`❌ Fatal crawl error for bot ${botId}:`, err);
    // Marca come errore in caso di crash
    await db.query(
      `UPDATE crawler_configs 
       SET crawl_status = 'error', crawl_progress = NULL, crawl_total = NULL
       WHERE bot_id = $1`,
      [botId]
    );
  });

  return {
    status: 'started',
    message: `Crawling ${urls.length} pages...`,
    pagesFound: urls.length
  };
}

// Crawling parallelo con limite di concorrenza
async function crawlPages(botId: string, urls: string[]): Promise<void> {
  console.log(`🔄 Crawling ${urls.length} pages for bot ${botId} (parallel mode)`);

  // Initialize ChromaDB collection
  await initializeBotCollection(botId);

  // Limite di concorrenza: 5 pagine simultanee (bilanciato tra velocità e carico server)
  const CONCURRENCY_LIMIT = 5;
  let successCount = 0;
  let errorCount = 0;
  let completedCount = 0;

  // Funzione per verificare se il crawling è stato interrotto
  const isCrawlStopped = async (): Promise<boolean> => {
    const result = await db.query(
      'SELECT crawl_status FROM crawler_configs WHERE bot_id = $1',
      [botId]
    );
    const status = result.rows[0]?.crawl_status;
    return status !== 'running';
  };

  // Funzione per processare una pagina e aggiornare progresso
  const processPage = async (url: string, index: number): Promise<void> => {
    // Controlla se il crawling è stato interrotto
    if (await isCrawlStopped()) {
      console.log(`🛑 Crawling stopped for bot ${botId}, aborting...`);
      return;
    }

    try {
      await crawlSinglePage(botId, url);
      successCount++;
      completedCount++;
      console.log(`✅ [${completedCount}/${urls.length}] Crawled: ${url}`);
    } catch (error: any) {
      errorCount++;
      completedCount++;
      console.error(`❌ Error crawling ${url}:`, error.message);
    } finally {
      // Aggiorna progresso nel DB (con debounce per non sovraccaricare DB)
      if (completedCount % 5 === 0 || completedCount === urls.length) {
        // Verifica ancora se è stato interrotto prima di aggiornare
        if (!(await isCrawlStopped())) {
          await db.query(
            `UPDATE crawler_configs 
             SET crawl_progress = $1
             WHERE bot_id = $2`,
            [completedCount, botId]
          );
        }
      }
    }
  };

  // Processa pagine in batch paralleli
  for (let i = 0; i < urls.length; i += CONCURRENCY_LIMIT) {
    // Controlla se il crawling è stato interrotto prima di processare il prossimo batch
    if (await isCrawlStopped()) {
      console.log(`🛑 Crawling stopped for bot ${botId}, aborting batch processing...`);
      break;
    }

    const batch = urls.slice(i, i + CONCURRENCY_LIMIT);

    // Processa batch in parallelo
    await Promise.all(batch.map((url, batchIndex) =>
      processPage(url, i + batchIndex)
    ));

    // Piccolo delay tra batch per non sovraccaricare il server target
    if (i + CONCURRENCY_LIMIT < urls.length) {
      await new Promise(resolve => setTimeout(resolve, 200)); // 200ms tra batch
    }
  }

  // Verifica se è stato interrotto prima di marcare come completato
  const wasStopped = await isCrawlStopped();

  if (wasStopped) {
    console.log(`🛑 Crawl stopped for bot ${botId}: ${successCount} success, ${errorCount} errors`);
    // Non aggiornare lo stato, è già stato resettato da stopCrawl
  } else {
    console.log(`🏁 Crawl complete for bot ${botId}: ${successCount} success, ${errorCount} errors`);
    await db.query(
      `UPDATE crawler_configs 
       SET crawl_status = 'completed', crawl_progress = $1, last_crawl_at = NOW()
       WHERE bot_id = $2`,
      [successCount, botId]
    );
  }

  console.log(`🏁 Crawl complete for bot ${botId}: ${successCount} success, ${errorCount} errors`);
}

async function crawlSinglePage(botId: string, url: string, retryAfterReset = true): Promise<void> {
  // Fetch page con timeout
  const response = await fetch(url, {
    headers: {
      'User-Agent': 'EhyBot Crawler/1.0 (https://ehybot.io)',
      'Accept': 'text/html,application/xhtml+xml',
    },
    signal: AbortSignal.timeout(15000) // 15s timeout
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  // Verifica content-type
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
    throw new Error(`Invalid content-type: ${contentType}`);
  }

  const html = await response.text();

  // Skip pagine troppo piccole (probabilmente redirect o errori)
  if (html.length < 100) {
    throw new Error('Page content too short');
  }

  const parsed = await parsePage(html, url);

  // Skip pagine senza contenuto significativo
  if (parsed.content.length < 50) {
    console.log(`⏭️ Skipping ${url} (no significant content)`);
    return;
  }

  // Check if content changed
  const contentHash = hashContent(parsed.content);
  const existing = await db.query(
    'SELECT id, content_hash FROM crawled_pages WHERE bot_id = $1 AND url = $2',
    [botId, url]
  );

  if (existing.rows[0]?.content_hash === contentHash) {
    // Content unchanged, skip re-indexing
    console.log(`⏭️ Skipping ${url} (unchanged)`);
    return;
  }

  const pageId = existing.rows[0]?.id || uuidv4();

  // Delete old chunks if page existed
  if (existing.rows[0]?.id) {
    await deleteDocumentChunks(botId, pageId);
  }

  // Chunk and index content
  const chunks = chunkText(parsed.content);

  // Prepare chunks with metadata
  const chunksWithMeta = chunks.map((text, index) => ({
    text,
    metadata: {
      url,
      title: parsed.title,
      chunk_index: index,
      source: 'crawler'
    }
  }));

  // Add to ChromaDB (with auto-recovery for dimension mismatch)
  let embeddingsSuccess = false;
  try {
    await addDocumentChunks(botId, pageId, chunksWithMeta);
    embeddingsSuccess = true;
  } catch (error: any) {
    // Auto-recovery: reset collection if embedding dimensions don't match
    if (error.message?.includes('dimension') && retryAfterReset) {
      console.log('⚠️ Embedding dimension mismatch - resetting collection and retrying...');
      const { resetBotCollection } = await import('./embeddings.js');
      await resetBotCollection(botId);
      try {
        await addDocumentChunks(botId, pageId, chunksWithMeta);
        embeddingsSuccess = true;
      } catch (retryError) {
        console.warn(`⚠️ Embeddings failed after reset for ${url}`);
      }
    } else if (!error.message?.includes('connect')) {
      // Non loggare errori di connessione ripetuti
      console.warn(`⚠️ Embeddings failed for ${url}:`, error.message);
    }
  }

  // Upsert in database
  await db.query(`
    INSERT INTO crawled_pages (id, bot_id, url, title, content_text, structured_data, meta_data, images, content_hash, status, has_embeddings, chunk_count, crawled_at, indexed_at)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'indexed', $10, $11, NOW(), NOW())
    ON CONFLICT (bot_id, url) DO UPDATE SET
      title = EXCLUDED.title,
      content_text = EXCLUDED.content_text,
      structured_data = EXCLUDED.structured_data,
      meta_data = EXCLUDED.meta_data,
      images = EXCLUDED.images,
      content_hash = EXCLUDED.content_hash,
      status = 'indexed',
      has_embeddings = EXCLUDED.has_embeddings,
      chunk_count = EXCLUDED.chunk_count,
      crawled_at = NOW(),
      indexed_at = NOW(),
      error_message = NULL
  `, [
    pageId,
    botId,
    url,
    parsed.title,
    parsed.content.substring(0, 50000), // Limit stored content
    JSON.stringify(parsed.structuredData),
    JSON.stringify(parsed.meta),
    JSON.stringify(parsed.images || []), // Store images as JSON array
    contentHash,
    embeddingsSuccess,
    chunks.length
  ]);
}

export async function deleteCrawledPage(botId: string, pageId: string): Promise<void> {
  // Delete from ChromaDB
  await deleteDocumentChunks(botId, pageId);

  // Delete from database
  await db.query(
    'DELETE FROM crawled_pages WHERE id = $1 AND bot_id = $2',
    [pageId, botId]
  );
}

export async function clearAllCrawledPages(botId: string): Promise<void> {
  // Get all page IDs
  const pages = await db.query(
    'SELECT id FROM crawled_pages WHERE bot_id = $1',
    [botId]
  );

  // Delete all from ChromaDB (tentativo per singola pagina)
  for (const page of pages.rows) {
    try {
      await deleteDocumentChunks(botId, page.id);
    } catch (error) {
      // Continua anche se fallisce
      console.warn(`⚠️ Could not delete chunks for page ${page.id}`);
    }
  }

  // Delete from database
  await db.query('DELETE FROM crawled_pages WHERE bot_id = $1', [botId]);

  // Reset completo della collection per eliminare chunks residui
  // (alcuni potrebbero avere metadata diversi o essere stati creati con ID diversi)
  const { resetBotCollection } = await import('./embeddings.js');
  try {
    await resetBotCollection(botId);
    console.log(`🗑️ Reset ChromaDB collection to remove any residual chunks`);
  } catch (error: any) {
    console.warn(`⚠️ Could not reset ChromaDB collection:`, error.message);
  }

  console.log(`🧹 Cleared all crawled pages for bot ${botId}`);
}

