import React, { useState, useEffect } from 'react';
import { Check, Zap, Rocket, Star, Shield, ArrowLeft, Loader2 } from 'lucide-react';
import { getPlans, updatePlan, getCurrentPlan, Plan, CurrentPlan } from '../services/api';
import { Link, useNavigate } from 'react-router-dom';

const Upgrade: React.FC = () => {
    const [plans, setPlans] = useState<Plan[]>([]);
    const [currentPlan, setCurrentPlan] = useState<CurrentPlan | null>(null);
    const [loading, setLoading] = useState(true);
    const [updating, setUpdating] = useState<string | null>(null);
    const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);
    const navigate = useNavigate();

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        setLoading(true);
        try {
            const [plansData, currentPlanData] = await Promise.all([
                getPlans(),
                getCurrentPlan()
            ]);
            setPlans(plansData.plans);
            setCurrentPlan(currentPlanData);
        } catch (err: any) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const handleUpgrade = async (planId: string) => {
        if (planId === currentPlan?.plan) return;

        setUpdating(planId);
        setMessage(null);
        try {
            await updatePlan(planId);
            setMessage({ type: 'success', text: `Passaggio al piano ${planId} completato!` });
            setTimeout(() => navigate('/settings'), 1500);
        } catch (err: any) {
            setMessage({ type: 'error', text: err.message || 'Errore durante l\'aggiornamento' });
        } finally {
            setUpdating(null);
        }
    };

    if (loading) return (
        <div className="min-h-[60vh] flex flex-col items-center justify-center space-y-4">
            <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
            <span className="text-slate-500 font-medium">Caricamento soluzioni...</span>
        </div>
    );

    return (
        <div className="max-w-6xl mx-auto pb-20">
            <div className="flex items-center justify-between mb-8">
                <Link to="/settings" className="flex items-center gap-2 text-slate-500 hover:text-slate-800 transition-colors font-medium">
                    <ArrowLeft size={18} /> Torna alle impostazioni
                </Link>
            </div>

            <div className="text-center mb-12">
                <h1 className="text-4xl font-extrabold text-slate-900 tracking-tight sm:text-5xl mb-4">
                    Potenzia il tuo assistente AI
                </h1>
                <p className="max-w-2xl mx-auto text-xl text-slate-500">
                    Scegli la soluzione più adatta alla scala della tua azienda e sblocca potenza di calcolo superiore.
                </p>
            </div>

            {message && (
                <div className={`mb-8 p-4 rounded-xl flex items-center justify-center gap-3 animate-in fade-in slide-in-from-top-4 ${message.type === 'success' ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-red-50 text-red-700 border border-red-200'
                    }`}>
                    <Check size={20} />
                    <span className="font-bold">{message.text}</span>
                </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                {plans.map((plan) => (
                    <div
                        key={plan.id}
                        className={`flex flex-col rounded-3xl p-8 transition-all relative ${plan.recommended
                            ? 'bg-slate-900 text-white shadow-2xl shadow-blue-500/10 scale-105 ring-4 ring-blue-500/20 z-10'
                            : 'bg-white text-slate-900 border border-slate-200 hover:border-blue-500/50 shadow-sm'
                            }`}
                    >
                        {plan.recommended && (
                            <div className="absolute top-0 right-1/2 translate-x-1/2 -translate-y-1/2 bg-blue-600 text-white text-[10px] font-black px-4 py-1.5 rounded-full tracking-widest uppercase shadow-xl">
                                RACCOMANDATO
                            </div>
                        )}

                        <div className="mb-8">
                            <h3 className={`text-xl font-bold mb-2 ${plan.recommended ? 'text-blue-400' : 'text-slate-900'}`}>{plan.name}</h3>
                            <div className="flex items-baseline gap-1">
                                <span className="text-4xl font-black">
                                    {plan.price === 0 ? 'Gratuito' : plan.price !== null ? `€${plan.price}` : 'Custom'}
                                </span>
                                {plan.price !== 0 && plan.price !== null && <span className={`text-sm ${plan.recommended ? 'text-slate-400' : 'text-slate-500'}`}>/mese</span>}
                            </div>
                        </div>

                        <ul className="space-y-4 mb-10 flex-1">
                            {plan.features.map((feature, i) => (
                                <li key={i} className="flex items-start gap-3">
                                    <div className={`p-1 rounded-full mt-0.5 ${plan.recommended ? 'bg-blue-500/20 text-blue-400' : 'bg-green-100 text-green-600'}`}>
                                        <Check size={14} />
                                    </div>
                                    <span className={`text-sm ${plan.recommended ? 'text-slate-300' : 'text-slate-600'}`}>{feature}</span>
                                </li>
                            ))}
                        </ul>

                        <button
                            onClick={() => handleUpgrade(plan.id)}
                            disabled={updating !== null || plan.id === currentPlan?.plan}
                            className={`w-full py-4 px-6 rounded-2xl font-bold transition-all relative overflow-hidden group ${plan.id === currentPlan?.plan
                                ? 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200'
                                : plan.recommended
                                    ? 'bg-blue-600 text-white hover:bg-blue-500 active:scale-95'
                                    : 'bg-slate-900 text-white hover:bg-black active:scale-95'
                                }`}
                        >
                            {updating === plan.id ? (
                                <Loader2 className="w-5 h-5 animate-spin mx-auto" />
                            ) : plan.id === currentPlan?.plan ? (
                                'Piano Attuale'
                            ) : (
                                <>
                                    <span className="relative z-10">Scegli {plan.name}</span>
                                    <div className="absolute inset-0 bg-white/10 translate-y-full group-hover:translate-y-0 transition-transform duration-300"></div>
                                </>
                            )}
                        </button>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default Upgrade;
