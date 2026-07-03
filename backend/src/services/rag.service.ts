/**
 * RagService
 * Orchestrates the full RAG v2 retrieval pipeline:
 *   1. Generate a query embedding via EmbeddingService
 *   2. Search top-K relevant chunks via VectorService (cosine similarity)
 *   3. Build a focused context string and system prompt
 *
 * Also manages the Document Summarization Cache:
 *   - After upload, generates an AI summary of the first portion of the document
 *   - Stores summary in SQLite via VectorService
 *   - Summary is reused on every subsequent query — never regenerated
 */

import { EmbeddingService } from './embedding.service.js';
import { VectorService }    from './vector.service.js';
import { OllamaService, getBaseSystemPrompt } from './ollama.service.js';
import { RetrievedChunk, RagContext } from '../types/rag.types.js';
import { Message } from '../types/chat.types.js';
import dotenv from 'dotenv';

dotenv.config();

const TOP_K = parseInt(process.env.TOP_K_CHUNKS ?? '5', 10);

// Max chars of document text to use for summary generation (~1250 tokens)
const SUMMARY_CONTEXT_CHARS = 5000;

export class RagService {
  /**
   * Core RAG retrieval pipeline.
   * Embeds the query then fetches the most semantically relevant chunks.
   */
  public static async retrieveContext(
    query: string,
    docId: string,
    topK = TOP_K
  ): Promise<RagContext> {
    const startMs = Date.now();

    // Generate query embedding
    const queryEmbedding = await EmbeddingService.generateEmbedding(query);

    // Vector similarity search
    const topChunks = VectorService.search(queryEmbedding, docId, topK);

    if (topChunks.length === 0) {
      return {
        contextText: '',
        sourceChunks: [],
        retrievalMs: Date.now() - startMs
      };
    }

    // Build formatted context block
    const contextText = topChunks
      .map(
        (chunk, i) =>
          `[Source ${i + 1} — "${chunk.docName}", page ~${chunk.pageNum}, chunk #${chunk.chunkIndex + 1}]:\n${chunk.text}`
      )
      .join('\n\n---\n\n');

    return {
      contextText,
      sourceChunks: topChunks,
      retrievalMs: Date.now() - startMs
    };
  }

  /**
   * Build the full system prompt for a RAG-grounded response.
   * Injects document summary (if available) + retrieved chunk context.
   */
  public static buildRagPrompt(
    docName: string,
    contextText: string,
    summary?: string,
    responseMode: 'fast' | 'reasoning' | 'coding' | 'teacher' = 'fast'
  ): string {
    const modePrompt = getBaseSystemPrompt(responseMode);

    const summaryBlock = summary
      ? `DOCUMENT OVERVIEW:\n${summary}\n\n`
      : '';

    const contextBlock = contextText
      ? `RELEVANT DOCUMENT SECTIONS (retrieved for this query):\n${contextText}`
      : 'No relevant sections were found for this query.';

    return (
      `${modePrompt}\n\n` +
      `You are answering questions about the document: "${docName}"\n\n` +
      summaryBlock +
      contextBlock +
      `\n\n---\n` +
      `RAG INSTRUCTIONS:\n` +
      `1. Answer using the retrieved document sections above as your primary source.\n` +
      `2. Cite your source (e.g. "According to Source 1..." or "As mentioned in Source 2...").\n` +
      `3. If the answer is not in the retrieved sections, use your general knowledge but clearly ` +
      `state: "This information was not found in the document."`
    );
  }

  /**
   * Document Summarization Cache
   * Generates a concise AI summary of the document from its first portion of text.
   * The summary is stored in SQLite and reused on all subsequent queries.
   *
   * @param docId    - Document ID in the vector store
   * @param docName  - Document filename (for the prompt)
   * @param fullText - Full extracted document text (we use the first N chars)
   * @param model    - Ollama model to use for summarization
   */
  public static async generateAndCacheSummary(
    docId: string,
    docName: string,
    fullText: string,
    model?: string
  ): Promise<string> {
    // Truncate to first SUMMARY_CONTEXT_CHARS characters for the summary prompt
    const excerpt = fullText.length > SUMMARY_CONTEXT_CHARS
      ? fullText.slice(0, SUMMARY_CONTEXT_CHARS) + '\n[...document continues...]'
      : fullText;

    const summaryMessages: Message[] = [
      {
        role: 'system',
        content:
          'You are a concise document summarizer. Your task is to write a 3-5 sentence summary ' +
          'of the provided document excerpt. Focus on the main topic, key concepts, and overall purpose. ' +
          'Do not use bullet points. Write in plain prose. Be informative and accurate.'
      },
      {
        role: 'user',
        content: `Please summarize the following document titled "${docName}":\n\n${excerpt}`
      }
    ];

    try {
      const response = await OllamaService.chat(summaryMessages, model, true /* skipValidation */);
      const summary = response.message.content.trim();

      // Cache the generated summary in SQLite
      VectorService.updateSummary(docId, summary);

      return summary;
    } catch (err: any) {
      console.error('[RagService] Summary generation failed:', err.message);
      // Non-critical: return a fallback without crashing the upload
      const fallback = `Document: "${docName}". Summary generation failed — please ask questions to explore this document.`;
      VectorService.updateSummary(docId, fallback);
      return fallback;
    }
  }

  /**
   * Get the cached summary for a document, or null if not yet generated.
   */
  public static getCachedSummary(docId: string): string | null {
    const doc = VectorService.getDocument(docId);
    return doc?.summary ?? null;
  }
}
