-- Migration 003: Aggiunge tracking progresso crawling

-- Aggiungi colonne per tracking progresso
ALTER TABLE crawler_configs 
ADD COLUMN IF NOT EXISTS crawl_status VARCHAR(50) DEFAULT NULL, -- 'running', 'completed', 'error', NULL
ADD COLUMN IF NOT EXISTS crawl_progress INTEGER DEFAULT NULL, -- Pagine completate
ADD COLUMN IF NOT EXISTS crawl_total INTEGER DEFAULT NULL; -- Totale pagine da crawlare

-- Indice per query veloci
CREATE INDEX IF NOT EXISTS idx_crawler_configs_status ON crawler_configs(crawl_status) WHERE crawl_status = 'running';

