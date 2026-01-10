import { FastifyRequest, FastifyReply } from 'fastify';
import { getCompanyByOwner, getCompanyById } from '../services/companies.js';
import { isPlanCompatibleWithProvider, AIProvider } from '../services/aiProvider.js';
import db from '../db/client.js';

// DeepSeek trial configuration
export const DEEPSEEK_TRIAL_LIMIT = 10;

interface ProviderGuardOptions {
    allowTrial?: boolean;  // Allow trial usage for basic users
    trialLimit?: number;   // Override default trial limit
}

/**
 * Get company from request
 */
async function getCompanyFromRequest(request: FastifyRequest): Promise<any | null> {
    const user = request.user as any;

    if (user.companyId) {
        return await getCompanyById(user.companyId);
    }

    if (user.userId) {
        return await getCompanyByOwner(user.userId);
    }

    return null;
}

/**
 * Track DeepSeek trial usage for a company
 */
async function getDeepSeekTrialUsage(companyId: string): Promise<number> {
    const result = await db.query(
        `SELECT COUNT(*) as count 
         FROM conversations c
         JOIN bots b ON c.bot_id = b.id
         JOIN companies co ON b.company_id = co.id
         WHERE co.id = $1 
         AND co.plan = 'basic'
         AND c.created_at >= co.billing_cycle_start`,
        [companyId]
    );
    return parseInt(result.rows[0]?.count || '0', 10);
}

/**
 * Middleware factory: Require specific AI provider access
 */
export function requireProvider(
    provider: AIProvider,
    options: ProviderGuardOptions = {}
) {
    const { allowTrial = true, trialLimit = DEEPSEEK_TRIAL_LIMIT } = options;

    return async function providerGuardMiddleware(
        request: FastifyRequest,
        reply: FastifyReply
    ) {
        const company = await getCompanyFromRequest(request);

        if (!company) {
            return reply.code(404).send({
                error: 'COMPANY_NOT_FOUND',
                message: 'Nessuna azienda associata a questo account',
            });
        }

        const currentPlan = company.plan;
        const isCompatible = isPlanCompatibleWithProvider(currentPlan, provider);

        if (!isCompatible) {
            // Check if trial is available for DeepSeek
            if (provider === 'deepseek' && allowTrial && currentPlan === 'basic') {
                const trialUsage = await getDeepSeekTrialUsage(company.id);

                if (trialUsage < trialLimit) {
                    // Allow trial usage
                    (request as any).company = company;
                    (request as any).providerTrial = {
                        active: true,
                        used: trialUsage,
                        remaining: trialLimit - trialUsage,
                        limit: trialLimit,
                    };

                    // Add trial warning header
                    reply.header('X-Provider-Trial', 'true');
                    reply.header('X-Trial-Remaining', String(trialLimit - trialUsage - 1));

                    return; // Continue with request
                }

                // Trial exhausted
                return reply.code(403).send({
                    error: 'TRIAL_EXPIRED',
                    provider,
                    message: `Hai esaurito le ${trialLimit} prove gratuite di DeepSeek. Passa a Premium per continuare.`,
                    trialUsed: trialUsage,
                    trialLimit,
                    currentPlan,
                    upgradeRequired: true,
                    upgradeUrl: '/dashboard/upgrade',
                    pricing: {
                        plan: 'premium',
                        price: 8.98,
                        currency: 'EUR',
                        interval: 'month',
                        savings: 'Solo +€1.99/mese rispetto al piano Basic',
                    },
                });
            }

            // No trial available or not DeepSeek
            return reply.code(403).send({
                error: 'PROVIDER_LOCKED',
                provider,
                message: getProviderLockedMessage(provider),
                currentPlan,
                requiredPlan: getRequiredPlanForProvider(provider),
                upgradeRequired: true,
                upgradeUrl: '/dashboard/upgrade',
                features: getProviderFeatures(provider),
            });
        }

        // Provider is compatible with plan
        (request as any).company = company;
        (request as any).aiProvider = company.ai_provider || provider;
    };
}

/**
 * Middleware to validate provider selection in request body
 */
export function validateProviderSelection() {
    return async function validateProviderMiddleware(
        request: FastifyRequest,
        reply: FastifyReply
    ) {
        const body = request.body as any;
        const requestedProvider = body?.aiProvider || body?.provider;

        if (!requestedProvider) {
            return; // No provider specified, use default
        }

        if (!['groq', 'deepseek'].includes(requestedProvider)) {
            return reply.code(400).send({
                error: 'INVALID_PROVIDER',
                message: `Provider '${requestedProvider}' non valido. Usa 'groq' o 'deepseek'.`,
                validProviders: ['groq', 'deepseek'],
            });
        }

        const company = await getCompanyFromRequest(request);

        if (!company) {
            return reply.code(404).send({
                error: 'COMPANY_NOT_FOUND',
                message: 'Nessuna azienda associata a questo account',
            });
        }

        if (!isPlanCompatibleWithProvider(company.plan, requestedProvider)) {
            return reply.code(403).send({
                error: 'PROVIDER_NOT_AVAILABLE',
                provider: requestedProvider,
                message: `Il provider '${requestedProvider}' non è disponibile per il piano ${company.plan}.`,
                currentPlan: company.plan,
                upgradeRequired: true,
                upgradeUrl: '/dashboard/upgrade',
            });
        }

        (request as any).company = company;
        (request as any).selectedProvider = requestedProvider;
    };
}

/**
 * Get user-friendly message for locked provider
 */
function getProviderLockedMessage(provider: AIProvider): string {
    if (provider === 'deepseek') {
        return 'DeepSeek AI offre risposte più accurate e reasoning avanzato. Disponibile dal piano Premium.';
    }
    return `Il provider ${provider} non è disponibile per il tuo piano attuale.`;
}

/**
 * Get required plan for a provider
 */
function getRequiredPlanForProvider(provider: AIProvider): string {
    if (provider === 'deepseek') {
        return 'premium';
    }
    return 'basic';
}

/**
 * Get feature list for a provider
 */
function getProviderFeatures(provider: AIProvider): string[] {
    if (provider === 'deepseek') {
        return [
            'Modello DeepSeek Chat ottimizzato',
            'Reasoning avanzato per query complesse',
            'Migliore comprensione del contesto',
            'Supporto multilingue superiore',
            'Risposte più accurate per domini tecnici',
        ];
    }
    return [
        'Modello Llama 3.3 70B',
        'Risposte veloci',
        'Ottimo per uso generale',
    ];
}

export default {
    requireProvider,
    validateProviderSelection,
    DEEPSEEK_TRIAL_LIMIT,
};
