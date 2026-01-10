import React, { useState, useEffect, useCallback } from 'react';
import { Document, DocStatus } from '../types';
import { Upload, FileText, RefreshCw, CheckCircle, AlertCircle, Clock, Globe, Play, Trash2, Settings, ExternalLink, Square } from 'lucide-react';
import { 
  uploadDocument, 
  getDocuments, 
  deleteDocument as deleteDoc,
  getCrawlerConfig,
  updateCrawlerConfig,
  startCrawl,
  stopCrawl,
  getCrawledPages,
  clearAllCrawledPages,
  CrawlerConfig,
  CrawlerStats,
  CrawledPage
} from '../services/api';

interface KnowledgeBaseProps {
  documents: Document[];
  setDocuments: React.Dispatch<React.SetStateAction<Document[]>>;
  botId: string;
}

// Normalizza URL: aggiunge https:// se manca e gestisce www
function normalizeUrl(input: string): string {
  if (!input || input.trim() === '') return input;
  
  let url = input.trim();
  
  // Rimuovi spazi
  url = url.replace(/\s+/g, '');
  
  // Se non inizia con http:// o https://, aggiungi https://
  if (!/^https?:\/\//i.test(url)) {
    url = 'https://' + url;
  }
  
  // Se l'utente ha digitato solo il dominio senza www, lascialo così
  // (non forziamo www perché alcuni siti non lo usano)
  
  // Valida che sia un URL valido
  try {
    new URL(url);
    return url;
  } catch {
    // Se non è un URL valido, ritorna l'input originale
    // (potrebbe essere ancora in fase di digitazione)
    return input;
  }
}

const KnowledgeBase: React.FC<KnowledgeBaseProps> = ({ documents, setDocuments, botId }) => {
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState('');
  
  // Crawler state
  const [crawlerConfig, setCrawlerConfig] = useState<CrawlerConfig | null>(null);
  const [crawlerStats, setCrawlerStats] = useState<CrawlerStats | null>(null);
  const [crawledPages, setCrawledPages] = useState<CrawledPage[]>([]);
  const [isCrawling, setIsCrawling] = useState(false);
  const [showCrawlerSettings, setShowCrawlerSettings] = useState(false);
  const [crawlerForm, setCrawlerForm] = useState({
    site_url: '',
    sitemap_url: '',
    crawl_frequency: 'daily' as const,
    max_pages: 500,
    is_active: true
  });

  const loadDocuments = useCallback(async () => {
    try {
      const data = await getDocuments(botId);
      if (data.documents) {
        const convertedDocs: Document[] = data.documents.map((doc: any) => ({
          id: doc.id,
          name: doc.name,
          type: doc.type as any,
          content: doc.content_text || '',
          status: doc.status as DocStatus,
          tokenCount: doc.token_count || 0,
          uploadedAt: doc.uploaded_at?.split('T')[0] || new Date().toISOString().split('T')[0],
        }));
        setDocuments(convertedDocs);
      }
    } catch (err: any) {
      setError(err.message || 'Errore nel caricamento dei documenti');
    }
  }, [botId, setDocuments]);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  // Load crawler config
  const loadCrawlerData = useCallback(async () => {
    try {
      const { config, stats } = await getCrawlerConfig(botId);
      setCrawlerConfig(config);
      setCrawlerStats(stats);
      if (config) {
        setCrawlerForm({
          site_url: config.site_url || '',
          sitemap_url: config.sitemap_url || '',
          crawl_frequency: config.crawl_frequency || 'daily',
          max_pages: config.max_pages || 500,
          is_active: config.is_active !== false
        });
      }
      
      // Load crawled pages
      const { pages } = await getCrawledPages(botId);
      setCrawledPages(pages);
    } catch (err) {
      // Crawler not configured yet - that's okay
      console.log('Crawler not configured yet');
    }
  }, [botId]);

  useEffect(() => {
    loadCrawlerData();
  }, [loadCrawlerData]);

  const handleSaveCrawlerConfig = async () => {
    try {
      const { config } = await updateCrawlerConfig(botId, crawlerForm);
      setCrawlerConfig(config);
      setShowCrawlerSettings(false);
      setError('');
    } catch (err: any) {
      setError(err.message || 'Errore nel salvataggio configurazione crawler');
    }
  };

  const handleStartCrawl = async () => {
    setIsCrawling(true);
    setError('');
    try {
      const result = await startCrawl(botId);
      // Non mostrare alert, la barra di progresso mostrerà lo stato
      // Poll per aggiornamenti progresso
      startCrawlProgressPolling();
    } catch (err: any) {
      setError(err.message || 'Errore durante il crawling');
      setIsCrawling(false);
    }
  };

  const handleStopCrawl = async () => {
    if (!confirm('Sei sicuro di voler interrompere il crawling in corso?')) return;
    
    try {
      await stopCrawl(botId);
      setIsCrawling(false);
      setError('');
      // Ricarica dati per aggiornare lo stato
      await loadCrawlerData();
    } catch (err: any) {
      setError(err.message || 'Errore durante l\'interruzione del crawling');
    }
  };

  // Polling per aggiornare progresso durante crawling
  const startCrawlProgressPolling = () => {
    const pollInterval = setInterval(async () => {
      try {
        const { stats } = await getCrawlerConfig(botId);
        setCrawlerStats(stats);
        
        // Se il crawling è completato o in errore, ferma il polling
        if ((stats as any).crawl_status === 'completed' || (stats as any).crawl_status === 'error' || !(stats as any).crawl_status) {
          clearInterval(pollInterval);
          setIsCrawling(false);
          await loadCrawlerData(); // Ricarica dati finali
        }
      } catch (err) {
        console.error('Error polling crawl progress:', err);
        clearInterval(pollInterval);
        setIsCrawling(false);
      }
    }, 2000); // Poll ogni 2 secondi
    
    // Timeout di sicurezza: ferma dopo 30 minuti
    setTimeout(() => {
      clearInterval(pollInterval);
      setIsCrawling(false);
    }, 30 * 60 * 1000);
  };

  const handleClearCrawledPages = async () => {
    if (!confirm('Sei sicuro di voler eliminare tutte le pagine crawlate? Questa azione è irreversibile.')) return;
    try {
      await clearAllCrawledPages(botId);
      setCrawledPages([]);
      await loadCrawlerData();
    } catch (err: any) {
      setError(err.message || 'Errore durante l\'eliminazione');
    }
  };

  // Polling automatico per documenti in processing
  useEffect(() => {
    const hasProcessingDocs = documents.some(
      doc => doc.status === DocStatus.PROCESSING || doc.status === DocStatus.PENDING
    );

    if (!hasProcessingDocs) return;

    // Poll ogni 2 secondi se ci sono documenti in processing
    const interval = setInterval(() => {
      loadDocuments();
    }, 2000);

    return () => clearInterval(interval);
  }, [documents, loadDocuments]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setIsUploading(true);
      setError('');

      try {
        await uploadDocument(botId, file);
        // Reload documents
        await loadDocuments();
      } catch (err: any) {
        setError(err.message || 'Errore durante l\'upload');
      } finally {
        setIsUploading(false);
      }
    }
  };

  const handleDelete = async (docId: string) => {
    if (!confirm('Sei sicuro di voler eliminare questo documento?')) return;
    
    try {
      await deleteDoc(docId);
      await loadDocuments();
    } catch (err: any) {
      setError(err.message || 'Errore durante l\'eliminazione');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Knowledge Base</h1>
        <p className="text-slate-500">Carica documenti per addestrare il chatbot. Formati: PDF, TXT, MD, JSON.</p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Upload Area */}
      <div className="bg-white p-8 rounded-xl border border-dashed border-slate-300 flex flex-col items-center justify-center text-center hover:bg-slate-50 transition-colors relative">
        <div className="w-16 h-16 bg-blue-50 rounded-full flex items-center justify-center mb-4">
          <Upload className={`text-blue-600 ${isUploading ? 'animate-bounce' : ''}`} size={28} />
        </div>
        <h3 className="text-lg font-medium text-slate-900">
          {isUploading ? 'Processing Document...' : 'Click to upload or drag and drop'}
        </h3>
        <p className="text-slate-400 mt-1 text-sm">PDF, TXT, MD, JSON (max 10MB)</p>
        <input 
          type="file" 
          accept=".txt,.md,.json,.pdf"
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          onChange={handleFileUpload}
          disabled={isUploading}
        />
      </div>

      {/* Document List */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 bg-slate-50 flex justify-between items-center">
          <h3 className="font-semibold text-slate-800">Uploaded Documents ({documents.length})</h3>
          <button 
            onClick={loadDocuments}
            className="text-slate-500 hover:text-blue-600 p-1 hover:bg-slate-200 rounded transition-colors"
            title="Ricarica documenti"
          >
            <RefreshCw size={18} />
          </button>
        </div>
        <table className="w-full">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500 font-medium">
            <tr>
              <th className="px-6 py-3 text-left tracking-wider">Name</th>
              <th className="px-6 py-3 text-left tracking-wider">Date</th>
              <th className="px-6 py-3 text-left tracking-wider">Tokens</th>
              <th className="px-6 py-3 text-left tracking-wider">Status</th>
              <th className="px-6 py-3 text-right tracking-wider">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {documents.map((doc) => (
              <tr key={doc.id} className="hover:bg-slate-50">
                <td className="px-6 py-4 whitespace-nowrap">
                  <div className="flex items-center gap-3">
                    <FileText size={18} className="text-slate-400" />
                    <span className="text-sm font-medium text-slate-700">{doc.name}</span>
                  </div>
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500">
                  {doc.uploadedAt}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500">
                  {doc.tokenCount > 0 ? doc.tokenCount.toLocaleString() : '-'}
                </td>
                <td className="px-6 py-4 whitespace-nowrap">
                  {doc.status === DocStatus.INDEXED && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
                      <CheckCircle size={12} /> Indexed
                    </span>
                  )}
                  {doc.status === DocStatus.PROCESSING && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                      <RefreshCw size={12} className="animate-spin" /> Processing
                    </span>
                  )}
                  {doc.status === DocStatus.PENDING && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-800">
                      <Clock size={12} /> Pending
                    </span>
                  )}
                  {doc.status === DocStatus.ERROR && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-red-100 text-red-800">
                      <AlertCircle size={12} /> Error
                    </span>
                  )}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                  <button 
                    onClick={() => handleDelete(doc.id)}
                    className="text-red-600 hover:text-red-900"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
            {documents.length === 0 && (
              <tr>
                <td colSpan={5} className="px-6 py-12 text-center text-slate-400">
                  No documents uploaded yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Website Crawler Section */}
      <div className="mt-8 pt-8 border-t border-slate-200">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <Globe size={24} className="text-blue-600" />
              Website Crawler
            </h2>
            <p className="text-slate-500 text-sm mt-1">
              Indicizza automaticamente il contenuto del tuo sito web. Perfetto per e-commerce e cataloghi prodotti.
            </p>
          </div>
          <button
            onClick={() => setShowCrawlerSettings(!showCrawlerSettings)}
            className="flex items-center gap-2 px-4 py-2 text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
          >
            <Settings size={18} />
            Configura
          </button>
        </div>

        {/* Crawler Settings Panel */}
        {showCrawlerSettings && (
          <div className="bg-white rounded-xl border border-slate-200 p-6 mb-6">
            <h3 className="font-semibold text-slate-800 mb-4">Configurazione Crawler</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">URL Sito Web *</label>
                <input
                  type="text"
                  value={crawlerForm.site_url}
                  onChange={(e) => {
                    const normalized = normalizeUrl(e.target.value);
                    setCrawlerForm({ ...crawlerForm, site_url: normalized });
                  }}
                  onBlur={(e) => {
                    // Quando perde il focus, normalizza definitivamente
                    const normalized = normalizeUrl(e.target.value);
                    if (normalized !== e.target.value) {
                      setCrawlerForm({ ...crawlerForm, site_url: normalized });
                    }
                  }}
                  placeholder="www.tuosito.com o https://www.tuosito.com"
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
                <p className="text-xs text-slate-500 mt-1">Aggiungeremo automaticamente https:// se manca</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">URL Sitemap (opzionale)</label>
                <input
                  type="text"
                  value={crawlerForm.sitemap_url}
                  onChange={(e) => {
                    const normalized = normalizeUrl(e.target.value);
                    setCrawlerForm({ ...crawlerForm, sitemap_url: normalized });
                  }}
                  onBlur={(e) => {
                    // Quando perde il focus, normalizza definitivamente
                    const normalized = normalizeUrl(e.target.value);
                    if (normalized !== e.target.value) {
                      setCrawlerForm({ ...crawlerForm, sitemap_url: normalized });
                    }
                  }}
                  placeholder="www.tuosito.com/sitemap.xml o https://www.tuosito.com/sitemap.xml"
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
                <p className="text-xs text-slate-500 mt-1">Aggiungeremo automaticamente https:// se manca</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Frequenza Crawling</label>
                <select
                  value={crawlerForm.crawl_frequency}
                  onChange={(e) => setCrawlerForm({ ...crawlerForm, crawl_frequency: e.target.value as any })}
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="manual">Manuale</option>
                  <option value="daily">Giornaliero</option>
                  <option value="weekly">Settimanale</option>
                  <option value="hourly">Ogni ora</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Max Pagine</label>
                <input
                  type="number"
                  value={crawlerForm.max_pages}
                  onChange={(e) => setCrawlerForm({ ...crawlerForm, max_pages: parseInt(e.target.value) || 500 })}
                  min={1}
                  max={10000}
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              <div className="md:col-span-2 flex items-center gap-2">
                <input
                  type="checkbox"
                  id="crawler-active"
                  checked={crawlerForm.is_active}
                  onChange={(e) => setCrawlerForm({ ...crawlerForm, is_active: e.target.checked })}
                  className="w-4 h-4 text-blue-600 border-slate-300 rounded focus:ring-blue-500"
                />
                <label htmlFor="crawler-active" className="text-sm text-slate-700">Crawler attivo</label>
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => setShowCrawlerSettings(false)}
                className="px-4 py-2 text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
              >
                Annulla
              </button>
              <button
                onClick={handleSaveCrawlerConfig}
                className="px-4 py-2 text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
              >
                Salva Configurazione
              </button>
            </div>
          </div>
        )}

        {/* Crawler Stats & Actions */}
        {crawlerConfig && (
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-6">
                <div>
                  <span className="text-xs text-slate-500 uppercase tracking-wider">Sito</span>
                  <p className="font-medium text-slate-800 flex items-center gap-1">
                    {crawlerConfig.site_url}
                    <a href={crawlerConfig.site_url} target="_blank" rel="noopener noreferrer" className="text-blue-600">
                      <ExternalLink size={14} />
                    </a>
                  </p>
                </div>
                {crawlerStats && (
                  <>
                    <div>
                      <span className="text-xs text-slate-500 uppercase tracking-wider">Pagine Indicizzate</span>
                      <p className="font-medium text-green-600">{crawlerStats.indexed_pages} / {crawlerStats.total_pages}</p>
                    </div>
                    {crawlerStats.error_pages > 0 && (
                      <div>
                        <span className="text-xs text-slate-500 uppercase tracking-wider">Errori</span>
                        <p className="font-medium text-red-600">{crawlerStats.error_pages}</p>
                      </div>
                    )}
                    {crawlerStats.last_crawl && (
                      <div>
                        <span className="text-xs text-slate-500 uppercase tracking-wider">Ultimo Crawl</span>
                        <p className="font-medium text-slate-700">
                          {new Date(crawlerStats.last_crawl).toLocaleString('it-IT')}
                        </p>
                      </div>
                    )}
                  </>
                )}
              </div>
              <div className="flex items-center gap-2">
                {((crawlerStats as any)?.crawl_status === 'running' || isCrawling) ? (
                  <button
                    onClick={handleStopCrawl}
                    className="flex items-center gap-2 px-4 py-2 text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors"
                  >
                    <Square size={18} />
                    Interrompi Crawling
                  </button>
                ) : (
                  <>
                    <button
                      onClick={handleStartCrawl}
                      disabled={isCrawling || ((crawlerStats as any)?.crawl_status === 'running')}
                      className="flex items-center gap-2 px-4 py-2 text-white bg-green-600 rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Play size={18} />
                      Avvia Crawl
                    </button>
                    {crawledPages.length > 0 && (
                      <button
                        onClick={handleClearCrawledPages}
                        disabled={isCrawling || ((crawlerStats as any)?.crawl_status === 'running')}
                        className="flex items-center gap-2 px-4 py-2 text-red-600 bg-red-50 rounded-lg hover:bg-red-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <Trash2 size={18} />
                        Svuota
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Progress Bar durante crawling */}
            {((crawlerStats as any)?.crawl_status === 'running' || isCrawling) && (crawlerStats as any)?.crawl_total && (
              <div className="px-6 py-4 bg-blue-50 border-b border-blue-100">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-blue-900">
                    Crawling in corso...
                  </span>
                  <span className="text-sm text-blue-700">
                    {(crawlerStats as any).crawl_progress || 0} / {(crawlerStats as any).crawl_total} pagine
                  </span>
                </div>
                <div className="w-full bg-blue-200 rounded-full h-2.5 overflow-hidden">
                  <div 
                    className="bg-blue-600 h-2.5 rounded-full transition-all duration-300 ease-out"
                    style={{ 
                      width: `${Math.min(100, (((crawlerStats as any).crawl_progress || 0) / (crawlerStats as any).crawl_total) * 100)}%` 
                    }}
                  />
                </div>
                <p className="text-xs text-blue-600 mt-2">
                  Il bot sta analizzando il sito web. Questo processo può richiedere alcuni minuti...
                </p>
              </div>
            )}

            {/* Crawled Pages Table */}
            {crawledPages.length > 0 && (
              <div className="max-h-96 overflow-y-auto">
                <table className="w-full">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500 font-medium sticky top-0">
                    <tr>
                      <th className="px-6 py-3 text-left tracking-wider">URL</th>
                      <th className="px-6 py-3 text-left tracking-wider">Titolo</th>
                      <th className="px-6 py-3 text-left tracking-wider">Chunks</th>
                      <th className="px-6 py-3 text-left tracking-wider">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {crawledPages.slice(0, 50).map((page) => (
                      <tr key={page.id} className="hover:bg-slate-50">
                        <td className="px-6 py-3 whitespace-nowrap">
                          <a 
                            href={page.url} 
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="text-sm text-blue-600 hover:underline max-w-xs truncate block"
                            title={page.url}
                          >
                            {page.url.replace(/^https?:\/\/[^/]+/, '')}
                          </a>
                        </td>
                        <td className="px-6 py-3 whitespace-nowrap">
                          <span className="text-sm text-slate-700 max-w-xs truncate block" title={page.title}>
                            {page.title || '-'}
                          </span>
                        </td>
                        <td className="px-6 py-3 whitespace-nowrap text-sm text-slate-500">
                          {page.chunk_count}
                        </td>
                        <td className="px-6 py-3 whitespace-nowrap">
                          {page.status === 'indexed' && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
                              <CheckCircle size={12} /> Indexed
                            </span>
                          )}
                          {page.status === 'pending' && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                              <RefreshCw size={12} className="animate-spin" /> Processing
                            </span>
                          )}
                          {page.status === 'error' && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-red-100 text-red-800" title={page.error_message}>
                              <AlertCircle size={12} /> Error
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {crawledPages.length > 50 && (
                  <div className="px-6 py-3 bg-slate-50 text-center text-sm text-slate-500">
                    Mostrando 50 di {crawledPages.length} pagine
                  </div>
                )}
              </div>
            )}

            {crawledPages.length === 0 && (
              <div className="px-6 py-12 text-center text-slate-400">
                <Globe size={48} className="mx-auto mb-4 opacity-50" />
                <p>Nessuna pagina crawlata. Clicca "Avvia Crawl" per iniziare.</p>
              </div>
            )}
          </div>
        )}

        {/* No crawler configured */}
        {!crawlerConfig && !showCrawlerSettings && (
          <div className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-xl border border-blue-200 p-8 text-center">
            <Globe size={48} className="mx-auto mb-4 text-blue-600" />
            <h3 className="text-lg font-semibold text-slate-800 mb-2">Indicizza il tuo sito web</h3>
            <p className="text-slate-600 mb-4 max-w-md mx-auto">
              Configura il crawler per permettere al bot di conoscere tutti i prodotti e contenuti del tuo sito. 
              Perfetto per e-commerce e cataloghi.
            </p>
            <button
              onClick={() => setShowCrawlerSettings(true)}
              className="px-6 py-3 text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors font-medium"
            >
              Configura Crawler
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default KnowledgeBase;