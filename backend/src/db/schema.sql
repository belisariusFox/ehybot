-- EhyBot Database Schema

-- Users table (admin users of the platform)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  name VARCHAR(255),
  avatar_url TEXT,
  avatar_type VARCHAR(50) DEFAULT 'initials',
  avatar_icon VARCHAR(50),
  avatar_color VARCHAR(50),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Companies table (clients)
CREATE TABLE IF NOT EXISTS companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  slug VARCHAR(255) UNIQUE NOT NULL,
  owner_id UUID REFERENCES users(id) ON DELETE CASCADE,
  plan VARCHAR(50) DEFAULT 'basic', -- basic, premium, enterprise
  ai_provider VARCHAR(50) DEFAULT 'groq', -- groq (basic €6.99) or deepseek (premium €8.98)
  monthly_limit INTEGER DEFAULT 1000, -- messages per month
  used_messages INTEGER DEFAULT 0,
  billing_cycle_start DATE DEFAULT CURRENT_DATE,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Bots table (chatbot instances)
CREATE TABLE IF NOT EXISTS bots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  public_key VARCHAR(255) UNIQUE NOT NULL, -- Used in widget
  tone VARCHAR(50) DEFAULT 'friendly', -- formal, friendly, technical, enthusiastic
  system_instruction TEXT,
  theme_color VARCHAR(7) DEFAULT '#2563eb',
  greeting_message TEXT,
  language VARCHAR(10) DEFAULT 'it',
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Documents table
CREATE TABLE IF NOT EXISTS documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bot_id UUID REFERENCES bots(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  type VARCHAR(50) NOT NULL, -- pdf, text, url
  file_path TEXT, -- Path to stored file
  content_text TEXT, -- Extracted text content
  status VARCHAR(50) DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'indexed', 'error')),
  has_embeddings BOOLEAN DEFAULT false, -- true se embeddings generati in ChromaDB
  token_count INTEGER DEFAULT 0,
  chunk_count INTEGER DEFAULT 0,
  error_message TEXT,
  uploaded_at TIMESTAMP DEFAULT NOW(),
  indexed_at TIMESTAMP
);

-- Conversations table
CREATE TABLE IF NOT EXISTS conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bot_id UUID REFERENCES bots(id) ON DELETE CASCADE,
  session_id VARCHAR(255), -- Client-side session identifier
  user_message TEXT NOT NULL,
  bot_response TEXT NOT NULL,
  tokens_used INTEGER DEFAULT 0,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Crawler configuration per bot
CREATE TABLE IF NOT EXISTS crawler_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bot_id UUID UNIQUE REFERENCES bots(id) ON DELETE CASCADE,
  site_url TEXT NOT NULL, -- Base URL of the site to crawl
  sitemap_url TEXT, -- Custom sitemap URL (defaults to /sitemap.xml)
  crawl_frequency VARCHAR(50) DEFAULT 'daily', -- hourly, daily, weekly, manual
  max_pages INTEGER DEFAULT 500, -- Max pages to crawl
  include_patterns TEXT[], -- URL patterns to include (e.g., '/products/*')
  exclude_patterns TEXT[], -- URL patterns to exclude (e.g., '/admin/*')
  last_crawl_at TIMESTAMP,
  next_crawl_at TIMESTAMP,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Crawled pages table
CREATE TABLE IF NOT EXISTS crawled_pages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bot_id UUID REFERENCES bots(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  title TEXT,
  content_text TEXT, -- Extracted text content
  structured_data JSONB, -- JSON-LD schema.org data
  meta_data JSONB, -- Meta tags
  images JSONB DEFAULT '[]', -- Extracted image URLs
  content_hash VARCHAR(64), -- For detecting changes
  status VARCHAR(50) DEFAULT 'pending' CHECK (status IN ('pending', 'indexed', 'error')),
  has_embeddings BOOLEAN DEFAULT false, -- true se embeddings generati in ChromaDB
  error_message TEXT,
  chunk_count INTEGER DEFAULT 0,
  crawled_at TIMESTAMP DEFAULT NOW(),
  indexed_at TIMESTAMP,
  UNIQUE(bot_id, url)
);

-- Feature usage tracking (for trials and limits)
CREATE TABLE IF NOT EXISTS feature_usage (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  feature_name VARCHAR(100) NOT NULL, -- e.g., 'deepseek_trial', 'api_calls'
  usage_count INTEGER DEFAULT 0,
  max_limit INTEGER DEFAULT NULL, -- NULL = unlimited
  billing_period_start DATE DEFAULT CURRENT_DATE,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(company_id, feature_name)
);

-- Plan change history (for billing and audit)
CREATE TABLE IF NOT EXISTS plan_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  old_plan VARCHAR(50),
  new_plan VARCHAR(50) NOT NULL,
  changed_by UUID REFERENCES users(id),
  reason TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_bots_company_id ON bots(company_id);
CREATE INDEX IF NOT EXISTS idx_bots_public_key ON bots(public_key);
CREATE INDEX IF NOT EXISTS idx_documents_bot_id ON documents(bot_id);
CREATE INDEX IF NOT EXISTS idx_documents_status ON documents(status);
CREATE INDEX IF NOT EXISTS idx_conversations_bot_id ON conversations(bot_id);
CREATE INDEX IF NOT EXISTS idx_conversations_created_at ON conversations(created_at);
CREATE INDEX IF NOT EXISTS idx_companies_owner_id ON companies(owner_id);
CREATE INDEX IF NOT EXISTS idx_crawled_pages_bot_id ON crawled_pages(bot_id);
CREATE INDEX IF NOT EXISTS idx_crawled_pages_url ON crawled_pages(url);
CREATE INDEX IF NOT EXISTS idx_crawled_pages_status ON crawled_pages(status);
CREATE INDEX IF NOT EXISTS idx_crawler_configs_next_crawl ON crawler_configs(next_crawl_at) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_feature_usage_company ON feature_usage(company_id, feature_name);
CREATE INDEX IF NOT EXISTS idx_plan_history_company ON plan_history(company_id, created_at DESC);


