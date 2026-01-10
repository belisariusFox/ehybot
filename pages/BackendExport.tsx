import React from 'react';
import { NODE_BACKEND_CODE, WIDGET_JS_CODE } from '../services/backendTemplates';
import { Download, Server, Code, Terminal, Rocket, Database } from 'lucide-react';

const CodeBlock: React.FC<{ title: string; code: string; icon: React.ElementType }> = ({ title, code, icon: Icon }) => (
  <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden mb-8">
    <div className="bg-slate-50 border-b border-slate-200 px-6 py-4 flex justify-between items-center">
      <div className="flex items-center gap-2">
        <Icon size={18} className="text-slate-500" />
        <h3 className="font-bold text-slate-700">{title}</h3>
      </div>
      <button
        onClick={() => navigator.clipboard.writeText(code)}
        className="text-xs font-medium text-blue-600 hover:text-blue-800 bg-blue-50 px-3 py-1.5 rounded-md border border-blue-100 transition-colors"
      >
        Copia Codice
      </button>
    </div>
    <div className="bg-slate-900 p-6 overflow-x-auto">
      <pre className="text-green-400 font-mono text-sm leading-relaxed">{code}</pre>
    </div>
  </div>
);

const BackendExport: React.FC = () => {
  return (
    <div className="max-w-5xl space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-slate-900">Sorgenti Backend & Widget</h1>
        <p className="text-slate-500 mt-2 text-lg">Esporta il codice sorgente per ospitare il tuo chatbot sulla tua infrastruttura.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-8">
          <CodeBlock
            title="Server Backend (Node.js + Fastify)"
            code={NODE_BACKEND_CODE}
            icon={Server}
          />

          <CodeBlock
            title="Widget Standalone (widget.js)"
            code={WIDGET_JS_CODE}
            icon={Code}
          />
        </div>

        <div className="space-y-6">
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
            <h3 className="font-bold text-slate-900 mb-4 flex items-center gap-2">
              <Rocket size={18} className="text-blue-600" />
              Guida al Deploy
            </h3>
            <div className="space-y-4 text-sm text-slate-600">
              <p>Questa dashboard è una demo client-side. Per andare in produzione:</p>

              <div className="space-y-3">
                <div className="flex gap-3">
                  <div className="w-6 h-6 rounded bg-slate-100 flex items-center justify-center flex-shrink-0 text-xs font-bold">1</div>
                  <p>Crea una cartella nel tuo server (VPS) e inizializza un progetto Node.js: <code className="bg-slate-50 px-1 font-mono">npm init -y</code>.</p>
                </div>
                <div className="flex gap-3">
                  <div className="w-6 h-6 rounded bg-slate-100 flex items-center justify-center flex-shrink-0 text-xs font-bold">2</div>
                  <p>Installa le dipendenze: <code className="bg-slate-50 px-1 font-mono">npm install fastify @fastify/cors @fastify/static openai</code>.</p>
                </div>
                <div className="flex gap-3">
                  <div className="w-6 h-6 rounded bg-slate-100 flex items-center justify-center flex-shrink-0 text-xs font-bold">3</div>
                  <p>Crea un file <code className="bg-slate-50 px-1 font-mono">server.js</code> e incolla il codice del Backend.</p>
                </div>
                <div className="flex gap-3">
                  <div className="w-6 h-6 rounded bg-slate-100 flex items-center justify-center flex-shrink-0 text-xs font-bold">4</div>
                  <p>Crea un file <code className="bg-slate-50 px-1 font-mono">widget.js</code> per servire il widget staticamente.</p>
                </div>
              </div>

              <div className="mt-6 pt-6 border-t border-slate-100">
                <h4 className="font-bold text-slate-900 mb-2 flex items-center gap-2">
                  <Database size={16} className="text-slate-500" />
                  Database & AI
                </h4>
                <p className="text-xs leading-relaxed">
                  Ricorda di configurare le tue chiavi API (OpenAI/DeepSeek) e i parametri del database nel file del backend per abilitare la persistenza delle conversazioni.
                </p>
              </div>
            </div>
          </div>

          <div className="bg-blue-600 p-6 rounded-xl text-white shadow-lg shadow-blue-200">
            <h3 className="font-bold mb-2 flex items-center gap-2 text-white">
              <Terminal size={18} />
              Consiglio Pro
            </h3>
            <p className="text-blue-100 text-sm leading-relaxed">
              Usa un gestore di processi come <strong>PM2</strong> per assicurarti che il tuo server backend rimanga sempre attivo e si riavvii automaticamente in caso di errore:
            </p>
            <code className="block bg-blue-700/50 p-2 rounded mt-3 font-mono text-xs">
              pm2 start server.js --name ehybot-api
            </code>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BackendExport;