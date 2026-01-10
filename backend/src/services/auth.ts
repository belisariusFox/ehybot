import bcrypt from 'bcryptjs';
import db from '../db/client.js';

export interface User {
  id: string;
  email: string;
  name: string | null;
  avatar_url?: string | null;
  avatar_type?: string | null;
  avatar_icon?: string | null;
  avatar_color?: string | null;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function createUser(email: string, password: string, name?: string): Promise<User> {
  const passwordHash = await hashPassword(password);
  const result = await db.query(
    'INSERT INTO users (email, password_hash, name) VALUES ($1, $2, $3) RETURNING id, email, name, avatar_url, avatar_type, avatar_icon, avatar_color',
    [email, passwordHash, name || null]
  );
  return result.rows[0];
}

export async function getUserByEmail(email: string): Promise<User & { password_hash: string } | null> {
  const result = await db.query(
    'SELECT id, email, name, password_hash, avatar_url, avatar_type, avatar_icon, avatar_color FROM users WHERE email = $1',
    [email]
  );
  return result.rows[0] || null;
}

export async function getUserById(id: string): Promise<User | null> {
  const result = await db.query(
    'SELECT id, email, name, avatar_url, avatar_type, avatar_icon, avatar_color FROM users WHERE id = $1',
    [id]
  );
  return result.rows[0] || null;
}

export async function updateUser(id: string, updates: {
  name?: string;
  email?: string;
  avatar_url?: string;
  avatar_type?: string;
  avatar_icon?: string;
  avatar_color?: string;
}): Promise<User> {
  const fields: string[] = [];
  const values: any[] = [];
  let paramIndex = 1;

  if (updates.name !== undefined) {
    fields.push(`name = $${paramIndex++}`);
    values.push(updates.name);
  }
  if (updates.email !== undefined) {
    fields.push(`email = $${paramIndex++}`);
    values.push(updates.email);
  }
  if (updates.avatar_url !== undefined) {
    fields.push(`avatar_url = $${paramIndex++}`);
    values.push(updates.avatar_url);
  }
  if (updates.avatar_type !== undefined) {
    fields.push(`avatar_type = $${paramIndex++}`);
    values.push(updates.avatar_type);
  }
  if (updates.avatar_icon !== undefined) {
    fields.push(`avatar_icon = $${paramIndex++}`);
    values.push(updates.avatar_icon);
  }
  if (updates.avatar_color !== undefined) {
    fields.push(`avatar_color = $${paramIndex++}`);
    values.push(updates.avatar_color);
  }

  if (fields.length === 0) {
    const user = await getUserById(id);
    if (!user) throw new Error('User not found');
    return user;
  }

  values.push(id);
  const query = `UPDATE users SET ${fields.join(', ')}, updated_at = NOW() WHERE id = $${paramIndex} RETURNING id, email, name, avatar_url, avatar_type, avatar_icon, avatar_color`;
  const result = await db.query(query, values);
  return result.rows[0];
}

export async function updatePassword(id: string, newPassword: string): Promise<void> {
  const passwordHash = await hashPassword(newPassword);
  await db.query(
    'UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2',
    [passwordHash, id]
  );
}


