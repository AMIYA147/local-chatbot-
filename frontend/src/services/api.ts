import axios from 'axios';
import { SystemStatus, PdfDocument, SourceChunk, PerformanceMetrics } from '../types';

const API_BASE_URL = 'http://localhost:5000/api';

const client = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
  timeout: 65000
});

export function isEmbeddingModel(modelName: string): boolean {
  if (!modelName) return false;
  const name = modelName.toLowerCase();
  return (
    name.includes('embed') ||
    name.includes('nomic') ||
    name.includes('bge-') ||
    name.includes('minilm')
  );
}

export function isChatModel(modelName: string): boolean {
  if (!modelName) return false;
  return !isEmbeddingModel(modelName);
}

export function isVisionModel(modelName: string): boolean {
  if (!modelName) return false;
  const name = modelName.toLowerCase();
  return (
    name.includes('vision') ||
    name.includes('vl') ||
    name.includes('llava') ||
    name.includes('minicpm-v')
  );
}


export const api = {
  /**
   * Non-streaming chat (legacy — kept for compatibility)
   */
  async sendMessage(
    messages: any[],
    modelOverride?: string
  ): Promise<{ success: boolean; message: { role: 'user' | 'assistant'; content: string }; model: string }> {
    const response = await client.post('/chat', { messages, model: modelOverride });
    return response.data;
  },

  /**
   * Streaming chat with SSE.
   * Calls onDone with optional metrics payload from the final [DONE] event.
   */
  async chatStream(
    messages: any[],
    modelOverride: string | undefined,
    settings: { historyWindow: number; responseMode: 'fast' | 'reasoning' | 'coding' | 'teacher' } | undefined,
    onChunk:  (content: string, thinking: string) => void,
    onDone:   (metrics?: PerformanceMetrics) => void,
    onError:  (err: any) => void
  ): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/chat/stream`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({
          messages,
          model: modelOverride,
          historyWindow: settings?.historyWindow,
          responseMode: settings?.responseMode
        })
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({ error: 'Server error' }));
        throw new Error(errData.error || 'Server error during streaming.');
      }

      if (!response.body) {
        throw new Error('Streaming not supported by browser.');
      }

      const reader  = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer    = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data: ')) continue;

          const dataStr = trimmed.slice(6).trim();
          if (dataStr === '[DONE]') {
            onDone();
            return;
          }

          try {
            const parsed = JSON.parse(dataStr);
            if (parsed.error)            throw new Error(parsed.error);
            if (parsed.content !== undefined || parsed.thinking !== undefined) {
              onChunk(parsed.content || '', parsed.thinking || '');
            }
            if (parsed.done) {
              onDone(parsed.metrics);
              return;
            }
          } catch (e: any) {
            if (e.message) throw e;
          }
        }
      }
      onDone();
    } catch (err: any) {
      onError(err);
    }
  },

  /**
   * Check backend and Ollama server status
   */
  async checkStatus(): Promise<SystemStatus> {
    try {
      const response = await client.get<SystemStatus>('/status', { timeout: 3500 });
      return response.data;
    } catch {
      return {
        online: false,
        ollamaOnline: false,
        configuredModel: '',
        availableModels: [],
        modelLoaded: false
      };
    }
  },

  /**
   * Fetch list of available Ollama models
   */
  async getModels(): Promise<string[]> {
    const response = await client.get<{ models: string[] }>('/models');
    return response.data.models;
  },

  /**
   * Switch the active Ollama model
   */
  async selectModel(model: string): Promise<{ success: boolean; message: string; model: string }> {
    const response = await client.post<{ success: boolean; message: string; model: string }>(
      '/models/select',
      { model }
    );
    return response.data;
  },

  /**
   * Delete an installed Ollama model
   */
  async deleteModel(modelName: string): Promise<boolean> {
    const response = await client.delete<{ success: boolean }>('/models', {
      data: { model: modelName }
    });
    return response.data.success;
  },

  /**
   * Fetch list of uploaded PDFs (now includes chunkCount + summary from SQLite)
   */
  async getPdfs(): Promise<PdfDocument[]> {
    const response = await client.get<{ success: boolean; pdfs: PdfDocument[] }>('/pdf/list');
    return response.data.pdfs;
  },

  /**
   * Upload a PDF file.
   * Response now includes chunkCount, summary, and processingMs.
   */
  async uploadPdf(
    file: File,
    onProgress?: (pct: number) => void
  ): Promise<PdfDocument> {
    const formData = new FormData();
    formData.append('file', file);

    const response = await client.post<{
      success: boolean;
      pdfId: string;
      name: string;
      size: number;
      pageCount: number;
      chunkCount: number;
      summary: string;
      processingMs: number;
    }>(
      '/pdf/upload',
      formData,
      {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 300000, // 5 minutes for large PDFs with embedding generation
        onUploadProgress: (evt) => {
          if (evt.total && onProgress) {
            onProgress(Math.round((evt.loaded * 100) / evt.total));
          }
        }
      }
    );

    return {
      id:         response.data.pdfId,
      name:       response.data.name,
      size:       response.data.size,
      pageCount:  response.data.pageCount,
      chunkCount: response.data.chunkCount,
      summary:    response.data.summary
    };
  },

  /**
   * Delete an uploaded PDF and its vector chunks
   */
  async deletePdf(pdfId: string): Promise<boolean> {
    const response = await client.delete<{ success: boolean }>(`/pdf/${pdfId}`);
    return response.data.success;
  },

  /**
   * Stream RAG-grounded chat responses for a PDF document.
   * The [DONE] event includes sourceChunks (which chunks were used) and metrics.
   */
  async pdfChatStream(
    messages: any[],
    pdfId: string,
    modelOverride: string | undefined,
    settings: { topK: number; historyWindow: number; responseMode: 'fast' | 'reasoning' | 'coding' | 'teacher' } | undefined,
    onChunk:  (content: string, thinking: string) => void,
    onDone:   (sourceChunks?: SourceChunk[], metrics?: PerformanceMetrics) => void,
    onError:  (err: any) => void
  ): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/pdf/chat`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({
          messages,
          pdfId,
          model: modelOverride,
          topK: settings?.topK,
          historyWindow: settings?.historyWindow,
          responseMode: settings?.responseMode
        })
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({ error: 'Server error' }));
        throw new Error(errData.error || 'Server error during PDF streaming.');
      }

      if (!response.body) {
        throw new Error('Streaming not supported by browser.');
      }

      const reader  = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer    = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data: ')) continue;

          const dataStr = trimmed.slice(6).trim();
          if (dataStr === '[DONE]') {
            onDone();
            return;
          }

          try {
            const parsed = JSON.parse(dataStr);
            if (parsed.error) throw new Error(parsed.error);
            if (parsed.content !== undefined || parsed.thinking !== undefined) {
              onChunk(parsed.content || '', parsed.thinking || '');
            }
            if (parsed.done) {
              onDone(parsed.sourceChunks, parsed.metrics);
              return;
            }
          } catch (e: any) {
            if (e.message) throw e;
          }
        }
      }
      onDone();
    } catch (err: any) {
      onError(err);
    }
  }
};
