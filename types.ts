export enum DocStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  INDEXED = 'indexed',
  ERROR = 'error'
}

export interface Document {
  id: string;
  name: string;
  type: 'pdf' | 'text' | 'url';
  content: string; // Simulated content storage
  status: DocStatus;
  tokenCount: number;
  uploadedAt: string;
}

export interface BotConfig {
  id: string;
  name: string;
  description: string;
  tone: 'formal' | 'friendly' | 'technical' | 'enthusiastic';
  systemInstruction: string;
  themeColor: string;
  publicKey: string; // Used for widget connection
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: number;
  isTest?: boolean;
  model?: string;
}

export interface Conversation {
  id: string;
  preview: string;
  timestamp: string;
  messageCount: number;
}

export interface StatMetric {
  label: string;
  value: string | number;
  change: number;
  trend: 'up' | 'down' | 'neutral';
}

export interface User {
  id: string;
  email: string;
  name?: string;
  avatar_url?: string;
  avatar_type?: 'image' | 'icon';
  avatar_icon?: string;
  avatar_color?: string;
}