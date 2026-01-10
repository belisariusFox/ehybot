import { FastifyPluginAsync } from 'fastify';
import { updateCompanyPlan, updateAIProvider, getCompanyByOwner } from '../services/companies.js';
import { getProviderPricing, isPlanCompatibleWithProvider } from '../services/aiProvider.js';

const plansRoutes: FastifyPluginAsync = async (fastify) => {
    // Get available plans and pricing
    fastify.get('/plans', async (request, reply) => {
        return {
            plans: [
                {
                    id: 'free',
                    name: 'Free Plan',
                    price: 0,
                    currency: 'EUR',
                    interval: 'month',
                    features: [
                        '1,000 messages/month',
                        'Groq AI (llama-3.1-8b)',
                        'Knowledge base (limited)',
                        'Website crawler (1 per week)',
                    ],
                    aiProvider: 'groq',
                },
                {
                    id: 'basic',
                    name: 'Basic Plan',
                    price: 6.99,
                    currency: 'EUR',
                    interval: 'month',
                    features: [
                        '5,000 messages/month',
                        'Groq AI (llama-3.3-70b)',
                        'Knowledge base',
                        'Website crawler',
                        'Email support',
                    ],
                    aiProvider: 'groq',
                },
                // ...
                {
                    id: 'premium',
                    name: 'Premium Plan',
                    price: 8.98,
                    currency: 'EUR',
                    interval: 'month',
                    features: [
                        '10,000 messages/month',
                        'DeepSeek AI (premium model)',
                        'All Basic features',
                        'Priority support',
                        'Advanced analytics',
                    ],
                    aiProvider: 'deepseek',
                    recommended: true,
                },
                {
                    id: 'enterprise',
                    name: 'Enterprise Plan',
                    price: null, // Custom pricing
                    currency: 'EUR',
                    interval: 'month',
                    features: [
                        'Unlimited messages',
                        'DeepSeek AI',
                        'All Premium features',
                        'Dedicated support',
                        'Custom integrations',
                        'SLA guarantee',
                    ],
                    aiProvider: 'deepseek',
                    contactSales: true,
                },
            ],
        };
    });

    // Get current plan for a company
    fastify.get('/plans/current', {
        preHandler: [fastify.authenticate],
    }, async (request, reply) => {
        const userId = (request.user as any).userId;

        // Get company by owner
        const company = await getCompanyByOwner(userId);

        if (!company) {
            return reply.code(404).send({ error: 'Company not found' });
        }

        const pricing = getProviderPricing((company.ai_provider as 'groq' | 'deepseek') || 'groq', company.plan);

        return {
            plan: company.plan,
            aiProvider: company.ai_provider,
            monthlyLimit: company.monthly_limit,
            usedMessages: company.used_messages,
            pricing,
        };
    });

    // Update company plan
    fastify.post('/plans/update', {
        preHandler: [fastify.authenticate],
    }, async (request, reply) => {
        const userId = (request.user as any).userId;
        const { plan, aiProvider } = request.body as { plan: string; aiProvider?: 'groq' | 'deepseek' };

        // Validate plan
        if (!['basic', 'premium', 'enterprise'].includes(plan)) {
            return reply.code(400).send({ error: 'Invalid plan' });
        }

        // Validate AI provider compatibility
        if (aiProvider && !isPlanCompatibleWithProvider(plan, aiProvider)) {
            return reply.code(400).send({
                error: `AI provider '${aiProvider}' is not compatible with plan '${plan}'`
            });
        }

        // Get company by owner
        const company = await getCompanyByOwner(userId);

        if (!company) {
            return reply.code(404).send({ error: 'Company not found' });
        }

        const companyId = company.id;

        // Update plan
        const updatedCompany = await updateCompanyPlan(companyId, plan, aiProvider);

        return {
            success: true,
            company: updatedCompany,
        };
    });

    // Switch AI provider (if plan allows)
    fastify.post('/plans/switch-provider', {
        preHandler: [fastify.authenticate],
    }, async (request, reply) => {
        const userId = (request.user as any).userId;
        const { aiProvider } = request.body as { aiProvider: 'groq' | 'deepseek' };

        if (!aiProvider || !['groq', 'deepseek'].includes(aiProvider)) {
            return reply.code(400).send({ error: 'Invalid AI provider' });
        }

        // Get company
        const company = await getCompanyByOwner(userId);

        if (!company) {
            return reply.code(404).send({ error: 'Company not found' });
        }

        // Check compatibility
        if (!isPlanCompatibleWithProvider(company.plan, aiProvider)) {
            return reply.code(403).send({
                error: `Your current plan (${company.plan}) does not support ${aiProvider}. Please upgrade to Premium.`,
            });
        }

        // Update provider
        await updateAIProvider(company.id, aiProvider);

        return {
            success: true,
            aiProvider,
            message: `AI provider switched to ${aiProvider}`,
        };
    });
};

export default plansRoutes;
