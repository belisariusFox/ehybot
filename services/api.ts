// Frontend API service to connect React app to backend

// Safe access to import.meta.env (Vite)
const API_URL = (() => {
  try {
    // In produzione (build) o se specificato, usa path relativo o URL custom
    if (import.meta.env.PROD) {
      return import.meta.env.VITE_API_URL || ''; // Empty string = relative path (same domain)
    }
    // In development usa localhost
    return import.meta.env.VITE_API_URL || 'http://localhost:3000';
  } catch (e) {
    // Fallback sicuro
    return '';
  }
})();

let authToken: string | null = null;

export function setAuthToken(token: string) {
  authToken = token;
  localStorage.setItem('ehybot_token', token);
}

export function getAuthToken(): string | null {
  if (!authToken) {
    authToken = localStorage.getItem('ehybot_token');
  }
  return authToken;
}

export function clearAuthToken() {
  authToken = null;
  localStorage.removeItem('ehybot_token');
}

export function logout() {
  clearAuthToken();
  window.location.href = '/#/';
  window.location.reload();
}

async function fetchAPI(endpoint: string, options: RequestInit = {}) {
  const token = getAuthToken();
  const headers: HeadersInit = {
    ...options.headers,
  };

  // Solo aggiungi Content-Type se c'è un body e non è FormData
  if (options.body && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers,
  });

  if (response.status === 401) {
    clearAuthToken();
    window.location.href = '/#/login';
    throw new Error('Unauthorized');
  }

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(error.error || `HTTP ${response.status}`);
  }

  return response.json();
}

// Auth
export async function register(email: string, password: string, name?: string, companyName?: string) {
  const data = await fetchAPI('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, password, name, companyName }),
  });
  if (data.token) {
    setAuthToken(data.token);
  }
  return data;
}

export async function login(email: string, password: string) {
  const data = await fetchAPI('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  if (data.token) {
    setAuthToken(data.token);
  }
  return data;
}

export async function getCurrentUser() {
  return fetchAPI('/api/auth/me');
}

// Bots
export async function getBots() {
  return fetchAPI('/api/bots');
}

export async function getBot(id: string) {
  return fetchAPI(`/api/bots/${id}`);
}

export async function createBot(name: string, description?: string) {
  return fetchAPI('/api/bots', {
    method: 'POST',
    body: JSON.stringify({ name, description }),
  });
}

export async function updateBot(id: string, updates: any) {
  return fetchAPI(`/api/bots/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
}

export async function getBotStats(botId: string) {
  return fetchAPI(`/api/bots/${botId}/stats`);
}

// Documents
export async function uploadDocument(botId: string, file: File) {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('botId', botId);

  const token = getAuthToken();
  const response = await fetch(`${API_URL}/api/documents`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Upload failed' }));
    throw new Error(error.error || 'Upload failed');
  }

  return response.json();
}

export async function getDocuments(botId: string) {
  return fetchAPI(`/api/bots/${botId}/documents`);
}

export async function deleteDocument(id: string) {
  return fetchAPI(`/api/documents/${id}`, {
    method: 'DELETE',
  });
}

// Chat
export async function sendChatMessage(publicKey: string, message: string, history: any[] = []) {
  return fetchAPI(`/api/chat/${publicKey}`, {
    method: 'POST',
    body: JSON.stringify({ message, history, publicKey }),
  });
}

export async function getConversations(botId: string) {
  return fetchAPI(`/api/bots/${botId}/conversations`);
}

export async function deleteConversation(botId: string, conversationId: string) {
  return fetchAPI(`/api/bots/${botId}/conversations/${conversationId}`, {
    method: 'DELETE',
  });
}

export async function clearConversations(botId: string) {
  return fetchAPI(`/api/bots/${botId}/conversations`, {
    method: 'DELETE',
  });
}

// Crawler
export interface CrawlerConfig {
  id?: string;
  bot_id?: string;
  site_url: string;
  sitemap_url?: string;
  crawl_frequency: 'hourly' | 'daily' | 'weekly' | 'manual';
  max_pages: number;
  include_patterns?: string[];
  exclude_patterns?: string[];
  is_active: boolean;
}

export interface CrawlerStats {
  total_pages: number;
  indexed_pages: number;
  error_pages: number;
  last_crawl: string | null;
  crawl_progress?: number | null;
  crawl_total?: number | null;
  crawl_status?: string | null;
}

export interface CrawledPage {
  id: string;
  url: string;
  title?: string;
  status: 'pending' | 'indexed' | 'error';
  error_message?: string;
  chunk_count: number;
  crawled_at: string;
  indexed_at?: string;
}

export async function getCrawlerConfig(botId: string): Promise<{ config: CrawlerConfig | null; stats: CrawlerStats }> {
  return fetchAPI(`/api/bots/${botId}/crawler`);
}

export async function updateCrawlerConfig(botId: string, config: Partial<CrawlerConfig>): Promise<{ config: CrawlerConfig }> {
  return fetchAPI(`/api/bots/${botId}/crawler`, {
    method: 'PUT',
    body: JSON.stringify(config),
  });
}

export async function startCrawl(botId: string): Promise<{ status: string; message: string; pagesFound?: number }> {
  return fetchAPI(`/api/bots/${botId}/crawler/start`, {
    method: 'POST',
  });
}

export async function stopCrawl(botId: string): Promise<{ success: boolean; message: string }> {
  return fetchAPI(`/api/bots/${botId}/crawler/stop`, {
    method: 'POST',
  });
}

export async function getCrawledPages(botId: string): Promise<{ pages: CrawledPage[] }> {
  return fetchAPI(`/api/bots/${botId}/crawler/pages`);
}

export async function deleteCrawledPage(botId: string, pageId: string): Promise<void> {
  return fetchAPI(`/api/bots/${botId}/crawler/pages/${pageId}`, {
    method: 'DELETE',
  });
}

export async function clearAllCrawledPages(botId: string): Promise<void> {
  return fetchAPI(`/api/bots/${botId}/crawler/pages`, {
    method: 'DELETE',
  });
}

export async function resetEmbeddings(botId: string): Promise<{ success: boolean; message: string }> {
  return fetchAPI(`/api/bots/${botId}/reset-embeddings`, {
    method: 'POST',
  });
}

// Profile & Account
export async function updateProfile(updates: any): Promise<{ user: any }> {
  const isFormData = updates instanceof FormData;

  return fetchAPI('/api/auth/profile', {
    method: 'PATCH',
    body: isFormData ? updates : JSON.stringify(updates),
  });
}

export function getAvatarUrl(path: string | null | undefined): string {
  if (!path) return '';
  if (path.startsWith('http')) return path;
  return `${API_URL}${path}`;
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<{ success: boolean }> {
  return fetchAPI('/api/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

// Plans & Subscription
export interface Plan {
  id: string;
  name: string;
  price: number | null;
  currency: string;
  interval: string;
  features: string[];
  aiProvider: string;
  recommended?: boolean;
  contactSales?: boolean;
}

export interface CurrentPlan {
  plan: string;
  aiProvider: string;
  monthlyLimit: number;
  usedMessages: number;
  pricing: {
    monthly: number;
    name: string;
  };
}

export async function getPlans(): Promise<{ plans: Plan[] }> {
  return fetchAPI('/api/plans');
}

export async function getCurrentPlan(): Promise<CurrentPlan> {
  return fetchAPI('/api/plans/current');
}

export async function updatePlan(plan: string, aiProvider?: 'groq' | 'deepseek'): Promise<{ success: boolean; company: any }> {
  return fetchAPI('/api/plans/update', {
    method: 'POST',
    body: JSON.stringify({ plan, aiProvider }),
  });
}

export async function switchProvider(aiProvider: 'groq' | 'deepseek'): Promise<{ success: boolean; aiProvider: string; message: string }> {
  return fetchAPI('/api/plans/switch-provider', {
    method: 'POST',
    body: JSON.stringify({ aiProvider }),
  });
}

// Analytics
export interface AnalyticsOverview {
  plan: string;
  bots: number;
  monthlyLimit: number;
  usedMessages: number;
  overview: {
    totalConversations: number;
    totalTokens: number;
    activeDays: number;
  };
}

export async function getAnalyticsOverview(): Promise<AnalyticsOverview> {
  return fetchAPI('/api/analytics/overview');
}

export async function getAnalyticsAdvanced(): Promise<any> {
  return fetchAPI('/api/analytics/advanced');
}

export async function exportAnalytics(format: 'json' | 'csv' = 'json', botId?: string): Promise<any> {
  let url = `/api/analytics/export?format=${format}`;
  if (botId) url += `&botId=${botId}`;
  return fetchAPI(url);
}

// Payments
export interface PaymentProviders {
  stripe: boolean;
  paypal: boolean;
}

export interface PaymentSession {
  url: string;
  sessionId?: string;
  orderId?: string;
}

export interface PaymentVerification {
  provider: 'stripe' | 'paypal';
  status: string;
  planId: string | null;
  amountPaid?: number | null;
}

export async function getPaymentProviders(): Promise<PaymentProviders> {
  return fetchAPI('/api/payments/providers');
}

export async function createStripeSession(planId: string): Promise<PaymentSession> {
  return fetchAPI('/api/payments/stripe/create-session', {
    method: 'POST',
    body: JSON.stringify({ planId }),
  });
}

export async function createPayPalOrder(planId: string): Promise<PaymentSession> {
  return fetchAPI('/api/payments/paypal/create-order', {
    method: 'POST',
    body: JSON.stringify({ planId }),
  });
}

export async function capturePayPalPayment(orderId: string): Promise<{ success: boolean; message: string; planId?: string }> {
  return fetchAPI('/api/payments/paypal/capture', {
    method: 'POST',
    body: JSON.stringify({ orderId }),
  });
}

export async function verifyPayment(
  provider: 'stripe' | 'paypal',
  sessionId?: string,
  orderId?: string
): Promise<PaymentVerification> {
  return fetchAPI('/api/payments/verify', {
    method: 'POST',
    body: JSON.stringify({ provider, sessionId, orderId }),
  });
}