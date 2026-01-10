import OpenAI from 'openai';
import Groq from 'groq-sdk';
import dotenv from 'dotenv';

dotenv.config();

// Type for AI provider
export type AIProvider = 'groq' | 'deepseek';

// Message format compatible with both providers
export interface AIMessage {
    role: 'system' | 'user' | 'assistant';
    content: string;
}

// Response format
export interface AIResponse {
    content: string;
    tokensUsed: number;
    provider: AIProvider;
    model: string;
}

// Initialize clients
const deepseekClient = new OpenAI({
    apiKey: process.env.DEEPSEEK_API_KEY!,
    baseURL: 'https://api.deepseek.com',
});

const groqClient = new Groq({
    apiKey: process.env.GROQ_API_KEY!,
});

// Model configuration
const MODELS = {
    groq: 'llama-3.3-70b-versatile',
    deepseek: 'deepseek-chat',
} as const;

// Plan to provider mapping
const PLAN_PROVIDERS: Record<string, AIProvider> = {
    basic: 'groq',      // €6.99/month
    premium: 'deepseek', // €8.98/month (€6.99 + €1.99)
    enterprise: 'deepseek', // Custom pricing
};

/**
 * Get AI provider based on company plan
 */
export function getProviderForPlan(plan: string, aiProvider?: string): AIProvider {
    // If aiProvider is explicitly set, use it
    if (aiProvider === 'groq' || aiProvider === 'deepseek') {
        return aiProvider;
    }
    // Otherwise use plan default
    return PLAN_PROVIDERS[plan] || 'groq';
}

// Retry con exponential backoff
async function withRetry<T>(
    fn: () => Promise<T>,
    maxRetries: number = 3,
    baseDelay: number = 1000
): Promise<T> {
    let lastError: Error | undefined;

    for (let attempt = 0; attempt < maxRetries; attempt++) {
        try {
            return await fn();
        } catch (error: any) {
            lastError = error;

            // Non fare retry su errori di autenticazione o rate limit permanente
            if (error.status === 401 || error.status === 403) {
                throw error;
            }

            // Rate limit: aspetta e riprova
            if (error.status === 429) {
                const retryAfterSec = parseInt(error.headers?.['retry-after'] || '5');
                const waitMs = retryAfterSec * 1000;

                // Se l'attesa è troppo lunga (es > 10s), meglio fallire che bloccare la richiesta
                if (retryAfterSec > 10) {
                    console.log(`⚠️ Rate limit too long (${retryAfterSec}s), failing request.`);
                    throw error;
                }

                console.log(`⏳ Rate limited, waiting ${waitMs}ms...`);
                await new Promise(resolve => setTimeout(resolve, waitMs));
                continue;
            }

            // Exponential backoff per altri errori
            if (attempt < maxRetries - 1) {
                const delay = baseDelay * Math.pow(2, attempt);
                console.log(`⚠️ Attempt ${attempt + 1} failed, retrying in ${delay}ms...`);
                await new Promise(resolve => setTimeout(resolve, delay));
            }
        }
    }

    throw lastError || new Error('All retry attempts failed');
}

/**
 * Generate chat completion using the appropriate provider
 */
export async function generateChatCompletion(
    provider: AIProvider,
    messages: AIMessage[],
    temperature: number = 0.7,
    overrideModel?: string
): Promise<AIResponse> {
    try {
        if (provider === 'deepseek') {
            return await withRetry(() => generateWithDeepSeek(messages, temperature, overrideModel));
        } else {
            return await withRetry(() => generateWithGroq(messages, temperature, overrideModel));
        }
    } catch (error) {
        console.error(`Error with ${provider} provider:`, error);
        // Fallback to Groq if DeepSeek fails
        if (provider === 'deepseek') {
            console.log('Falling back to Groq...');
            return await withRetry(() => generateWithGroq(messages, temperature));
        }
        throw error;
    }
}

/**
 * Generate response using DeepSeek
 */
async function generateWithDeepSeek(
    messages: AIMessage[],
    temperature: number,
    overrideModel?: string
): Promise<AIResponse> {
    const model = overrideModel || MODELS.deepseek;
    const result = await deepseekClient.chat.completions.create({
        model: model,
        messages: messages as any,
        temperature,
    });

    return {
        content: result.choices[0]?.message?.content || '',
        tokensUsed: result.usage?.total_tokens || 0,
        provider: 'deepseek',
        model: model,
    };
}

/**
 * Generate response using Groq
 */
async function generateWithGroq(
    messages: AIMessage[],
    temperature: number,
    overrideModel?: string
): Promise<AIResponse> {
    const model = overrideModel || MODELS.groq;
    const result = await groqClient.chat.completions.create({
        model: model,
        messages: messages as any,
        temperature,
    });

    return {
        content: result.choices[0]?.message?.content || '',
        tokensUsed: result.usage?.total_tokens || 0,
        provider: 'groq',
        model: model,
    };
}

/**
 * Get pricing information for a provider and plan
 */
export function getProviderPricing(provider: AIProvider, plan: string): { monthly: number; name: string } {
    if (plan === 'free') {
        return {
            monthly: 0,
            name: 'Free Plan',
        };
    }

    if (provider === 'deepseek') {
        return {
            monthly: 8.98,
            name: 'DeepSeek Premium',
        };
    }
    return {
        monthly: 6.99,
        name: 'Groq Basic',
    };
}

/**
 * Check if a plan supports a specific provider
 */
export function isPlanCompatibleWithProvider(plan: string, provider: AIProvider): boolean {
    if (provider === 'groq') {
        return true; // All plans support Groq
    }
    // DeepSeek only for premium and enterprise
    return plan === 'premium' || plan === 'enterprise';
}
