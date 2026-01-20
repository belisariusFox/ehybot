import React, { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { CheckCircle, XCircle, Loader2, CreditCard, ArrowRight } from 'lucide-react';
import { verifyPayment, capturePayPalPayment } from '../services/api';

type PaymentStatus = 'loading' | 'success' | 'error' | 'cancelled';

const PaymentCallback: React.FC = () => {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const [status, setStatus] = useState<PaymentStatus>('loading');
    const [message, setMessage] = useState<string>('');
    const [planName, setPlanName] = useState<string>('');

    const provider = searchParams.get('provider') as 'stripe' | 'paypal' | null;
    const urlStatus = searchParams.get('status');
    const sessionId = searchParams.get('session_id');
    const token = searchParams.get('token'); // PayPal token
    const payerId = searchParams.get('PayerID'); // PayPal payer ID

    useEffect(() => {
        handlePaymentCallback();
    }, []);

    const handlePaymentCallback = async () => {
        // Check se cancellato
        if (urlStatus === 'cancelled') {
            setStatus('cancelled');
            setMessage('Il pagamento è stato annullato.');
            return;
        }

        if (!provider) {
            setStatus('error');
            setMessage('Provider di pagamento non specificato.');
            return;
        }

        try {
            if (provider === 'stripe' && sessionId) {
                // Verifica lo stato della sessione Stripe
                const result = await verifyPayment('stripe', sessionId);
                
                if (result.status === 'success' || result.status === 'paid') {
                    setStatus('success');
                    setPlanName(getPlanDisplayName(result.planId));
                    setMessage('Il pagamento è stato completato con successo!');
                } else if (result.status === 'cancelled' || result.status === 'expired') {
                    setStatus('cancelled');
                    setMessage('La sessione di pagamento è scaduta o è stata annullata.');
                } else {
                    setStatus('loading');
                    setMessage('Pagamento in elaborazione...');
                    // Riprova dopo qualche secondo
                    setTimeout(handlePaymentCallback, 3000);
                }
            } else if (provider === 'paypal' && token) {
                // PayPal: cattura il pagamento
                // Il token è l'order ID in PayPal
                const result = await capturePayPalPayment(token);
                
                if (result.success) {
                    setStatus('success');
                    setPlanName(getPlanDisplayName(result.planId));
                    setMessage('Il pagamento PayPal è stato completato con successo!');
                } else {
                    setStatus('error');
                    setMessage(result.message || 'Errore nella cattura del pagamento PayPal.');
                }
            } else if (urlStatus === 'success') {
                // Callback generico di successo
                setStatus('success');
                setMessage('Pagamento completato!');
            } else {
                setStatus('error');
                setMessage('Parametri di callback non validi.');
            }
        } catch (err: any) {
            console.error('Payment callback error:', err);
            setStatus('error');
            setMessage(err.message || 'Errore durante la verifica del pagamento.');
        }
    };

    const getPlanDisplayName = (planId: string | null | undefined): string => {
        const names: Record<string, string> = {
            basic: 'Basic',
            premium: 'Premium',
            enterprise: 'Enterprise',
        };
        return planId ? names[planId] || planId : '';
    };

    const getStatusIcon = () => {
        switch (status) {
            case 'loading':
                return <Loader2 className="w-16 h-16 text-blue-500 animate-spin" />;
            case 'success':
                return <CheckCircle className="w-16 h-16 text-green-500" />;
            case 'error':
                return <XCircle className="w-16 h-16 text-red-500" />;
            case 'cancelled':
                return <CreditCard className="w-16 h-16 text-orange-500" />;
        }
    };

    const getStatusTitle = () => {
        switch (status) {
            case 'loading':
                return 'Elaborazione pagamento...';
            case 'success':
                return 'Pagamento completato!';
            case 'error':
                return 'Errore nel pagamento';
            case 'cancelled':
                return 'Pagamento annullato';
        }
    };

    return (
        <div className="min-h-[70vh] flex items-center justify-center">
            <div className="max-w-md w-full mx-auto p-8">
                <div className="bg-white rounded-3xl shadow-xl border border-slate-200 p-8 text-center">
                    <div className="flex justify-center mb-6">
                        {getStatusIcon()}
                    </div>

                    <h1 className="text-2xl font-bold text-slate-900 mb-3">
                        {getStatusTitle()}
                    </h1>

                    {planName && status === 'success' && (
                        <div className="mb-4 inline-flex items-center gap-2 bg-green-50 text-green-700 px-4 py-2 rounded-full text-sm font-medium">
                            <CheckCircle className="w-4 h-4" />
                            Piano {planName} attivato
                        </div>
                    )}

                    <p className="text-slate-600 mb-8">
                        {message}
                    </p>

                    <div className="space-y-3">
                        {status === 'success' && (
                            <button
                                onClick={() => navigate('/dashboard')}
                                className="w-full flex items-center justify-center gap-2 bg-slate-900 text-white py-3 px-6 rounded-xl font-semibold hover:bg-slate-800 transition-colors"
                            >
                                Vai alla Dashboard
                                <ArrowRight className="w-4 h-4" />
                            </button>
                        )}

                        {(status === 'error' || status === 'cancelled') && (
                            <>
                                <button
                                    onClick={() => navigate('/upgrade')}
                                    className="w-full bg-blue-600 text-white py-3 px-6 rounded-xl font-semibold hover:bg-blue-500 transition-colors"
                                >
                                    Riprova
                                </button>
                                <button
                                    onClick={() => navigate('/settings')}
                                    className="w-full bg-slate-100 text-slate-700 py-3 px-6 rounded-xl font-semibold hover:bg-slate-200 transition-colors"
                                >
                                    Torna alle impostazioni
                                </button>
                            </>
                        )}

                        {status === 'loading' && (
                            <p className="text-sm text-slate-500">
                                Attendere prego, stiamo verificando il pagamento...
                            </p>
                        )}
                    </div>
                </div>

                {provider && (
                    <p className="text-center text-sm text-slate-400 mt-4">
                        Pagamento processato tramite {provider === 'stripe' ? 'Stripe' : 'PayPal'}
                    </p>
                )}
            </div>
        </div>
    );
};

export default PaymentCallback;
