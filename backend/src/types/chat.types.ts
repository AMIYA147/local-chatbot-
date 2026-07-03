export interface Message {
  role: 'system' | 'user' | 'assistant';
  content: string;
  thinking?: string; // Optional thinking process (for reasoning models)
  images?: string[]; // Optional base64-encoded images for vision
  modelUsed?: string; // Actual model used for generation
}

export interface ChatRequest {
  messages: Message[];
  model?: string;
  topK?: number;
  historyWindow?: number;
  responseMode?: 'fast' | 'reasoning' | 'coding' | 'teacher';
  factCheck?: boolean;
}

export interface SourceChunkResponse {
  docName: string;
  chunkIndex: number;
  pageNum: number;
  score: number;
  preview: string; // First 120 chars of the chunk text
}

export interface PerformanceMetrics {
  promptTokens?: number;       // prompt_eval_count from Ollama
  completionTokens?: number;   // eval_count from Ollama
  totalTokens?: number;        // prompt_eval_count + eval_count

  retrievedChunksCount?: number;  // Actual number of chunks retrieved
  topK?: number;                  // Configured Top K
  historyMessagesCount?: number;  // Count of history messages included
  contextChars?: number;          // Total character count of context injected (PDF + custom info)

  retrievalMs?: number;           // Embedding + vector search time (PDF mode only)
  promptConstructionMs?: number;  // Time to construct prompts + slice history
  generationMs: number;           // Ollama generation time
  totalMs: number;                // Total request time

  mode?: string;                  // Active response mode
  executionMode?: string;         // 'fast' | 'reasoning'
  model?: string;                 // Selected model name
  reasoningEnabled?: boolean;     // Whether reasoning was turned on
  visibleTokens?: number;         // Tokens of content generated
  reasoningTokens?: number;       // Tokens of thinking generated
  tokensPerSec?: number;          // Generation speed
  promptTemplate?: string;        // Active system prompt template used
}

export interface ChatResponse {
  success: boolean;
  message: Message;
  model: string;
  metrics?: PerformanceMetrics;
  sourceChunks?: SourceChunkResponse[];
}

export interface OllamaChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
  images?: string[]; // Optional base64-encoded images for vision
}

export interface OllamaChatRequest {
  model: string;
  messages: OllamaChatMessage[];
  stream: boolean;
  think?: boolean;
  options?: Record<string, any>;
}

export interface OllamaChatResponse {
  model: string;
  created_at: string;
  message: OllamaChatMessage;
  done: boolean;
  total_duration?: number;
  load_duration?: number;
  prompt_eval_count?: number;
  eval_count?: number;
  eval_duration?: number;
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
