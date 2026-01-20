import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Sidebar from './components/Sidebar';
import DashboardHome from './pages/DashboardHome';
import KnowledgeBase from './pages/KnowledgeBase';
import BotSettings from './pages/BotSettings';
import TestChat from './pages/TestChat';
import Integration from './pages/Integration';
import BackendExport from './pages/BackendExport';
import Profile from './pages/Profile';
import Settings from './pages/Settings';
import Upgrade from './pages/Upgrade';
import PaymentCallback from './pages/PaymentCallback';
import Login from './pages/Login';
import { BotConfig, Document, DocStatus, User } from './types';
import { getAuthToken, getCurrentUser, getBots, getDocuments, createBot } from './services/api';

// Componente per creare il primo bot
const CreateFirstBot: React.FC<{ onCreated: () => void }> = ({ onCreated }) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setLoading(true);
    setError('');
    try {
      await createBot(name, description || undefined);
      onCreated();
    } catch (err: any) {
      setError(err.message || 'Errore nella creazione del bot');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl p-8 w-full max-w-md">
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <span className="text-3xl">🤖</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mb-2">Crea il tuo primo Bot</h1>
          <p className="text-slate-600">Configura il tuo assistente AI aziendale</p>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Nome del Bot *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              placeholder="es. Assistente Vendite"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Descrizione (opzionale)
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              placeholder="Descrivi brevemente lo scopo del bot..."
            />
          </div>
          <button
            type="submit"
            disabled={loading || !name.trim()}
            className="w-full bg-blue-600 text-white py-3 px-4 rounded-lg font-medium hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Creazione in corso...' : 'Crea Bot'}
          </button>
        </form>
      </div>
    </div>
  );
};

const App: React.FC = () => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [botConfig, setBotConfig] = useState<BotConfig | null>(null);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [currentBotId, setCurrentBotId] = useState<string | null>(null);

  useEffect(() => {
    const token = getAuthToken();
    if (token) {
      loadData();
    } else {
      setLoading(false);
    }
  }, []);

  const loadData = async () => {
    try {
      const userData = await getCurrentUser();
      setCurrentUser(userData.user);
      setIsAuthenticated(true);

      // Load bots
      const botsData = await getBots();
      if (botsData.bots && botsData.bots.length > 0) {
        const bot = botsData.bots[0];
        setCurrentBotId(bot.id);

        // Convert backend bot to frontend BotConfig
        const config: BotConfig = {
          id: bot.id,
          name: bot.name,
          description: bot.description || '',
          tone: bot.tone as any,
          systemInstruction: bot.system_instruction || '',
          themeColor: bot.theme_color,
          publicKey: bot.public_key,
        };
        setBotConfig(config);

        // Load documents
        const docsData = await getDocuments(bot.id);
        if (docsData.documents) {
          const convertedDocs: Document[] = docsData.documents.map((doc: any) => ({
            id: doc.id,
            name: doc.name,
            type: doc.type as any,
            content: doc.content_text || '',
            status: doc.status as DocStatus,
            tokenCount: doc.token_count || 0,
            uploadedAt: doc.uploaded_at?.split('T')[0] || new Date().toISOString().split('T')[0],
          }));
          setDocuments(convertedDocs);
        }
      }
    } catch (error) {
      console.error('Error loading data:', error);
      setIsAuthenticated(false);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Router>
      {loading ? (
        <div className="min-h-screen flex items-center justify-center">
          <div className="text-slate-600">Caricamento...</div>
        </div>
      ) : !isAuthenticated ? (
        <Login />
      ) : !botConfig ? (
        <CreateFirstBot onCreated={loadData} />
      ) : (
        <div className="flex min-h-screen bg-slate-50">
          <Sidebar user={currentUser} />
          <main className="flex-1 ml-64 p-8 overflow-y-auto h-screen">
            <div className="max-w-6xl mx-auto">
              <Routes>
                <Route path="/" element={<DashboardHome documents={documents} botConfig={botConfig} user={currentUser} />} />
                <Route
                  path="/documents"
                  element={<KnowledgeBase documents={documents} setDocuments={setDocuments} botId={currentBotId!} />}
                />
                <Route
                  path="/bot-settings"
                  element={<BotSettings config={botConfig} setConfig={setBotConfig} botId={currentBotId!} />}
                />
                <Route
                  path="/test-chat"
                  element={<TestChat botConfig={botConfig} documents={documents} />}
                />
                <Route
                  path="/integration"
                  element={<Integration botConfig={botConfig} />}
                />
                <Route
                  path="/backend-export"
                  element={<BackendExport />}
                />
                <Route
                  path="/profile"
                  element={<Profile user={currentUser} onUpdateUser={setCurrentUser} />}
                />
                <Route
                  path="/settings"
                  element={<Settings />}
                />
                <Route
                  path="/upgrade"
                  element={<Upgrade />}
                />
                <Route
                  path="/payment/callback"
                  element={<PaymentCallback />}
                />
              </Routes>
            </div>
          </main>
        </div>
      )}
    </Router>
  );
};

export default App;