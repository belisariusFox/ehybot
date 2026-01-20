import React, { useState, useEffect } from 'react';
import { Check, Zap, Rocket, Star, Shield, ArrowLeft, Loader2, CreditCard, X } from 'lucide-react';
import { getPlans, getCurrentPlan, Plan, CurrentPlan, getPaymentProviders, createStripeSession, createPayPalOrder, PaymentProviders } from '../services/api';
import { Link, useNavigate } from 'react-router-dom';

// PayPal icon SVG component
const PayPalIcon = () => (
    <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor">
        <path d="M7.076 21.337H2.47a.641.641 0 0 1-.633-.74L4.944.901C5.026.382 5.474 0 5.998 0h7.46c2.57 0 4.578.543 5.69 1.81 1.01 1.15 1.304 2.42 1.012 4.287-.023.143-.047.288-.077.437-.983 5.05-4.349 6.797-8.647 6.797H9.048c-.528 0-.978.383-1.06.9l-.778 4.963a.657.657 0 0 1-.134.143zM19.167 6.084c-.014.09-.03.18-.047.27-.853 4.39-3.778 5.905-7.512 5.905H9.221a1.32 1.32 0 0 0-1.305 1.11l-1.012 6.42-.287 1.82a.641.641 0 0 0 .633.74h3.573c.46 0 .851-.334.923-.788l.038-.2.731-4.64.047-.256a.93.93 0 0 1 .919-.787h.58c3.749 0 6.683-1.523 7.54-5.926.357-1.84.173-3.378-.773-4.457a3.72 3.72 0 0 0-1.064-.811z"/>
    </svg>
);

const Upgrade: React.FC = () => {
    const [plans, setPlans] = useState<Plan[]>([]);
    const [currentPlan, setCurrentPlan] = useState<CurrentPlan | null>(null);
    const [loading, setLoading] = useState(true);
    const [updating, setUpdating] = useState<string | null>(null);
    const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);
    const [providers, setProviders] = useState<PaymentProviders | null>(null);
    const [showPaymentModal, setShowPaymentModal] = useState(false);
    const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null);
    const navigate = useNavigate();

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        setLoading(true);
        try {
            const [plansData, currentPlanData, providersData] = await Promise.all([
                getPlans(),
                getCurrentPlan(),
                getPaymentProviders().catch(() => ({ stripe: false, paypal: false })),
            ]);
            setPlans(plansData.plans);
            setCurrentPlan(currentPlanData);
            setProviders(providersData);
        } catch (err: any) {
            console.error(err);
            setMessage({ type: 'error', text: 'Errore nel caricamento dei piani' });
        } finally {
            setLoading(false);
        }
    };

    const handleUpgrade = (plan: Plan) => {
        if (plan.id === currentPlan?.plan) return;
        if (plan.contactSales) {
            // Per enterprise, apri email
            window.location.href = 'mailto:sales@ehybot.com?subject=Richiesta%20Piano%20Enterprise';
            return;
        }
        if (plan.price === 0) {
            // Downgrade a free non richiede pagamento
            setMessage({ type: 'error', text: 'Il downgrade al piano gratuito non è ancora supportato. Contatta il supporto.' });
            return;
        }
        
        setSelectedPlan(plan);
        setShowPaymentModal(true);
    };

    const handlePayment = async (method: 'stripe' | 'paypal') => {
        if (!selectedPlan) return;
        
        setUpdating(selectedPlan.id);
        setMessage(null);
        
        try {
            if (method === 'stripe') {
                const result = await createStripeSession(selectedPlan.id);
                // Redirect to Stripe Checkout
                window.location.href = result.url;
            } else {
                const result = await createPayPalOrder(selectedPlan.id);
                // Redirect to PayPal
                window.location.href = result.url;
            }
        } catch (err: any) {
            setMessage({ type: 'error', text: err.message || 'Errore durante la creazione del pagamento' });
            setUpdating(null);
            setShowPaymentModal(false);
        }
    };

    if (loading) return (
        <div className="min-h-[60vh] flex flex-col items-center justify-center space-y-4">
            <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
            <span className="text-slate-500 font-medium">Caricamento soluzioni...</span>
        </div>
    );

    const noProvidersConfigured = providers && !providers.stripe && !providers.paypal;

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

            {noProvidersConfigured && (
                <div className="mb-8 p-4 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-center">
                    <p className="font-medium">⚠️ Sistema di pagamento non configurato</p>
                    <p className="text-sm mt-1">Contatta l'amministratore per configurare Stripe o PayPal.</p>
                </div>
            )}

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
                            onClick={() => handleUpgrade(plan)}
                            disabled={updating !== null || plan.id === currentPlan?.plan || (noProvidersConfigured && plan.price !== 0 && !plan.contactSales)}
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
                            ) : plan.contactSales ? (
                                'Contattaci'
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

            {/* Payment Method Modal */}
            {showPaymentModal && selectedPlan && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 animate-in zoom-in-95 duration-200">
                        <div className="flex items-center justify-between mb-6">
                            <h2 className="text-xl font-bold text-slate-900">Scegli metodo di pagamento</h2>
                            <button 
                                onClick={() => { setShowPaymentModal(false); setSelectedPlan(null); }}
                                className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
                            >
                                <X size={20} className="text-slate-500" />
                            </button>
                        </div>

                        <div className="mb-6 p-4 bg-slate-50 rounded-xl">
                            <div className="flex justify-between items-center">
                                <span className="text-slate-600">Piano selezionato:</span>
                                <span className="font-bold text-slate-900">{selectedPlan.name}</span>
                            </div>
                            <div className="flex justify-between items-center mt-2">
                                <span className="text-slate-600">Totale:</span>
                                <span className="text-2xl font-black text-slate-900">€{selectedPlan.price}/mese</span>
                            </div>
                        </div>

                        <div className="space-y-3">
                            {providers?.stripe && (
                                <button
                                    onClick={() => handlePayment('stripe')}
                                    disabled={updating !== null}
                                    className="w-full flex items-center justify-center gap-3 bg-slate-900 text-white py-4 px-6 rounded-xl font-semibold hover:bg-slate-800 transition-colors disabled:opacity-50"
                                >
                                    {updating === selectedPlan.id ? (
                                        <Loader2 className="w-5 h-5 animate-spin" />
                                    ) : (
                                        <>
                                            <CreditCard className="w-5 h-5" />
                                            Paga con Carta
                                        </>
                                    )}
                                </button>
                            )}
                            
                            {providers?.paypal && (
                                <button
                                    onClick={() => handlePayment('paypal')}
                                    disabled={updating !== null}
                                    className="w-full flex items-center justify-center gap-3 bg-[#0070BA] text-white py-4 px-6 rounded-xl font-semibold hover:bg-[#003087] transition-colors disabled:opacity-50"
                                >
                                    {updating === selectedPlan.id ? (
                                        <Loader2 className="w-5 h-5 animate-spin" />
                                    ) : (
                                        <>
                                            <PayPalIcon />
                                            Paga con PayPal
                                        </>
                                    )}
                                </button>
                            )}
                        </div>

                        <p className="text-center text-xs text-slate-500 mt-4">
                            🔒 Pagamento sicuro • I tuoi dati sono protetti
                        </p>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Upgrade;
