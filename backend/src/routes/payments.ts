import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { createStripeSession, isStripeConfigured, getStripeSession, verifyStripeWebhook } from '../services/stripe.js';
import { createPayPalOrder, isPayPalConfigured, capturePayPalOrder, getPayPalOrder, verifyPayPalWebhook } from '../services/paypal.js';
import { getCompanyByOwner } from '../services/companies.js';

interface PaymentBody {
    planId: string;
}

interface CaptureBody {
    orderId: string;
}

interface VerifyBody {
    sessionId?: string;
    orderId?: string;
    provider: 'stripe' | 'paypal';
}

export async function paymentsRoutes(app: FastifyInstance) {
    
    // GET - Controlla quali provider sono configurati
    app.get('/api/payments/providers', async (req: FastifyRequest, reply: FastifyReply) => {
        return {
            stripe: isStripeConfigured(),
            paypal: isPayPalConfigured(),
        };
    });

    // POST - Crea sessione Stripe Checkout
    app.post('/api/payments/stripe/create-session', {
        preHandler: [app.authenticate],
    }, async (req: FastifyRequest, reply: FastifyReply) => {
        const { planId } = req.body as PaymentBody;
        const userId = (req.user as any).userId;

        if (!isStripeConfigured()) {
            return reply.status(503).send({ error: 'Stripe non è configurato' });
        }

        if (!planId || !['basic', 'premium'].includes(planId)) {
            return reply.status(400).send({ error: 'Piano non valido' });
        }

        try {
            // Ottieni company dell'utente
            const company = await getCompanyByOwner(userId);
            if (!company) {
                return reply.status(404).send({ error: 'Company non trovata' });
            }

            const { url, sessionId } = await createStripeSession(planId, userId, company.id);
            return reply.send({ url, sessionId });
        } catch (err: any) {
            app.log.error(err);
            return reply.status(500).send({ error: err.message || 'Errore creazione sessione Stripe' });
        }
    });

    // POST - Crea ordine PayPal
    app.post('/api/payments/paypal/create-order', {
        preHandler: [app.authenticate],
    }, async (req: FastifyRequest, reply: FastifyReply) => {
        const { planId } = req.body as PaymentBody;
        const userId = (req.user as any).userId;

        if (!isPayPalConfigured()) {
            return reply.status(503).send({ error: 'PayPal non è configurato' });
        }

        if (!planId || !['basic', 'premium'].includes(planId)) {
            return reply.status(400).send({ error: 'Piano non valido' });
        }

        try {
            const company = await getCompanyByOwner(userId);
            if (!company) {
                return reply.status(404).send({ error: 'Company non trovata' });
            }

            const { url, orderId } = await createPayPalOrder(planId, userId, company.id);
            return reply.send({ url, orderId });
        } catch (err: any) {
            app.log.error(err);
            return reply.status(500).send({ error: err.message || 'Errore creazione ordine PayPal' });
        }
    });

    // POST - Cattura ordine PayPal (chiamato dal frontend dopo approvazione)
    app.post('/api/payments/paypal/capture', {
        preHandler: [app.authenticate],
    }, async (req: FastifyRequest, reply: FastifyReply) => {
        const { orderId } = req.body as CaptureBody;

        if (!orderId) {
            return reply.status(400).send({ error: 'orderId richiesto' });
        }

        try {
            const result = await capturePayPalOrder(orderId);
            if (result.success) {
                return reply.send({ 
                    success: true, 
                    message: 'Pagamento completato!',
                    planId: result.planId,
                });
            } else {
                return reply.status(400).send({ error: 'Cattura pagamento fallita' });
            }
        } catch (err: any) {
            app.log.error(err);
            return reply.status(500).send({ error: err.message || 'Errore cattura pagamento' });
        }
    });

    // POST - Verifica stato pagamento
    app.post('/api/payments/verify', {
        preHandler: [app.authenticate],
    }, async (req: FastifyRequest, reply: FastifyReply) => {
        const { sessionId, orderId, provider } = req.body as VerifyBody;

        try {
            if (provider === 'stripe' && sessionId) {
                const session = await getStripeSession(sessionId);
                return reply.send({
                    provider: 'stripe',
                    status: session.status,
                    planId: session.planId,
                    amountPaid: session.amountPaid,
                });
            } else if (provider === 'paypal' && orderId) {
                const order = await getPayPalOrder(orderId);
                return reply.send({
                    provider: 'paypal',
                    status: order.status === 'COMPLETED' ? 'success' : order.status.toLowerCase(),
                    planId: order.planId,
                });
            } else {
                return reply.status(400).send({ error: 'Parametri mancanti' });
            }
        } catch (err: any) {
            app.log.error(err);
            return reply.status(500).send({ error: err.message || 'Errore verifica pagamento' });
        }
    });

    // POST - Webhook Stripe (senza auth, raw body)
    app.post('/api/payments/webhook/stripe', {
        config: {
            rawBody: true,
        },
    }, async (req: FastifyRequest, reply: FastifyReply) => {
        const signature = req.headers['stripe-signature'] as string;
        
        if (!signature) {
            return reply.status(400).send({ error: 'Missing stripe-signature header' });
        }

        try {
            // Fastify con rawBody plugin
            const rawBody = (req as any).rawBody || JSON.stringify(req.body);
            await verifyStripeWebhook(rawBody, signature);
            return reply.send({ received: true });
        } catch (err: any) {
            app.log.error('Stripe webhook error:', err);
            return reply.status(400).send({ error: 'Webhook verification failed' });
        }
    });

    // POST - Webhook PayPal
    app.post('/api/payments/webhook/paypal', async (req: FastifyRequest, reply: FastifyReply) => {
        try {
            await verifyPayPalWebhook(JSON.stringify(req.body), req.headers);
            return reply.send({ received: true });
        } catch (err: any) {
            app.log.error('PayPal webhook error:', err);
            return reply.status(400).send({ error: 'Webhook verification failed' });
        }
    });
}
