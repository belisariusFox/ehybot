import React, { useState, useRef, useEffect } from 'react';
import { BotConfig, Document, ChatMessage } from '../types';
import { Send, Bot as BotIcon, User, Loader2 } from 'lucide-react';
import { sendChatMessage } from '../services/api';

interface TestChatProps {
  botConfig: BotConfig;
  documents: Document[];
}

// Helper function to parse Markdown to HTML
const parseMarkdown = (text: string): string => {
  let html = text
    // Escape HTML entities for security
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  // Bold: **text** -> <strong>text</strong>
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

  // Italic: *text* -> <em>text</em>
  html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');

  // Markdown images: ![alt](url) -> <img src="url" alt="alt">
  html = html.replace(
    /!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)/g,
    '<div class="my-2"><img src="$2" alt="$1" class="max-w-full h-auto rounded-lg shadow-sm max-h-48 object-contain" loading="lazy" onerror="this.style.display=\'none\'" /></div>'
  );

  // Markdown links: [text](url) -> <a href="url">text</a>
  html = html.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer" class="text-blue-600 underline hover:text-blue-800">$1</a>'
  );

  // Auto-link raw URLs (not already in an <a> or <img> tag)
  html = html.replace(
    /(?<!href="|src=")(https?:\/\/[^\s<]+)/g,
    '<a href="$1" target="_blank" rel="noopener noreferrer" class="text-blue-600 underline hover:text-blue-800">$1</a>'
  );

  // Newlines to <br>
  html = html.replace(/\n/g, '<br>');

  return html;
};

const TestChat: React.FC<TestChatProps> = ({ botConfig, documents }) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: '1', role: 'model', text: `Ciao! Sono ${botConfig.name}. Chiedimi qualsiasi cosa sui documenti caricati.`, timestamp: Date.now() }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(scrollToBottom, [messages]);

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      text: input,
      timestamp: Date.now()
    };

    setMessages(prev => [...prev, userMsg]);
    const currentInput = input;
    setInput('');
    setIsLoading(true);
    setError('');

    // Convert chat history for API
    const history = messages.map(m => ({
      role: m.role === 'user' ? 'user' : 'assistant',
      content: m.text
    }));

    try {
      const response = await sendChatMessage(botConfig.publicKey, currentInput, history);

      const botMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'model',
        text: response.response || 'Nessuna risposta ricevuta',
        timestamp: Date.now(),
        isTest: response.isTest,
        model: response.model
      };
      setMessages(prev => [...prev, botMsg]);
    } catch (err: any) {
      setError(err.message || 'Errore durante l\'invio del messaggio');
      const errorMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'model',
        text: `Errore: ${err.message || 'Impossibile processare la richiesta'}`,
        timestamp: Date.now()
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="h-[calc(100vh-8rem)] flex flex-col bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex justify-between items-center">
        <div className="flex items-center gap-3">
          <div className="w-2 h-2 rounded-full bg-green-500"></div>
          <h2 className="font-bold text-slate-800">Test Playground</h2>
        </div>
        <span className="text-xs text-slate-400">Usando RAG reale con embeddings</span>
      </div>

      {error && (
        <div className="mx-6 mt-4 bg-red-50 border border-red-200 rounded-lg p-3 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-slate-50/50">
        {messages.map((msg) => (
          <div key={msg.id} className={`flex gap-4 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
            <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${msg.role === 'model' ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-600'}`}>
              {msg.role === 'model' ? <BotIcon size={18} /> : <User size={18} />}
            </div>
            <div className={`max-w-[80%] rounded-2xl px-5 py-3 shadow-sm ${msg.role === 'model'
              ? 'bg-white border border-slate-100 text-slate-800'
              : 'bg-blue-600 text-white'
              }`}>
              {msg.role === 'model' ? (
                <div className="space-y-2">
                  <div
                    className="text-sm leading-relaxed"
                    dangerouslySetInnerHTML={{ __html: parseMarkdown(msg.text) }}
                  />
                  {msg.isTest && (
                    <div className="flex items-center gap-2 pt-2 border-t border-slate-100 mt-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 bg-amber-100 text-amber-700 rounded">
                        Developer Mode
                      </span>
                      {msg.model && (
                        <span className="text-[10px] text-slate-400">
                          Model: {msg.model}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.text}</p>
              )}
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex gap-4">
            <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center flex-shrink-0">
              <BotIcon size={18} />
            </div>
            <div className="bg-white border border-slate-100 px-5 py-3 rounded-2xl rounded-tl-none shadow-sm">
              <Loader2 size={18} className="animate-spin text-slate-400" />
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="p-4 bg-white border-t border-slate-200">
        <div className="relative flex items-center">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyPress}
            placeholder="Fai una domanda basata sui tuoi documenti..."
            className="w-full pl-4 pr-12 py-4 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all"
          />
          <button
            onClick={handleSend}
            disabled={isLoading || !input.trim()}
            className="absolute right-3 p-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <Send size={18} />
          </button>
        </div>
        <p className="text-center text-xs text-slate-400 mt-3">
          L'AI può commettere errori. Verifica le informazioni importanti dalla fonte.
        </p>
      </div>
    </div>
  );
};

export default TestChat;