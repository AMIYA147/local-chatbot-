import { Request, Response } from 'express';
import { PdfService }       from '../services/pdf.service.js';
import { EmbeddingService } from '../services/embedding.service.js';
import { VectorService }    from '../services/vector.service.js';
import { RagService }       from '../services/rag.service.js';
import { OllamaService, getBaseSystemPrompt, isVisionModel }    from '../services/ollama.service.js';
import { MemoryService }    from '../services/memory.service.js';
import { Message }          from '../types/chat.types.js';
import { EmbeddedChunk, RetrievedChunk }  from '../types/rag.types.js';
import { ModelRouter }      from '../services/model.router.js';
import { VisionService }    from '../services/vision.service.js';

export class PdfController {
  /**
   * Handle PDF Upload — Full RAG v2 Pipeline:
   *   1. Parse PDF text
   *   2. Chunk into overlapping segments
   *   3. Generate embeddings in parallel batches
   *   4. Store document + chunks in SQLite
   *   5. Generate + cache AI document summary
   *   6. Return metadata (id, name, size, pageCount, chunkCount, summary)
   */
  public static async handleUpload(req: Request, res: Response): Promise<void> {
    if (!req.file) {
      res.status(400).json({ success: false, error: 'Bad Request: No file uploaded.' });
      return;
    }

    if (req.file.mimetype !== 'application/pdf') {
      res.status(400).json({
        success: false,
        error: 'Bad Request: Invalid file type. Only PDF files are allowed.'
      });
      return;
    }

    const uploadStartMs = Date.now();

    try {
      // ── Step 1: Parse PDF ──────────────────────────────────────────────
      console.log(`[PdfController] Parsing PDF: ${req.file.originalname}`);
      const { text, pageCount } = await PdfService.parseBuffer(req.file.buffer);

      // ── Step 2: Chunk text ─────────────────────────────────────────────
      const rawChunks = PdfService.chunkText(text);
      console.log(`[PdfController] Created ${rawChunks.length} chunks from ${pageCount} pages`);

      // ── Step 3: Generate embeddings (parallel batches of 5) ────────────
      console.log('[PdfController] Generating chunk embeddings...');
      const embeddings = await EmbeddingService.generateBatchEmbeddings(
        rawChunks,
        5,
        (done, total) => console.log(`[PdfController] Embedding progress: ${done}/${total}`)
      );

      // ── Step 4: Build EmbeddedChunk array and store in SQLite ──────────
      const docId = PdfService.generateId();
      const embeddedChunks: EmbeddedChunk[] = rawChunks.map((text, idx) => ({
        id:         PdfService.generateId(),
        docId,
        docName:    req.file!.originalname,
        chunkIndex: idx,
        pageNum:    PdfService.estimatePageNum(idx, rawChunks.length, pageCount),
        text,
        embedding:  embeddings[idx]
      }));

      // Store document metadata first, then chunks
      VectorService.storeDocument({
        id:         docId,
        name:       req.file.originalname,
        size:       req.file.size,
        pageCount,
        chunkCount: rawChunks.length
      });

      VectorService.storeChunks(embeddedChunks);
      console.log('[PdfController] Chunks stored in SQLite.');

      // ── Step 5: Generate + cache summary (async, non-blocking return) ──
      // We fire this off and await it — for large docs it may take 5-15s
      // but the user is already waiting for upload + embedding anyway.
      console.log('[PdfController] Generating document summary...');
      const summary = await RagService.generateAndCacheSummary(
        docId,
        req.file.originalname,
        text,
        OllamaService.getSelectedModel()
      );

      const totalMs = Date.now() - uploadStartMs;
      console.log(`[PdfController] Upload pipeline complete in ${totalMs}ms`);

      // ── Step 6: Return metadata ────────────────────────────────────────
      res.status(200).json({
        success:    true,
        pdfId:      docId,
        name:       req.file.originalname,
        size:       req.file.size,
        pageCount,
        chunkCount: rawChunks.length,
        summary,
        embedModel: EmbeddingService.getEmbedModel(),
        processingMs: totalMs,
        message:    `PDF processed: ${rawChunks.length} chunks embedded using ${EmbeddingService.getEmbedModel()}.`
      });
    } catch (error: any) {
      console.error('[PdfController] Upload error:', error.message);
      res.status(500).json({
        success: false,
        error:   error.message || 'Failed to process PDF file.'
      });
    }
  }

  /**
   * List all uploaded PDFs (metadata from SQLite).
   */
  public static async handleList(_req: Request, res: Response): Promise<void> {
    try {
      const list = VectorService.listDocuments();
      res.status(200).json({ success: true, pdfs: list });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message || 'Failed to retrieve PDFs.' });
    }
  }

  /**
   * Delete a PDF and all its associated chunks from SQLite.
   */
  public static async handleDelete(req: Request, res: Response): Promise<void> {
    const { id } = req.params;
    if (!id) {
      res.status(400).json({ success: false, error: 'Bad Request: PDF ID is required.' });
      return;
    }

    try {
      const deleted = VectorService.deleteDocument(id);
      if (deleted) {
        res.status(200).json({ success: true, message: 'PDF and all associated chunks removed.' });
      } else {
        res.status(404).json({ success: false, error: `PDF with ID ${id} not found.` });
      }
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message || 'Failed to delete PDF.' });
    }
  }

  /**
   * Stream RAG-grounded chat responses using SSE.
   * Pipeline:
   *   1. Extract last user query from messages
   *   2. Retrieve top-K relevant chunks via RagService
   *   3. Build RAG prompt with summary + chunks
   *   4. Stream response from Ollama
   *   5. Send [DONE] event with sourceChunks + metrics
   */
  public static async handleChat(req: Request, res: Response): Promise<void> {
    const { pdfId, messages, question, model, topK, historyWindow, responseMode } = req.body;

    if (!pdfId) {
      res.status(400).json({ success: false, error: 'Bad Request: "pdfId" is required.' });
      return;
    }

    // Build message history from either messages[] or single question
    let chatHistory: Message[] = [];
    if (messages && Array.isArray(messages)) {
      chatHistory = [...messages];
    } else if (question && typeof question === 'string') {
      chatHistory = [{ role: 'user', content: question }];
    } else {
      res.status(400).json({
        success: false,
        error: 'Bad Request: Either "messages" or "question" must be provided.'
      });
      return;
    }

    // Extract the latest user message as the RAG query
    const userMessages = chatHistory.filter((m) => m.role === 'user');
    const latestUserMessage = userMessages[userMessages.length - 1];
    const latestQuery  = latestUserMessage?.content ?? '';
    const hasImage = latestUserMessage?.images && latestUserMessage.images.length > 0;

    if (!latestQuery.trim() && !hasImage) {
      res.status(400).json({ success: false, error: 'Bad Request: No user query or images found in messages.' });
      return;
    }

    const totalStartMs = Date.now();
    const activeMode = responseMode || 'fast';
    const execMode = (activeMode === 'fast' || activeMode === 'coding') ? 'fast' : 'reasoning';

    try {
      // Verify document exists
      const doc = VectorService.getDocument(pdfId);
      if (!doc) {
        res.status(404).json({
          success: false,
          error: `Document with ID ${pdfId} was not found. Please re-upload the PDF.`
        });
        return;
      }

      // Determine if we should retrieve RAG context
      let shouldRetrieveRag = true;
      if (hasImage) {
        const queryLower = latestQuery.toLowerCase();
        const mentionsPdf = queryLower.includes('pdf') ||
                            queryLower.includes('document') ||
                            queryLower.includes('page') ||
                            queryLower.includes('file') ||
                            queryLower.includes('book') ||
                            queryLower.includes('text');

        if (!latestQuery.trim() || !mentionsPdf) {
          shouldRetrieveRag = false;
        }
      }

      // ── Step 1: RAG retrieval (or bypass) ──────────────────────────────
      let ragContext = { contextText: '', sourceChunks: [] as any[], retrievalMs: 0 };
      if (shouldRetrieveRag) {
        ragContext = await RagService.retrieveContext(latestQuery, pdfId, topK);
        console.log(
          `[PdfController] Retrieved ${ragContext.sourceChunks.length} chunks ` +
          `in ${ragContext.retrievalMs}ms`
        );
      } else {
        console.log(`[PdfController] Bypassing RAG retrieval since query has images and does not reference PDF.`);
      }

      // ── Step 2: Build RAG prompt ───────────────────────────────────────
      let ragSystemPrompt = '';
      if (!shouldRetrieveRag && hasImage) {
        ragSystemPrompt = getBaseSystemPrompt(activeMode, true);
      } else {
        ragSystemPrompt = RagService.buildRagPrompt(
          doc.name,
          ragContext.contextText,
          doc.summary,
          activeMode
        );
      }

      // ── Step 3: Assemble messages (rolling window + RAG system prompt) ─
      const filteredHistory = chatHistory.filter(
        (m) => m.role !== 'system' && !m.content.startsWith('⚠️')
      );
      const windowedHistory = MemoryService.getRollingHistory(filteredHistory, historyWindow);
      const finalMessages: Message[] = [
        { role: 'system', content: ragSystemPrompt },
        ...windowedHistory
      ];

      // ── Step 4: Set up SSE stream ──────────────────────────────────────
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders();

      let activeModel = '';
      let finalMessagesForStage2 = finalMessages;

      if (hasImages) {
        let visionModel = '';
        try {
          visionModel = ModelRouter.getVisionModel(availableModels, preferredModel);
        } catch (err: any) {
          res.write(`data: ${JSON.stringify({ error: err.message })}\n\n`);
          res.end();
          return;
        }

        const intent = ModelRouter.detectIntent(latestQuery, responseMode);
        const secondModelRequired = ModelRouter.isSecondModelRequired(intent, responseMode) && !isVisionModel(preferredModel);

        if (process.env.DEBUG_VISION !== 'false') {
          console.log(`[DEBUG] ✓ Intent detected: ${intent}`);
          console.log(`[DEBUG] ✓ Vision provider: Ollama`);
          console.log(`[DEBUG] ✓ Vision model: ${visionModel}`);
          console.log(`[DEBUG] ✓ Second model required: ${secondModelRequired ? 'Yes' : 'No'}`);
        }

        if (secondModelRequired) {
          res.write(`data: ${JSON.stringify({ thinking: "🔍 Stage 1: Extracting text & details from image...\n" })}\n\n`);

          const allImages: string[] = [];
          finalMessages.forEach(m => {
            if (m.images && m.images.length > 0) {
              allImages.push(...m.images);
            }
          });

          if (process.env.DEBUG_VISION !== 'false') {
            console.log(`[DEBUG] ✓ Vision task: Running Stage 1 Vision Understanding on ${allImages.length} images`);
          }

          let extractedContext = '';
          try {
            extractedContext = await VisionService.getVisionUnderstanding(allImages, intent, visionModel);
          } catch (err: any) {
            console.error('[PdfController] Stage 1 Vision Understanding failed:', err.message);
            res.write(`data: ${JSON.stringify({ error: "I couldn't accurately understand the uploaded image." })}\n\n`);
            res.end();
            return;
          }

          res.write(`data: ${JSON.stringify({ thinking: "✓ Stage 1 Complete: Extracted text & details.\n🔍 Stage 2: Solving & generating response...\n\n" })}\n\n`);

          if (process.env.DEBUG_VISION !== 'false') {
            console.log(`[DEBUG] ✓ OCR completed / Vision extraction completed`);
            console.log(`[DEBUG] ✓ Context extracted: ${extractedContext.length} characters`);
          }

          finalMessagesForStage2 = finalMessages.map((m) => {
            if (m.role === 'user' && m.images && m.images.length > 0) {
              return {
                role: m.role,
                content: `${m.content}\n\n[Extracted Context from Image]:\n${extractedContext}`
              };
            }
            return m;
          });

          activeModel = preferredModel;
          if (process.env.DEBUG_VISION !== 'false') {
            console.log(`[DEBUG] ✓ Coding/Reasoning model selected: ${activeModel}`);
            console.log(`[DEBUG] ✓ Prompt sent to coding/reasoning model:\n`, JSON.stringify(finalMessagesForStage2.map(m => ({ role: m.role, content: m.content.substring(0, 100) + '...' })), null, 2));
          }
        } else {
          activeModel = visionModel;
          if (process.env.DEBUG_VISION !== 'false') {
            console.log(`[DEBUG] ✓ Vision model selected directly (no second stage required): ${activeModel}`);
          }
        }
      } else {
        activeModel = preferredModel;
      }

      const generationStartMs = Date.now();
      const stream = await OllamaService.chatStream(finalMessagesForStage2, activeModel, activeMode);

      let buffer = '';
      let promptTokens = 0;
      let completionTokens = 0;
      let contentText = '';
      let thinkingText = '';
      let evalDurationNs = 0;
      let promptEvalDurationNs = 0;

      stream.on('data', (chunk: Buffer) => {
        buffer += chunk.toString();
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const parsed = JSON.parse(line);

            if (parsed.message?.content) {
              contentText += parsed.message.content;
              res.write(`data: ${JSON.stringify({ content: parsed.message.content })}\n\n`);
            }
            if (parsed.message?.thinking) {
              if (execMode === 'reasoning') {
                thinkingText += parsed.message.thinking;
                res.write(`data: ${JSON.stringify({ thinking: parsed.message.thinking })}\n\n`);
              }
            }

            // Capture token count and duration from the final Ollama stats chunk
            if (parsed.done) {
              if (parsed.prompt_eval_count !== undefined) {
                promptTokens = parsed.prompt_eval_count;
              }
              if (parsed.eval_count !== undefined) {
                completionTokens = parsed.eval_count;
              }
              if (parsed.eval_duration !== undefined) {
                evalDurationNs = parsed.eval_duration;
              }
              if (parsed.prompt_eval_duration !== undefined) {
                promptEvalDurationNs = parsed.prompt_eval_duration;
              }
            }
          } catch {
            // Ignore malformed JSON lines
          }
        }
      });

      stream.on('end', () => {
        // Parse any remaining buffered line
        if (buffer.trim()) {
          try {
            const parsed = JSON.parse(buffer);
            if (parsed.message?.content) {
              contentText += parsed.message.content;
              res.write(`data: ${JSON.stringify({ content: parsed.message.content })}\n\n`);
            }
            if (parsed.message?.thinking) {
              if (execMode === 'reasoning') {
                thinkingText += parsed.message.thinking;
                res.write(`data: ${JSON.stringify({ thinking: parsed.message.thinking })}\n\n`);
              }
            }
            if (parsed.done) {
              if (parsed.prompt_eval_count !== undefined) {
                promptTokens = parsed.prompt_eval_count;
              }
              if (parsed.eval_count !== undefined) {
                completionTokens = parsed.eval_count;
              }
              if (parsed.eval_duration !== undefined) {
                evalDurationNs = parsed.eval_duration;
              }
              if (parsed.prompt_eval_duration !== undefined) {
                promptEvalDurationNs = parsed.prompt_eval_duration;
              }
            }
          } catch { /* ignore */ }
        }

        const totalMs = Date.now() - totalStartMs;
        const generationMs = evalDurationNs > 0 ? Math.round(evalDurationNs / 1_000_000) : (Date.now() - generationStartMs);

        // Build source chunk references for the frontend
        const sourceChunks = ragContext.sourceChunks.map((c: RetrievedChunk) => ({
          docName:    c.docName,
          chunkIndex: c.chunkIndex,
          pageNum:    c.pageNum,
          score:      parseFloat(c.score.toFixed(4)),
          preview:    c.text.slice(0, 120).trim()
        }));

        const promptConstructionMs = promptEvalDurationNs > 0 
          ? Math.round(promptEvalDurationNs / 1_000_000) 
          : Math.max(0, (generationStartMs - totalStartMs) - (ragContext.retrievalMs || 0));
        const activeMode = responseMode || 'fast';

        const totalCompletionTokens = completionTokens || Math.round((contentText.length + thinkingText.length) / 4);
        let visibleTokens = 0;
        let reasoningTokens = 0;

        if (execMode === 'reasoning') {
          const totalChars = contentText.length + thinkingText.length;
          if (totalChars > 0) {
            visibleTokens = Math.round(totalCompletionTokens * (contentText.length / totalChars));
            reasoningTokens = totalCompletionTokens - visibleTokens;
          } else {
            visibleTokens = totalCompletionTokens;
          }
        } else {
          visibleTokens = totalCompletionTokens;
          reasoningTokens = 0;
        }

        const totalTokens = promptTokens + visibleTokens + reasoningTokens;
        const tokensPerSec = evalDurationNs > 0 ? parseFloat((totalCompletionTokens / (evalDurationNs / 1_000_000_000)).toFixed(2)) : (generationMs > 0 ? parseFloat((totalTokens / (generationMs / 1000)).toFixed(2)) : 0);

        const metrics = {
          promptTokens,
          visibleTokens,
          reasoningTokens,
          totalTokens,
          retrievedChunksCount: ragContext.sourceChunks.length,
          topK: topK || 3, // fallback to configured Top K
          historyMessagesCount: windowedHistory.length,
          contextChars: ragContext.contextText.length,
          retrievalMs:  ragContext.retrievalMs,
          promptConstructionMs,
          generationMs,
          totalMs,
          mode: activeMode,
          executionMode: execMode,
          model: activeModel,
          reasoningEnabled: execMode === 'reasoning',
          tokensPerSec,
          promptTemplate: ragSystemPrompt
        };

        // Send final [DONE] event with metadata
        res.write(`data: ${JSON.stringify({ done: true, sourceChunks, metrics })}\n\n`);
        res.end();
      });

      stream.on('error', (err: any) => {
        console.error('[PdfController] Ollama stream error:', err);
        res.write(`data: ${JSON.stringify({ error: err.message || 'PDF stream failed' })}\n\n`);
        res.end();
      });
    } catch (error: any) {
      console.error('[PdfController] Chat initialization error:', error.message);
      if (!res.headersSent) {
        res.status(500).json({ success: false, error: error.message || 'Server failed to initialize PDF chat' });
      } else {
        res.write(`data: ${JSON.stringify({ error: error.message || 'Server error' })}\n\n`);
        res.end();
      }
    }
  }
}
