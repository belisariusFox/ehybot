import React, { useState, useEffect } from 'react';
import { CreditCard, Zap, Check, AlertCircle, Cpu, MessageCircle, BarChart3, ArrowRight } from 'lucide-react';
import { getCurrentPlan, getPlans, updatePlan, switchProvider, CurrentPlan, Plan } from '../services/api';
import { Link } from 'react-router-dom';

const Settings: React.FC = () => {
    const [currentPlan, setCurrentPlan] = useState<CurrentPlan | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [switchingProvider, setSwitchingProvider] = useState(false);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        setLoading(true);
        try {
            const planData = await getCurrentPlan();
            setCurrentPlan(planData);
        } catch (err: any) {
            setError(err.message || 'Errore durante il caricamento');
        } finally {
            setLoading(false);
        }
    };

    const handleSwitchProvider = async (provider: 'groq' | 'deepseek') => {
        if (provider === currentPlan?.aiProvider) return;

        setSwitchingProvider(true);
        try {
            await switchProvider(provider);
            await loadData();
        } catch (err: any) {
            setError(err.message || 'Errore durante il cambio provider');
        } finally {
            setSwitchingProvider(false);
        }
    };

    if (loading) return <div className="p-8 text-center text-slate-500">Caricamento impostazioni...</div>;

    const usagePercentage = currentPlan ? Math.round((currentPlan.usedMessages / currentPlan.monthlyLimit) * 100) : 0;

    return (
        <div className="space-y-8 pb-12">
            <div>
                <h1 className="text-3xl font-bold text-slate-900 tracking-tight">Impostazioni e Abbonamento</h1>
                <p className="text-slate-500 mt-1">Gestisci il tuo piano, i limiti e le configurazioni AI aziendali</p>
            </div>

            {error && (
                <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-red-700 flex items-center gap-3">
                    <AlertCircle size={20} />
                    <span className="text-sm font-medium">{error}</span>
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Piano Corrente */}
                <div className="lg:col-span-2 space-y-8">
                    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                        <div className="p-6 border-b border-slate-100 flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
                                    <Zap size={20} />
                                </div>
                                <div>
                                    <h2 className="text-lg font-semibold text-slate-800">Il tuo piano attuale</h2>
                                    <p className="text-sm text-slate-500 capitalize">{currentPlan?.plan} Plan</p>
                                </div>
                            </div>
                            <Link
                                to="/upgrade"
                                className="inline-flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-xl font-semibold text-sm hover:bg-blue-700 transition-all shadow-lg shadow-blue-500/10"
                            >
                                Cambia Piano <ArrowRight size={16} />
                            </Link>
                        </div>

                        <div className="p-8">
                            <div className="flex items-end gap-3 mb-8">
                                <span className="text-4xl font-bold text-slate-900">€{currentPlan?.pricing.monthly}</span>
                                <span className="text-slate-500 mb-1">/mese</span>
                            </div>

                            <div className="space-y-6">
                                <div>
                                    <div className="flex items-center justify-between mb-2">
                                        <span className="text-sm font-medium text-slate-700">Utilizzo Messaggi</span>
                                        <span className="text-sm font-medium text-slate-900">{currentPlan?.usedMessages.toLocaleString()} / {currentPlan?.monthlyLimit.toLocaleString()}</span>
                                    </div>
                                    <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                                        <div
                                            className={`h-full rounded-full transition-all duration-500 ${usagePercentage > 90 ? 'bg-red-500' : usagePercentage > 70 ? 'bg-orange-500' : 'bg-blue-600'
                                                }`}
                                            style={{ width: `${Math.min(usagePercentage, 100)}%` }}
                                        />
                                    </div>
                                    <p className="text-xs text-slate-500 mt-2">
                                        Il limite si resetta il prossimo ciclo di fatturazione.
                                    </p>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-slate-100">
                                    <div className="flex items-center gap-3 text-slate-700">
                                        <div className="p-1.5 bg-green-50 text-green-600 rounded-full">
                                            <Check size={14} />
                                        </div>
                                        <span className="text-sm">Knowledge Base inclusa</span>
                                    </div>
                                    <div className="flex items-center gap-3 text-slate-700">
                                        <div className="p-1.5 bg-green-50 text-green-600 rounded-full">
                                            <Check size={14} />
                                        </div>
                                        <span className="text-sm">Website Crawler attivo</span>
                                    </div>
                                    <div className="flex items-center gap-3 text-slate-700">
                                        <div className="p-1.5 bg-green-50 text-green-600 rounded-full">
                                            <Check size={14} />
                                        </div>
                                        <span className="text-sm">Supporto {currentPlan?.plan === 'basic' ? 'Email' : 'Prioritario'}</span>
                                    </div>
                                    <div className="flex items-center gap-3 text-slate-700">
                                        <div className="p-1.5 bg-green-50 text-green-600 rounded-full">
                                            <Check size={14} />
                                        </div>
                                        <span className="text-sm">{currentPlan?.plan === 'basic' ? 'Analytics Base' : 'Analytics Avanzate'}</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Configurazione AI Provider */}
                    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                        <div className="p-6 border-b border-slate-100 flex items-center gap-3">
                            <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
                                <Cpu size={20} />
                            </div>
                            <h2 className="text-lg font-semibold text-slate-800">Modello AI Predefinito</h2>
                        </div>
                        <div className="p-8">
                            <p className="text-slate-600 text-sm mb-6">
                                Scegli quale modello AI alimentare il tuo chatbot. I modelli Premium offrono maggiore accuratezza e capacità di ragionamento.
                            </p>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <button
                                    onClick={() => handleSwitchProvider('groq')}
                                    disabled={switchingProvider}
                                    className={`p-5 rounded-2xl border-2 text-left transition-all relative overflow-hidden group ${currentPlan?.aiProvider === 'groq'
                                        ? 'border-blue-600 bg-blue-50/30 ring-4 ring-blue-500/10'
                                        : 'border-slate-100 bg-white hover:border-slate-300'
                                        }`}
                                >
                                    <div className="flex items-center justify-between mb-3">
                                        <span className={`font-bold ${currentPlan?.aiProvider === 'groq' ? 'text-blue-700' : 'text-slate-900'}`}>Groq AI</span>
                                        {currentPlan?.aiProvider === 'groq' && <div className="p-1 bg-blue-600 text-white rounded-full"><Check size={12} /></div>}
                                    </div>
                                    <p className="text-xs text-slate-500 leading-relaxed mb-3">
                                        Modello Llama 3.3. Estremamente veloce, ideale per risposte rapide e compiti semplici. InclusO in tutti i piani.
                                    </p>
                                    <div className="flex items-center gap-2">
                                        <span className="text-[10px] font-bold px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full tracking-wider uppercase">ULTRA FAST</span>
                                    </div>
                                </button>

                                <button
                                    onClick={() => handleSwitchProvider('deepseek')}
                                    disabled={switchingProvider || currentPlan?.plan === 'basic'}
                                    className={`p-5 rounded-2xl border-2 text-left transition-all relative overflow-hidden group ${currentPlan?.aiProvider === 'deepseek'
                                        ? 'border-indigo-600 bg-indigo-50/30 ring-4 ring-indigo-500/10'
                                        : currentPlan?.plan === 'basic'
                                            ? 'border-slate-50 bg-slate-50/50 cursor-not-allowed grayscale'
                                            : 'border-slate-100 bg-white hover:border-slate-300'
                                        }`}
                                >
                                    <div className="flex items-center justify-between mb-3">
                                        <span className={`font-bold ${currentPlan?.aiProvider === 'deepseek' ? 'text-indigo-700' : 'text-slate-900'}`}>DeepSeek Premium</span>
                                        {currentPlan?.aiProvider === 'deepseek' && <div className="p-1 bg-indigo-600 text-white rounded-full"><Check size={12} /></div>}
                                    </div>
                                    <p className="text-xs text-slate-500 leading-relaxed mb-3">
                                        Modello di ragionamento avanzato. Migliore gestione di query complesse e multilingua. Richiede Premium.
                                    </p>
                                    <div className="flex items-center gap-2">
                                        <span className="text-[10px] font-bold px-2 py-0.5 bg-indigo-100 text-indigo-700 rounded-full tracking-wider uppercase">REASONING</span>
                                        {currentPlan?.plan === 'basic' && (
                                            <span className="text-[10px] font-bold px-2 py-0.5 bg-amber-100 text-amber-700 rounded-full tracking-wider uppercase">LOCKED</span>
                                        )}
                                    </div>
                                    {currentPlan?.plan === 'basic' && (
                                        <div className="absolute inset-0 bg-white/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                            <div className="bg-white border border-slate-200 px-3 py-1.5 rounded-lg shadow-sm font-bold text-xs text-slate-900">
                                                Sblocca con Premium
                                            </div>
                                        </div>
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Informazioni Fatturazione / Supporto */}
                <div className="space-y-8">
                    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
                        <h3 className="text-sm font-bold text-slate-900 uppercase tracking-widest mb-4">Informazioni</h3>
                        <div className="space-y-4">
                            <div className="flex flex-col p-4 bg-slate-50 rounded-xl">
                                <span className="text-xs text-slate-500 mb-1">Stato Account</span>
                                <span className="text-sm font-bold text-green-600 flex items-center gap-1.5">
                                    <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse"></span>
                                    Attivo
                                </span>
                            </div>
                            <div className="flex flex-col p-4 bg-slate-50 rounded-xl">
                                <span className="text-xs text-slate-500 mb-1">Metodo Pagamento</span>
                                <span className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                    <CreditCard size={16} className="text-slate-400" />
                                    Visa •••• 4242
                                </span>
                            </div>
                            <div className="flex flex-col p-4 bg-slate-50 rounded-xl">
                                <span className="text-xs text-slate-500 mb-1">Prossimo Addebito</span>
                                <span className="text-sm font-bold text-slate-900">27 Gennaio 2026</span>
                            </div>
                        </div>
                    </div>

                    <div className="bg-blue-600 rounded-2xl shadow-lg shadow-blue-500/20 p-6 text-white text-center relative overflow-hidden group">
                        <div className="relative z-10">
                            <h3 className="text-lg font-bold mb-2">Supporto Aziendale</h3>
                            <p className="text-blue-100 text-sm mb-4">Hai bisogno di aiuto con la configurazione o cerchi un piano personalizzato?</p>
                            <button className="w-full bg-white text-blue-600 font-bold py-2.5 rounded-xl hover:bg-blue-50 transition-colors">
                                Contatta Supporto
                            </button>
                        </div>
                        <div className="absolute top-0 right-0 -mr-8 -mt-8 w-32 h-32 bg-blue-500 rounded-full blur-2xl opacity-50 group-hover:scale-150 transition-transform duration-700"></div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Settings;
