/**
 * RAG v2 Type Definitions
 * Covers document metadata, chunking, embedding, and retrieval structures.
 */

export interface DocumentMeta {
  id: string;
  name: string;
  size: number;         // file size in bytes
  pageCount: number;
  chunkCount: number;
  summary?: string;     // AI-generated summary (cached in SQLite)
}

export interface TextChunk {
  id: string;           // UUID per chunk
  docId: string;        // Parent document ID
  docName: string;      // Parent document filename
  pageNum: number;      // Approximate page number
  chunkIndex: number;   // Position in document (0-indexed)
  text: string;         // Actual chunk text (~600 tokens)
}

export interface EmbeddedChunk extends TextChunk {
  embedding: number[];  // Vector embedding (e.g. 768 dims from nomic-embed-text)
}

export interface RetrievedChunk extends TextChunk {
  score: number;        // Cosine similarity score (0-1)
}

export interface RagContext {
  contextText: string;           // Formatted context string for prompt injection
  sourceChunks: RetrievedChunk[]; // Top-K chunks used
  retrievalMs: number;           // Time taken for retrieval in milliseconds
}

export interface PerformanceMetrics {
  retrievalMs?: number;    // Time for embedding + vector search (PDF mode only)
  generationMs: number;   // Time for Ollama to generate the response
  totalMs: number;         // Total request latency
  tokenCount?: number;     // Approximate tokens in context (prompt_eval_count from Ollama)
  contextChars?: number;   // Number of characters in injected context
}
