/**
 * EmbeddingService
 * Generates vector embeddings using the Ollama /api/embeddings endpoint.
 *
 * Model resolution strategy (in priority order):
 *   1. Configured EMBED_MODEL (default: nomic-embed-text)
 *   2. Any other embedding-specialist model found in Ollama
 *   3. The currently active chat model (qwen3, deepseek, etc.) as fallback
 *      — Ollama's /api/embeddings works with ANY installed model
 *
 * This means PDF upload works even if nomic-embed-text is not installed,
 * with a console warning that embedding quality may be lower.
 */

import axios from 'axios';
import dotenv from 'dotenv';
import { OllamaService } from './ollama.service.js';

dotenv.config();

const OLLAMA_URL  = process.env.OLLAMA_URL  || 'http://localhost:11434';
const EMBED_MODEL = process.env.EMBED_MODEL || 'nomic-embed-text';

// Embedding-specialist model names (in priority order when nomic is unavailable)
const EMBED_SPECIALIST_KEYWORDS = [
  'nomic-embed',
  'mxbai-embed',
  'bge-m3',
  'bge-large',
  'bge-small',
  'all-minilm',
  'embed',
];

// Cache the resolved model name so we only probe Ollama once per server start
let resolvedEmbedModel: string | null = null;

export class EmbeddingService {
  private static getBaseUrl(): string {
    return OLLAMA_URL.replace(/\/$/, '');
  }

  /**
   * Probe Ollama to find the best available embedding model.
   * Falls back gracefully through specialist models → active chat model.
   */
  private static async resolveEmbedModel(): Promise<string> {
    // Return cached result after first resolution
    if (resolvedEmbedModel) return resolvedEmbedModel;

    // ── Step 1: Try the configured model directly ──────────────────────────
    const isConfiguredAvail = await EmbeddingService.probeModel(EMBED_MODEL);
    if (isConfiguredAvail) {
      resolvedEmbedModel = EMBED_MODEL;
      console.log(`[EmbeddingService] Using configured embed model: ${EMBED_MODEL}`);
      return EMBED_MODEL;
    }

    console.warn(
      `[EmbeddingService] ⚠  Configured embed model "${EMBED_MODEL}" is not available in Ollama. ` +
      `Searching for a fallback...`
    );

    // ── Step 2: Check all installed models for a specialist embedding model ─
    let availableModels: string[] = [];
    try {
      const status = await OllamaService.getSystemStatus();
      availableModels = status.availableModels;
    } catch {
      // If we can't reach Ollama at all, we'll fail later with a clear error
    }

    for (const keyword of EMBED_SPECIALIST_KEYWORDS) {
      const match = availableModels.find((m) =>
        m.toLowerCase().includes(keyword)
      );
      if (match) {
        resolvedEmbedModel = match;
        console.warn(
          `[EmbeddingService] ✓ Falling back to specialist embedding model: "${match}". ` +
          `For best results, run: ollama pull ${EMBED_MODEL}`
        );
        return match;
      }
    }

    // ── Step 3: Fall back to the active chat model ─────────────────────────
    const chatModel = OllamaService.getSelectedModel();
    if (chatModel && availableModels.some((m) => m.toLowerCase().startsWith(chatModel.toLowerCase()))) {
      resolvedEmbedModel = chatModel;
      console.warn(
        `[EmbeddingService] ⚠  No embedding specialist found. ` +
        `Using chat model "${chatModel}" for embeddings.\n` +
        `  → Semantic search quality will be degraded.\n` +
        `  → For best results, run: ollama pull ${EMBED_MODEL}`
      );
      return chatModel;
    }

    // ── Step 4: Use first available model as last resort ───────────────────
    if (availableModels.length > 0) {
      const fallback = availableModels[0];
      resolvedEmbedModel = fallback;
      console.warn(
        `[EmbeddingService] ⚠  Using first available model "${fallback}" for embeddings (last resort). ` +
        `Run: ollama pull ${EMBED_MODEL}`
      );
      return fallback;
    }

    // Nothing works — surface a useful error
    throw new Error(
      `No Ollama models available for embedding generation. ` +
      `Please ensure Ollama is running and run: ollama pull ${EMBED_MODEL}`
    );
  }

  /**
   * Test whether a specific model can produce embeddings.
   * Uses a minimal probe text to avoid wasting time.
   */
  private static async probeModel(model: string): Promise<boolean> {
    try {
      const res = await axios.post(
        `${EmbeddingService.getBaseUrl()}/api/embeddings`,
        { model, prompt: 'test' },
        { headers: { 'Content-Type': 'application/json' }, timeout: 8000 }
      );
      return Array.isArray(res.data?.embedding) && res.data.embedding.length > 0;
    } catch {
      return false;
    }
  }

  /**
   * Invalidate the cached model — call this if the user pulls a new model
   * or if an embedding call fails with a "model not found" error.
   */
  public static invalidateModelCache(): void {
    resolvedEmbedModel = null;
  }

  /**
   * Return the currently resolved embedding model name (or the configured one if not yet resolved).
   */
  public static getEmbedModel(): string {
    return resolvedEmbedModel ?? EMBED_MODEL;
  }

  /**
   * Generate a single embedding vector for a given text.
   * Automatically resolves and falls back to the best available Ollama model.
   */
  public static async generateEmbedding(text: string): Promise<number[]> {
    const model = await EmbeddingService.resolveEmbedModel();

    try {
      const response = await axios.post(
        `${EmbeddingService.getBaseUrl()}/api/embeddings`,
        { model, prompt: text },
        { headers: { 'Content-Type': 'application/json' }, timeout: 60000 }
      );

      if (!response.data || !Array.isArray(response.data.embedding)) {
        throw new Error('Invalid embedding response from Ollama.');
      }

      return response.data.embedding as number[];
    } catch (error: any) {
      if (error.code === 'ECONNREFUSED') {
        throw new Error('Could not connect to Ollama. Please ensure Ollama is running.');
      }

      if (error.response?.data?.error) {
        const msg: string = error.response.data.error;

        // Model was removed after we cached it — reset cache and give useful message
        if (msg.toLowerCase().includes('model') && msg.toLowerCase().includes('not found')) {
          EmbeddingService.invalidateModelCache();
          throw new Error(
            `Embedding model "${model}" was not found. ` +
            `Run: ollama pull ${EMBED_MODEL}  (then retry the upload)`
          );
        }

        throw new Error(`Ollama embedding error: ${msg}`);
      }

      throw new Error(error.message || 'Failed to generate embedding.');
    }
  }

  /**
   * Generate embeddings for a batch of texts in parallel sub-batches.
   * Model resolution happens once (first call) and is cached thereafter.
   *
   * @param texts      - Array of text strings to embed
   * @param batchSize  - Number of concurrent embedding requests (default: 3 for chat models, 5 for embed models)
   * @param onProgress - Optional progress callback
   */
  public static async generateBatchEmbeddings(
    texts: string[],
    batchSize = 5,
    onProgress?: (completed: number, total: number) => void
  ): Promise<number[][]> {
    const results: number[][] = new Array(texts.length);

    // Resolve model once before batching to ensure we have a valid model
    const model = await EmbeddingService.resolveEmbedModel();

    // Reduce concurrency for chat models (they're heavier than embedding models)
    const isSpecialist = EMBED_SPECIALIST_KEYWORDS.some((kw) =>
      model.toLowerCase().includes(kw)
    );
    const effectiveBatchSize = isSpecialist ? batchSize : Math.min(batchSize, 2);

    for (let i = 0; i < texts.length; i += effectiveBatchSize) {
      const batchSlice = texts.slice(i, i + effectiveBatchSize);
      const batchResults = await Promise.all(
        batchSlice.map((text) => EmbeddingService.generateEmbedding(text))
      );
      batchResults.forEach((emb, j) => {
        results[i + j] = emb;
      });
      if (onProgress) {
        onProgress(Math.min(i + effectiveBatchSize, texts.length), texts.length);
      }
    }

    return results;
  }
}
