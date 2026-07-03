export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  thinking?: string;                 // Present on assistant messages from reasoning models
  sourceChunks?: SourceChunk[];      // Present on PDF-grounded assistant messages
  metrics?: PerformanceMetrics;       // Present on all assistant messages (dev mode)
  imageIds?: string[];               // Reference to image IDs in IndexedDB
  modelUsed?: string;                // Actual model name used
}

export interface Conversation {
  id: string;
  title: string;
  messages: Message[];
  createdAt: number;
}

export interface SystemStatus {
  online: boolean;
  ollamaOnline: boolean;
  configuredModel: string;
  availableModels: string[];
  modelLoaded: boolean;
  configuredEmbedModel?: string;
  embedModelLoaded?: boolean;
}

export interface PdfDocument {
  id: string;
  name: string;
  size: number;
  pageCount: number;
  chunkCount?: number;  // Number of embedded chunks (RAG v2)
  summary?: string;     // AI-generated summary (cached)
}

export interface SourceChunk {
  docName: string;
  chunkIndex: number;
  pageNum: number;
  score: number;        // Cosine similarity 0-1
  preview: string;      // First ~120 chars of the chunk
}

export interface PerformanceMetrics {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;

  retrievedChunksCount?: number;
  topK?: number;
  historyMessagesCount?: number;
  contextChars?: number;

  retrievalMs?: number;
  promptConstructionMs?: number;
  generationMs?: number;
  totalMs: number;

  mode?: string;
  maxOutputTokens?: number;
  promptTemplate?: string;
  executionMode?: string;
  model?: string;
  reasoningEnabled?: boolean;
  visibleTokens?: number;
  reasoningTokens?: number;
  tokensPerSec?: number;
}
