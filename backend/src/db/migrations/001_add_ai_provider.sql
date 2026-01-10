-- Add AI provider selection to companies table
ALTER TABLE companies 
ADD COLUMN IF NOT EXISTS ai_provider VARCHAR(50) DEFAULT 'groq';

-- Update existing companies to use groq by default
UPDATE companies 
SET ai_provider = 'groq' 
WHERE ai_provider IS NULL;

-- Add comment for documentation
COMMENT ON COLUMN companies.ai_provider IS 'AI provider: groq (basic) or deepseek (premium)';
