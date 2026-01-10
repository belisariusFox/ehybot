import React, { useState } from 'react';
import { BotConfig } from '../types';
import { Copy, Check } from 'lucide-react';

interface IntegrationProps {
  botConfig: BotConfig;
}

const Integration: React.FC<IntegrationProps> = ({ botConfig }) => {
  const [copied, setCopied] = useState(false);

  // Usa publicKey per il widget (non esporre l'id interno)
  const widgetUrl = typeof window !== 'undefined' ? (window.location.origin + '/widget.js') : '';
  const scriptTag = `<script src="${widgetUrl}" data-bot-key="${botConfig.publicKey}"></script>`;

  const handleCopy = () => {
    navigator.clipboard.writeText(scriptTag);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="max-w-4xl space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-slate-900">Integrazione</h1>
        <p className="text-slate-500 mt-2 text-lg">Aggiungi il tuo assistente AI al tuo sito web in pochi secondi.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Metodo Standard (Snippet) */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center font-bold">
              1
            </div>
            <h2 className="text-xl font-bold text-slate-900">Snippet HTML Universale</h2>
          </div>

          <p className="text-sm text-slate-600 mb-6 flex-grow">
            Copia e incolla questo codice nel tuo sito web, preferibilmente appena sopra il tag di chiusura <code className="bg-slate-100 px-1 rounded text-red-500 font-mono">&lt;/body&gt;</code>. Funziona con qualsiasi piattaforma (HTML, Webflow, Wix, ecc.).
          </p>

          <div className="relative bg-slate-900 rounded-lg p-4 group mt-auto">
            <div className="overflow-x-auto">
              <code className="text-green-400 font-mono text-xs whitespace-nowrap block py-2">
                {scriptTag}
              </code>
            </div>
            <button
              onClick={handleCopy}
              className="absolute right-2 top-2 p-2 bg-white/10 hover:bg-white/20 rounded-md text-white transition-all duration-200 active:scale-95"
              title="Copia codice"
            >
              {copied ? <Check size={16} className="text-green-400" /> : <Copy size={16} />}
            </button>
          </div>
        </div>

        {/* Metodo WordPress */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col border-t-4 border-t-blue-500">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold">
              W
            </div>
            <h2 className="text-xl font-bold text-slate-900">Plugin per WordPress</h2>
          </div>

          <p className="text-sm text-slate-600 mb-6 flex-grow">
            Stai usando WordPress? Abbiamo creato un plugin dedicato che rende tutto più semplice. Non dovrai scrivere nemmeno una riga di codice.
          </p>

          <div className="space-y-4">
            <a
              href={`${typeof window !== 'undefined' ? window.location.origin : ''}/backend/public/ehybot-plugin.zip`}
              className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white py-3 px-4 rounded-lg font-medium transition-colors"
              download
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>
              Scarica Plugin WordPress
            </a>

            <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">La tua Bot Key</p>
              <code className="text-blue-600 font-mono font-bold block">{botConfig.publicKey}</code>
            </div>

            <div className="text-sm space-y-2 text-slate-700">
              <p>1. Scarica e installa il plugin su WordPress.</p>
              <p>2. Incolla la tua <strong>Bot Key</strong> nelle impostazioni.</p>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-amber-50 border border-amber-100 rounded-xl p-6">
        <div className="flex gap-4">
          <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center flex-shrink-0">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></svg>
          </div>
          <div>
            <h4 className="text-lg font-bold text-amber-900 mb-1">Nota importante per la sicurezza</h4>
            <p className="text-slate-700 leading-relaxed">
              Per evitare che altri utilizzino il tuo assistente su domini non autorizzati, assicurati di configurare gli <strong>Origini Consentite (Domains)</strong> nella sezione <span className="font-semibold text-amber-900">Impostazioni &gt; Sicurezza</span>. Il widget funzionerà solo sui domini che inserirai in quella lista.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Integration;