-- Migration: Create subscriptions table for payment tracking
-- Date: 2026-01-10

-- Subscriptions table for tracking payments
CREATE TABLE IF NOT EXISTS subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  plan_type VARCHAR(50) NOT NULL, -- 'basic', 'premium', 'enterprise'
  status VARCHAR(50) NOT NULL DEFAULT 'pending', -- 'pending', 'active', 'cancelled', 'expired'
  provider VARCHAR(50) NOT NULL, -- 'stripe', 'paypal'
  provider_payment_id VARCHAR(255), -- Stripe session ID or PayPal order ID
  provider_subscription_id VARCHAR(255), -- For recurring subscriptions
  amount_paid DECIMAL(10, 2),
  currency VARCHAR(3) DEFAULT 'EUR',
  started_at TIMESTAMP,
  expires_at TIMESTAMP,
  cancelled_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Indexes for subscriptions
CREATE INDEX IF NOT EXISTS idx_subscriptions_user_id ON subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_company_id ON subscriptions(company_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON subscriptions(status);
CREATE INDEX IF NOT EXISTS idx_subscriptions_provider_payment_id ON subscriptions(provider_payment_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_expires_at ON subscriptions(expires_at) WHERE status = 'active';

-- Add Stripe/PayPal customer IDs to companies table
ALTER TABLE companies 
ADD COLUMN IF NOT EXISTS stripe_customer_id VARCHAR(255),
ADD COLUMN IF NOT EXISTS paypal_customer_id VARCHAR(255);
