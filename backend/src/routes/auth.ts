import { FastifyInstance } from 'fastify';
import { createUser, getUserByEmail, verifyPassword } from '../services/auth.js';
import { createCompany } from '../services/companies.js';
import { createBot } from '../services/bots.js';
import db from '../db/client.js';
import path from 'path';
import fs from 'fs/promises';

export async function authRoutes(fastify: FastifyInstance) {
  // Register
  fastify.post('/api/auth/register', async (request, reply) => {
    const { email, password, name, companyName } = request.body as {
      email: string;
      password: string;
      name?: string;
      companyName?: string;
    };

    if (!email || !password) {
      return reply.code(400).send({ error: 'Email and password required' });
    }

    // Check if user exists
    const existing = await getUserByEmail(email);
    if (existing) {
      return reply.code(409).send({ error: 'User already exists' });
    }

    // Create user
    const user = await createUser(email, password, name);

    // Create company
    const company = await createCompany(user.id, companyName || `${name || email}'s Company`);

    // Create default bot
    const bot = await createBot(company.id, 'My Bot', 'Default chatbot');

    // Generate JWT
    const token = fastify.jwt.sign({ userId: user.id, companyId: company.id });

    return { token, user, company, bot };
  });

  // Login
  fastify.post('/api/auth/login', async (request, reply) => {
    const { email, password } = request.body as { email: string; password: string };

    if (!email || !password) {
      return reply.code(400).send({ error: 'Email and password required' });
    }

    const user = await getUserByEmail(email);
    if (!user) {
      return reply.code(401).send({ error: 'Invalid credentials' });
    }

    const isValid = await verifyPassword(password, user.password_hash);
    if (!isValid) {
      return reply.code(401).send({ error: 'Invalid credentials' });
    }

    // Get company
    const { getCompanyByOwner } = await import('../services/companies.js');
    const company = await getCompanyByOwner(user.id);

    if (!company) {
      return reply.code(500).send({ error: 'Company not found' });
    }

    const token = fastify.jwt.sign({ userId: user.id, companyId: company.id });

    return {
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        avatar_url: user.avatar_url,
        avatar_type: user.avatar_type,
        avatar_icon: user.avatar_icon,
        avatar_color: user.avatar_color
      }
    };
  });

  // Get current user
  fastify.get('/api/auth/me', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const userId = (request.user as any).userId;
    const { getUserById } = await import('../services/auth.js');
    const user = await getUserById(userId);

    if (!user) {
      return reply.code(404).send({ error: 'User not found' });
    }

    return { user };
  });

  // Update profile
  fastify.patch('/api/auth/profile', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const userId = (request.user as any).userId;

    // Handle multipart if present (for avatar upload)
    if (request.isMultipart()) {
      const parts = request.parts();
      let avatarUrl: string | undefined;
      let otherUpdates: any = {};

      for await (const part of parts) {
        if (part.type === 'file' && part.fieldname === 'avatar') {
          const buffer = await part.toBuffer();
          const ext = path.extname(part.filename).toLowerCase();
          const fileName = `avatar-${userId}-${Date.now()}${ext}`;

          // Ensure directory exists
          const uploadDir = path.join(process.cwd(), 'public/uploads/avatars');
          await fs.mkdir(uploadDir, { recursive: true });

          await fs.writeFile(path.join(uploadDir, fileName), buffer);
          avatarUrl = `/public/uploads/avatars/${fileName}`;
        } else if (part.type === 'field') {
          otherUpdates[part.fieldname] = part.value;
        }
      }

      if (avatarUrl) {
        otherUpdates.avatar_url = avatarUrl;
        otherUpdates.avatar_type = 'image';
      }

      const { updateUser } = await import('../services/auth.js');
      const updatedUser = await updateUser(userId, otherUpdates);
      return { user: updatedUser };
    }

    // Normal JSON update
    const updates = request.body as any;
    const { updateUser } = await import('../services/auth.js');
    const updatedUser = await updateUser(userId, updates);

    return { user: updatedUser };
  });

  // Change password
  fastify.post('/api/auth/change-password', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const userId = (request.user as any).userId;
    const { currentPassword, newPassword } = request.body as { currentPassword?: string; newPassword?: string };

    if (!currentPassword || !newPassword) {
      return reply.code(400).send({ error: 'Current and new password required' });
    }

    const { getUserById, verifyPassword, updatePassword } = await import('../services/auth.js');
    const result = await db.query('SELECT password_hash FROM users WHERE id = $1', [userId]);
    const user = result.rows[0];

    if (!user) {
      return reply.code(404).send({ error: 'User not found' });
    }

    const isValid = await verifyPassword(currentPassword, user.password_hash);
    if (!isValid) {
      return reply.code(400).send({ error: 'Current password incorrect' });
    }

    await updatePassword(userId, newPassword);

    return { success: true };
  });
}


