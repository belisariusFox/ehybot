import db from '../db/client.js';
import { v4 as uuidv4 } from 'uuid';
import crypto from 'crypto';

export interface Bot {
  id: string;
  company_id: string;
  name: string;
  description: string | null;
  public_key: string;
  tone: string;
  system_instruction: string | null;
  theme_color: string;
  greeting_message: string | null;
  language: string;
  is_active: boolean;
}

function generatePublicKey(): string {
  return 'pk_' + crypto.randomBytes(16).toString('hex');
}

export async function createBot(
  companyId: string,
  name: string,
  description?: string
): Promise<Bot> {
  const publicKey = generatePublicKey();
  const result = await db.query(
    `INSERT INTO bots (id, company_id, name, description, public_key)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [uuidv4(), companyId, name, description || null, publicKey]
  );
  return result.rows[0];
}

export async function getBotByPublicKey(publicKey: string): Promise<Bot | null> {
  // Cerca prima per public_key, poi per id (per supportare entrambi)
  let result = await db.query(
    'SELECT * FROM bots WHERE public_key = $1 AND is_active = true',
    [publicKey]
  );

  if (result.rows.length === 0) {
    // Prova con l'id
    result = await db.query(
      'SELECT * FROM bots WHERE id = $1 AND is_active = true',
      [publicKey]
    );
  }

  return result.rows[0] || null;
}

export async function getBotById(id: string, companyId?: string): Promise<Bot | null> {
  let query = 'SELECT * FROM bots WHERE id = $1';
  const params: any[] = [id];

  if (companyId) {
    query += ' AND company_id = $2';
    params.push(companyId);
  }

  const result = await db.query(query, params);
  return result.rows[0] || null;
}

export async function getBotsByCompany(companyId: string): Promise<Bot[]> {
  const result = await db.query(
    'SELECT * FROM bots WHERE company_id = $1 ORDER BY created_at DESC',
    [companyId]
  );
  return result.rows;
}

export interface BotStats {
  totalConversations: number;
  todayConversations: number;
  totalTokens: number;
  weeklyData: Array<{ day: string; count: number }>;
}

export async function getBotStats(botId: string): Promise<BotStats> {
  // Total conversations
  const totalResult = await db.query(
    'SELECT COUNT(*) as count FROM conversations WHERE bot_id = $1',
    [botId]
  );

  // Today's conversations
  const todayResult = await db.query(
    "SELECT COUNT(*) as count FROM conversations WHERE bot_id = $1 AND created_at >= CURRENT_DATE",
    [botId]
  );

  // Total tokens used
  const tokensResult = await db.query(
    'SELECT COALESCE(SUM(tokens_used), 0) as total FROM conversations WHERE bot_id = $1',
    [botId]
  );

  // Weekly data (last 7 days)
  const weeklyResult = await db.query(
    `SELECT 
      TO_CHAR(created_at, 'Dy') as day,
      COUNT(*) as count
     FROM conversations 
     WHERE bot_id = $1 AND created_at >= CURRENT_DATE - INTERVAL '7 days'
     GROUP BY DATE(created_at), TO_CHAR(created_at, 'Dy')
     ORDER BY DATE(created_at)`,
    [botId]
  );

  return {
    totalConversations: parseInt(totalResult.rows[0]?.count || '0'),
    todayConversations: parseInt(todayResult.rows[0]?.count || '0'),
    totalTokens: parseInt(tokensResult.rows[0]?.total || '0'),
    weeklyData: weeklyResult.rows.map((r: any) => ({ day: r.day, count: parseInt(r.count) })),
  };
}

export async function updateBot(
  id: string,
  companyId: string,
  updates: Partial<Pick<Bot, 'name' | 'description' | 'tone' | 'system_instruction' | 'theme_color' | 'greeting_message' | 'language'>>
): Promise<Bot> {
  const fields: string[] = [];
  const values: any[] = [];
  let paramIndex = 1;

  Object.entries(updates).forEach(([key, value]) => {
    if (value !== undefined) {
      fields.push(`${key} = $${paramIndex}`);
      values.push(value);
      paramIndex++;
    }
  });

  if (fields.length === 0) {
    const bot = await getBotById(id, companyId);
    if (!bot) throw new Error('Bot not found');
    return bot;
  }

  fields.push(`updated_at = NOW()`);
  values.push(id, companyId);

  const result = await db.query(
    `UPDATE bots SET ${fields.join(', ')} WHERE id = $${paramIndex} AND company_id = $${paramIndex + 1} RETURNING *`,
    values
  );

  if (result.rows.length === 0) {
    throw new Error('Bot not found');
  }

  return result.rows[0];
}


