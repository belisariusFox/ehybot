import { FastifyInstance } from 'fastify';
import { readFileSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import { getBotByPublicKey } from '../services/bots.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export async function widgetRoutes(fastify: FastifyInstance) {
  // Serve widget.js
  fastify.get('/widget.js', async (request, reply) => {
    try {
      // Try to read from public directory (relative to backend)
      const widgetPath = join(__dirname, '../../public/widget.js');
      const widgetCode = readFileSync(widgetPath, 'utf-8');
      
      reply.type('application/javascript');
      return widgetCode;
    } catch (error) {
      // Fallback: return widget code inline if file not found
      reply.type('application/javascript');
      return `console.error('EhyBot widget file not found');`;
    }
  });
  
  // API pubblica per configurazione widget (nome, greeting, theme)
  fastify.get('/api/widget/config/:botKey', async (request, reply) => {
    const { botKey } = request.params as { botKey: string };
    
    const bot = await getBotByPublicKey(botKey);
    if (!bot) {
      return reply.code(404).send({ error: 'Bot not found' });
    }
    
    // Ritorna solo info pubbliche necessarie al widget
    return {
      name: bot.name,
      greeting: bot.greeting_message || `Ciao! Sono ${bot.name}. Come posso aiutarti?`,
      themeColor: bot.theme_color || '#2563eb',
      language: bot.language || 'it'
    };
  });
}


