-- Migration 002: Miglioramenti schema e integrità

-- 1. Aggiunge session_id alle conversazioni (mancante su alcune interazioni)
-- Già esiste, ma assicuriamoci che sia indicizzato
CREATE INDEX IF NOT EXISTS idx_conversations_session_id ON conversations(session_id);

-- 2. Aggiunge constraint CHECK per status validi
-- Documents status check
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints 
    WHERE constraint_name = 'check_document_status'
  ) THEN
    ALTER TABLE documents ADD CONSTRAINT check_document_status 
      CHECK (status IN ('pending', 'processing', 'indexed', 'error'));
  END IF;
END $$;

-- Crawled pages status check  
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints 
    WHERE constraint_name = 'check_crawled_page_status'
  ) THEN
    ALTER TABLE crawled_pages ADD CONSTRAINT check_crawled_page_status 
      CHECK (status IN ('pending', 'indexed', 'error'));
  END IF;
END $$;

-- 3. Aggiunge colonna per tracciare se embeddings sono stati generati
ALTER TABLE documents ADD COLUMN IF NOT EXISTS has_embeddings BOOLEAN DEFAULT false;
ALTER TABLE crawled_pages ADD COLUMN IF NOT EXISTS has_embeddings BOOLEAN DEFAULT false;

-- 4. Aggiunge tabella per API keys (per sicurezza futura)
CREATE TABLE IF NOT EXISTS api_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  key_hash VARCHAR(255) NOT NULL,
  key_prefix VARCHAR(10) NOT NULL, -- primi 8 caratteri per identificazione
  is_active BOOLEAN DEFAULT true,
  last_used_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(),
  expires_at TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_api_keys_company_id ON api_keys(company_id);
CREATE INDEX IF NOT EXISTS idx_api_keys_key_prefix ON api_keys(key_prefix);

-- 5. Aggiunge tabella per sessioni utente (per analytics e sicurezza)
CREATE TABLE IF NOT EXISTS user_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  session_token VARCHAR(255) UNIQUE NOT NULL,
  user_agent TEXT,
  ip_address VARCHAR(45),
  created_at TIMESTAMP DEFAULT NOW(),
  expires_at TIMESTAMP NOT NULL,
  is_active BOOLEAN DEFAULT true
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON user_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_token ON user_sessions(session_token);

-- 6. Aggiunge colonne per analytics bot
ALTER TABLE bots ADD COLUMN IF NOT EXISTS total_messages INTEGER DEFAULT 0;
ALTER TABLE bots ADD COLUMN IF NOT EXISTS total_sessions INTEGER DEFAULT 0;

-- 7. Aggiunge colonna user_metadata per conversazioni (tracciamento anonimo)
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS user_metadata JSONB;

-- 8. Indice per pulizia conversazioni vecchie (per cleanup service)
CREATE INDEX IF NOT EXISTS idx_conversations_bot_created 
  ON conversations(bot_id, created_at DESC);

-- 9. Trigger per aggiornare updated_at automaticamente
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language 'plpgsql';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'update_users_updated_at') THEN
    CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
      FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'update_companies_updated_at') THEN
    CREATE TRIGGER update_companies_updated_at BEFORE UPDATE ON companies
      FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'update_bots_updated_at') THEN
    CREATE TRIGGER update_bots_updated_at BEFORE UPDATE ON bots
      FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'update_crawler_configs_updated_at') THEN
    CREATE TRIGGER update_crawler_configs_updated_at BEFORE UPDATE ON crawler_configs
      FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
  END IF;
END $$;

-- 10. Funzione per reset ciclo di billing mensile (da chiamare via cron)
CREATE OR REPLACE FUNCTION reset_monthly_billing()
RETURNS void AS $$
BEGIN
  UPDATE companies 
  SET used_messages = 0, billing_cycle_start = CURRENT_DATE
  WHERE billing_cycle_start < CURRENT_DATE - INTERVAL '30 days';
END;
$$ LANGUAGE plpgsql;

