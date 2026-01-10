import db from '../db/client.js';
import { v4 as uuidv4 } from 'uuid';

export interface Company {
  id: string;
  name: string;
  slug: string;
  owner_id: string;
  plan: string;
  ai_provider?: string;
  monthly_limit: number;
  used_messages: number;
}

export async function createCompany(
  ownerId: string,
  name: string,
  plan: string = 'free',
  aiProvider: string = 'groq'
): Promise<Company> {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const monthlyLimit = plan === 'free' ? 1000 : plan === 'basic' ? 5000 : plan === 'premium' ? 10000 : 50000;

  const result = await db.query(
    `INSERT INTO companies (id, name, slug, owner_id, plan, ai_provider, monthly_limit)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, name, slug, owner_id, plan, ai_provider, monthly_limit, used_messages`,
    [uuidv4(), name, slug, ownerId, plan, aiProvider, monthlyLimit]
  );

  return result.rows[0];
}

export async function getCompanyByOwner(ownerId: string): Promise<Company | null> {
  const result = await db.query(
    'SELECT id, name, slug, owner_id, plan, ai_provider, monthly_limit, used_messages FROM companies WHERE owner_id = $1 LIMIT 1',
    [ownerId]
  );
  return result.rows[0] || null;
}

export async function getCompanyById(id: string): Promise<Company | null> {
  const result = await db.query(
    'SELECT id, name, slug, owner_id, plan, ai_provider, monthly_limit, used_messages FROM companies WHERE id = $1',
    [id]
  );
  return result.rows[0] || null;
}

export async function incrementMessageCount(companyId: string): Promise<void> {
  await db.query(
    'UPDATE companies SET used_messages = used_messages + 1 WHERE id = $1',
    [companyId]
  );
}

export async function resetMonthlyLimit(companyId: string): Promise<void> {
  await db.query(
    `UPDATE companies 
     SET used_messages = 0, billing_cycle_start = CURRENT_DATE 
     WHERE id = $1`,
    [companyId]
  );
}

export async function updateCompanyPlan(
  companyId: string,
  plan: string,
  aiProvider?: string
): Promise<Company | null> {
  const monthlyLimit = plan === 'free' ? 1000 : plan === 'basic' ? 5000 : plan === 'premium' ? 10000 : 50000;

  const updateFields = aiProvider
    ? 'plan = $2, ai_provider = $3, monthly_limit = $4'
    : 'plan = $2, monthly_limit = $3';

  const values = aiProvider
    ? [companyId, plan, aiProvider, monthlyLimit]
    : [companyId, plan, monthlyLimit];

  const result = await db.query(
    `UPDATE companies 
     SET ${updateFields}
     WHERE id = $1
     RETURNING id, name, slug, owner_id, plan, ai_provider, monthly_limit, used_messages`,
    values
  );

  return result.rows[0] || null;
}

export async function updateAIProvider(
  companyId: string,
  aiProvider: 'groq' | 'deepseek'
): Promise<void> {
  await db.query(
    'UPDATE companies SET ai_provider = $2 WHERE id = $1',
    [companyId, aiProvider]
  );
}


