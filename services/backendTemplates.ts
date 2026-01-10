export const NODE_BACKEND_CODE = `
// app.ts - Fastify Server Setup
import Fastify from 'fastify';
import cors from '@fastify/cors';
import { processDocument } from './services/ingestion';
import { queryLLM } from './services/rag';

const fastify = Fastify({ logger: true });
fastify.register(cors, { origin: '*' });

// 1. Ingest Document Endpoint
fastify.post('/api/upload', async (req, reply) => {
  const data = await req.file();
  const docId = await processDocument(data); // Extracts text, embeds, saves to Chroma
  return { status: 'success', docId };
});

// 2. Chat Endpoint (called by Widget)
fastify.post('/api/chat', async (req, reply) => {
  const { botId, message, history } = req.body;
  // Retrieve context from ChromaDB
  // Call OpenAI/DeepSeek/Gemini
  const response = await queryLLM(botId, message, history);
  return { response };
});

const start = async () => {
  try {
    await fastify.listen({ port: 3000, host: '0.0.0.0' });
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};
start();
`;

export const WIDGET_JS_CODE = `
(function() {
  const SCRIPT_TAG = document.currentScript;
  const BOT_ID = SCRIPT_TAG.getAttribute('data-bot-id');
  const API_URL = 'https://api.your-domain.com/api/chat'; // Replace with real endpoint

  // Create container
  const container = document.createElement('div');
  container.id = 'ehybot-widget';
  container.style.position = 'fixed';
  container.style.bottom = '20px';
  container.style.right = '20px';
  container.style.zIndex = '9999';
  container.style.fontFamily = 'system-ui, sans-serif';
  document.body.appendChild(container);

  // Create toggle button
  const button = document.createElement('button');
  button.innerHTML = '💬';
  button.style.width = '60px';
  button.style.height = '60px';
  button.style.borderRadius = '50%';
  button.style.backgroundColor = '#2563eb';
  button.style.color = 'white';
  button.style.border = 'none';
  button.style.fontSize = '24px';
  button.style.cursor = 'pointer';
  button.style.boxShadow = '0 4px 6px -1px rgba(0, 0, 0, 0.1)';
  container.appendChild(button);

  // Create chat window (hidden by default)
  const chatWindow = document.createElement('div');
  chatWindow.style.display = 'none';
  chatWindow.style.position = 'absolute';
  chatWindow.style.bottom = '80px';
  chatWindow.style.right = '0';
  chatWindow.style.width = '350px';
  chatWindow.style.height = '500px';
  chatWindow.style.backgroundColor = 'white';
  chatWindow.style.borderRadius = '12px';
  chatWindow.style.boxShadow = '0 10px 15px -3px rgba(0, 0, 0, 0.1)';
  chatWindow.style.flexDirection = 'column';
  chatWindow.style.overflow = 'hidden';
  
  // ... (Full implementation continues with input handling and fetch logic)
  
  container.appendChild(chatWindow);
  
  button.onclick = () => {
    const isOpen = chatWindow.style.display === 'flex';
    chatWindow.style.display = isOpen ? 'none' : 'flex';
  };
})();
`;