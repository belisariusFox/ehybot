import React, { useState } from 'react';
import { BotConfig } from '../types';
import { Save } from 'lucide-react';
import { updateBot } from '../services/api';

interface BotSettingsProps {
  config: BotConfig;
  setConfig: React.Dispatch<React.SetStateAction<BotConfig>>;
  botId: string;
}

const BotSettings: React.FC<BotSettingsProps> = ({ config, setConfig, botId }) => {
  const [localConfig, setLocalConfig] = useState<BotConfig>(config);
  const [isSaved, setIsSaved] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    setError('');
    try {
      await updateBot(botId, {
        name: localConfig.name,
        description: localConfig.description,
        tone: localConfig.tone,
        system_instruction: localConfig.systemInstruction,
        theme_color: localConfig.themeColor,
      });
      setConfig(localConfig);
      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 2000);
    } catch (err: any) {
      setError(err.message || 'Errore durante il salvataggio');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-4xl">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Bot Settings</h1>
          <p className="text-slate-500">Customize how your bot behaves and looks.</p>
        </div>
        <button 
          onClick={handleSave}
          disabled={saving}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium transition-colors disabled:opacity-50"
        >
          <Save size={18} />
          {saving ? 'Salvataggio...' : isSaved ? 'Salvato!' : 'Salva Modifiche'}
        </button>
      </div>

      {error && (
        <div className="mb-4 bg-red-50 border border-red-200 rounded-lg p-4 text-red-700 text-sm">
          {error}
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm divide-y divide-slate-100">
        {/* General Settings */}
        <div className="p-6 space-y-6">
          <h2 className="text-lg font-bold text-slate-900">General Identity</h2>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">Bot Name</label>
              <input 
                type="text" 
                value={localConfig.name}
                onChange={(e) => setLocalConfig({...localConfig, name: e.target.value})}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">Tone of Voice</label>
              <select 
                value={localConfig.tone}
                onChange={(e) => setLocalConfig({...localConfig, tone: e.target.value as any})}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white"
              >
                <option value="formal">Formal & Professional</option>
                <option value="friendly">Friendly & Casual</option>
                <option value="technical">Technical & Precise</option>
                <option value="enthusiastic">Enthusiastic & Energetic</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Description (Internal)</label>
            <input 
              type="text" 
              value={localConfig.description}
              onChange={(e) => setLocalConfig({...localConfig, description: e.target.value})}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>
        </div>

        {/* Advanced Prompting */}
        <div className="p-6 space-y-6">
          <div>
            <h2 className="text-lg font-bold text-slate-900 mb-2">System Instruction (Prompt)</h2>
            <p className="text-sm text-slate-500 mb-4">Define the core rules and personality of your AI. This is injected into the LLM context.</p>
            <textarea 
              value={localConfig.systemInstruction}
              onChange={(e) => setLocalConfig({...localConfig, systemInstruction: e.target.value})}
              rows={6}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent font-mono text-sm"
            />
          </div>
        </div>

        {/* Widget Appearance */}
        <div className="p-6 space-y-6">
          <h2 className="text-lg font-bold text-slate-900">Widget Appearance</h2>
          <div className="flex items-center gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">Theme Color</label>
              <div className="flex gap-3">
                {['#2563eb', '#059669', '#dc2626', '#7c3aed', '#000000'].map((color) => (
                  <button 
                    key={color}
                    onClick={() => setLocalConfig({...localConfig, themeColor: color})}
                    className={`w-8 h-8 rounded-full border-2 ${localConfig.themeColor === color ? 'border-slate-900 scale-110' : 'border-transparent'}`}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </div>
            <div className="ml-auto p-4 bg-slate-50 rounded-lg border border-slate-200">
              <p className="text-xs text-slate-500 mb-2 uppercase tracking-wide font-semibold">Preview</p>
              <div className="flex gap-3 items-end">
                <div className="w-8 h-8 rounded-full" style={{ backgroundColor: localConfig.themeColor }}></div>
                <div className="bg-white p-3 rounded-lg rounded-bl-none border shadow-sm text-sm max-w-[150px]">
                  Hello! How can I help you today?
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BotSettings;