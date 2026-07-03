import { Request, Response } from 'express';
import { OllamaService, isEmbeddingModel, getBaseSystemPrompt, isVisionModel } from '../services/ollama.service.js';
import { MemoryService } from '../services/memory.service.js';
import { ModelRouter } from '../services/model.router.js';
import { ChatRequest, ChatResponse } from '../types/chat.types.js';
import { VisionService } from '../services/vision.service.js';

export class ChatController {
  /**
   * Handle non-streaming chat requests (kept for compatibility).
   */
  public static async handleChat(req: Request<{}, {}, ChatRequest>, res: Response): Promise<void> {
    const { messages, model, responseMode } = req.body;

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      res.status(400).json({ success: false, error: 'Bad Request: "messages" must be a non-empty array.' });
      return;
    }

    for (let i = 0; i < messages.length; i++) {
      const msg = messages[i];
      if (!msg || typeof msg !== 'object') {
        res.status(400).json({ success: false, error: `Bad Request: Message at index ${i} is invalid.` });
        return;
      }
      if (!msg.role || !['system', 'user', 'assistant'].includes(msg.role)) {
        res.status(400).json({ success: false, error: `Bad Request: Message at index ${i} has an invalid role.` });
        return;
      }
      if (typeof msg.content !== 'string') {
        res.status(400).json({ success: false, error: `Bad Request: Message at index ${i} content must be a string.` });
        return;
      }
    }

    const validMessages = messages.filter((m) => m.content.trim().length > 0 || (m.images && m.images.length > 0));
    if (validMessages.length === 0) {
      res.status(400).json({ success: false, error: 'Bad Request: No messages with text content or images.' });
      return;
    }

    try {
      const preferredModel = model || OllamaService.getSelectedModel();
      const hasImages = validMessages.some((m) => m.images && m.images.length > 0);
      
      let availableModels: string[] = [];
      try {
        const status = await OllamaService.getSystemStatus();
        availableModels = status.availableModels;
      } catch (e) {
        // ignore
      }

      const userMessages = validMessages.filter((m) => m.role === 'user');
      const latestUserMessage = userMessages[userMessages.length - 1];
      const userPrompt = latestUserMessage?.content || '';

      let activeModel = '';
      let finalMessages = validMessages;

      if (hasImages) {
        let visionModel = '';
        try {
          visionModel = ModelRouter.getVisionModel(availableModels, preferredModel);
        } catch (err: any) {
          res.status(400).json({ success: false, error: err.message });
          return;
        }

        const intent = ModelRouter.detectIntent(userPrompt, responseMode);
        const secondModelRequired = ModelRouter.isSecondModelRequired(intent, responseMode) && !isVisionModel(preferredModel);

        if (process.env.DEBUG_VISION !== 'false') {
          console.log(`[DEBUG] ✓ Intent detected: ${intent}`);
          console.log(`[DEBUG] ✓ Vision provider: Ollama`);
          console.log(`[DEBUG] ✓ Vision model: ${visionModel}`);
          console.log(`[DEBUG] ✓ Second model required: ${secondModelRequired ? 'Yes' : 'No'}`);
        }

        if (secondModelRequired) {
          const allImages: string[] = [];
          validMessages.forEach(m => {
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
            console.error('[ChatController] Stage 1 Vision Understanding failed:', err.message);
            res.status(400).json({ success: false, error: "I couldn't accurately understand the uploaded image." });
            return;
          }

          if (process.env.DEBUG_VISION !== 'false') {
            console.log(`[DEBUG] ✓ OCR completed / Vision extraction completed`);
            console.log(`[DEBUG] ✓ Context extracted: ${extractedContext.length} characters`);
          }

          finalMessages = validMessages.map((m) => {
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
            console.log(`[DEBUG] ✓ Prompt sent to coding/reasoning model:\n`, JSON.stringify(finalMessages.map(m => ({ role: m.role, content: m.content.substring(0, 100) + '...' })), null, 2));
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

      const response = await OllamaService.chat(finalMessages, activeModel, false, responseMode);
      const chatResponse: ChatResponse = {
        success: true,
        message: { role: response.message.role, content: response.message.content },
        model:   response.model
      };
      res.status(200).json(chatResponse);
    } catch (error: any) {
      console.error('[ChatController] handleChat error:', error.message);
      let statusCode = 500;
      if (error.message.includes('offline') || error.message.includes('unreachable')) statusCode = 503;
      else if (error.message.includes('not available') || error.message.includes('pull'))  statusCode = 404;
      res.status(statusCode).json({ success: false, error: error.message });
    }
  }

  /**
   * Handle streaming chat requests using SSE.
   * Applies rolling context window before sending to Ollama.
   * Emits performance metrics in the final [DONE] event.
   */
  public static async handleChatStream(req: Request<{}, {}, ChatRequest>, res: Response): Promise<void> {
    const { messages, model, historyWindow, responseMode, factCheck } = req.body;

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      res.status(400).json({ success: false, error: 'Bad Request: "messages" must be a non-empty array.' });
      return;
    }

    for (let i = 0; i < messages.length; i++) {
      const msg = messages[i];
      if (!msg || typeof msg !== 'object') {
        res.status(400).json({ success: false, error: `Bad Request: Message at index ${i} is invalid.` });
        return;
      }
      if (!msg.role || !['system', 'user', 'assistant'].includes(msg.role)) {
        res.status(400).json({ success: false, error: `Bad Request: Message at index ${i} has an invalid role.` });
        return;
      }
      if (typeof msg.content !== 'string') {
        res.status(400).json({ success: false, error: `Bad Request: Message at index ${i} content must be a string.` });
        return;
      }
    }

    const validMessages = messages.filter((m) => m.content.trim().length > 0 || (m.images && m.images.length > 0));
    if (validMessages.length === 0) {
      res.status(400).json({ success: false, error: 'Bad Request: No messages with text content or images.' });
      return;
    }

    const totalStartMs = Date.now();

    // Apply rolling context window to keep prompt compact
    const windowedMessages = MemoryService.getRollingHistory(validMessages, historyWindow);

    // Set up SSE headers
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const activeMode = responseMode || 'fast';
    const execMode = (activeMode === 'fast' || activeMode === 'coding') ? 'fast' : 'reasoning';

    const preferredModel = model || OllamaService.getSelectedModel();
    const hasImages = validMessages.some((m) => m.images && m.images.length > 0);
    
    let availableModels: string[] = [];
    try {
      const status = await OllamaService.getSystemStatus();
      availableModels = status.availableModels;
    } catch (e) {
      // ignore
    }

    if (process.env.DEBUG_VISION !== 'false') {
      console.log(`[DEBUG] ✓ Backend received request. hasImages: ${hasImages}`);
      if (hasImages) {
        validMessages.forEach((m, idx) => {
          if (m.images && m.images.length > 0) {
            m.images.forEach((img, imgIdx) => {
              const mime = img.startsWith('iVBORw0KGgo') ? 'image/png' : img.startsWith('/9j/') ? 'image/jpeg' : img.startsWith('UklGR') ? 'image/webp' : 'unknown';
              console.log(`[DEBUG]   Message index ${idx}, Image index ${imgIdx}: exists=true, length=${img.length}, detected_mime=${mime}, prefix=${img.substring(0, 30)}...`);
            });
          }
        });
      }
    }

    const userMessages = validMessages.filter((m) => m.role === 'user');
    const latestUserMessage = userMessages[userMessages.length - 1];
    const userPrompt = latestUserMessage?.content || '';

    let activeModel = '';
    let finalMessages = windowedMessages;

    if (hasImages) {
      let visionModel = '';
      try {
        visionModel = ModelRouter.getVisionModel(availableModels, preferredModel);
      } catch (err: any) {
        res.write(`data: ${JSON.stringify({ error: err.message })}\n\n`);
        res.end();
        return;
      }

      const intent = ModelRouter.detectIntent(userPrompt, responseMode);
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
        windowedMessages.forEach(m => {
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
          console.error('[ChatController] Stage 1 Vision Understanding failed:', err.message);
          res.write(`data: ${JSON.stringify({ error: "I couldn't accurately understand the uploaded image." })}\n\n`);
          res.end();
          return;
        }

        res.write(`data: ${JSON.stringify({ thinking: "✓ Stage 1 Complete: Extracted text & details.\n🔍 Stage 2: Solving & generating response...\n\n" })}\n\n`);

        if (process.env.DEBUG_VISION !== 'false') {
          console.log(`[DEBUG] ✓ OCR completed / Vision extraction completed`);
          console.log(`[DEBUG] ✓ Context extracted: ${extractedContext.length} characters`);
        }

        finalMessages = windowedMessages.map((m) => {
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
          console.log(`[DEBUG] ✓ Prompt sent to coding/reasoning model:\n`, JSON.stringify(finalMessages.map(m => ({ role: m.role, content: m.content.substring(0, 100) + '...' })), null, 2));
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

    try {
      const generationStartMs = Date.now();
      
      console.log("\n=================== [OLLAMA REQUEST] ===================");
      console.log(`TIME: ${new Date().toISOString()}`);
      console.log(`MODEL: ${activeModel}`);
      console.log(`MODE: ${activeMode}`);
      console.log(`FACT-CHECK: ${factCheck ? 'ENABLED' : 'DISABLED'}`);
      console.log(`PAYLOAD MESSAGES:\n`, JSON.stringify(finalMessages, null, 2));
      console.log("========================================================\n");

      const stream = await OllamaService.chatStream(finalMessages, activeModel, activeMode, factCheck);

      let buffer     = '';
      let promptTokens = 0;
      let completionTokens = 0;
      let contentText = '';
      let thinkingText = '';
      let evalDurationNs = 0;
      let promptEvalDurationNs = 0;
      let insideThink = false;

      stream.on('data', (chunk: Buffer) => {
        buffer += chunk.toString();
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const parsed = JSON.parse(line);
            let contentToken = '';
            let thinkingToken = '';
            
            if (parsed.message?.content) {
              let remaining = parsed.message.content;
              while (remaining.length > 0) {
                if (!insideThink) {
                  const thinkIndex = remaining.indexOf('<think>');
                  if (thinkIndex !== -1) {
                    contentToken += remaining.substring(0, thinkIndex);
                    insideThink = true;
                    remaining = remaining.substring(thinkIndex + 7);
                  } else {
                    contentToken += remaining;
                    remaining = '';
                  }
                } else {
                  const endThinkIndex = remaining.indexOf('</think>');
                  if (endThinkIndex !== -1) {
                    thinkingToken += remaining.substring(0, endThinkIndex);
                    insideThink = false;
                    remaining = remaining.substring(endThinkIndex + 8);
                  } else {
                    thinkingToken += remaining;
                    remaining = '';
                  }
                }
              }
            }

            if (parsed.message?.thinking) {
              thinkingToken += parsed.message.thinking;
            }

            if (contentToken) {
              contentText += contentToken;
              res.write(`data: ${JSON.stringify({ content: contentToken })}\n\n`);
            }
            if (thinkingToken && execMode === 'reasoning') {
              thinkingText += thinkingToken;
              res.write(`data: ${JSON.stringify({ thinking: thinkingToken })}\n\n`);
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
          } catch {
            // Ignore malformed JSON lines
          }
        }
      });

      stream.on('end', () => {
        if (buffer.trim()) {
          try {
            const parsed = JSON.parse(buffer);
            let contentToken = '';
            let thinkingToken = '';
            
            if (parsed.message?.content) {
              let remaining = parsed.message.content;
              while (remaining.length > 0) {
                if (!insideThink) {
                  const thinkIndex = remaining.indexOf('<think>');
                  if (thinkIndex !== -1) {
                    contentToken += remaining.substring(0, thinkIndex);
                    insideThink = true;
                    remaining = remaining.substring(thinkIndex + 7);
                  } else {
                    contentToken += remaining;
                    remaining = '';
                  }
                } else {
                  const endThinkIndex = remaining.indexOf('</think>');
                  if (endThinkIndex !== -1) {
                    thinkingToken += remaining.substring(0, endThinkIndex);
                    insideThink = false;
                    remaining = remaining.substring(endThinkIndex + 8);
                  } else {
                    thinkingToken += remaining;
                    remaining = '';
                  }
                }
              }
            }

            if (parsed.message?.thinking) {
              thinkingToken += parsed.message.thinking;
            }

            if (contentToken) {
              contentText += contentToken;
              res.write(`data: ${JSON.stringify({ content: contentToken })}\n\n`);
            }
            if (thinkingToken && execMode === 'reasoning') {
              thinkingText += thinkingToken;
              res.write(`data: ${JSON.stringify({ thinking: thinkingToken })}\n\n`);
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
        const promptConstructionMs = promptEvalDurationNs > 0 ? Math.round(promptEvalDurationNs / 1_000_000) : (generationStartMs - totalStartMs);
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
          tokensPerSec,
          historyMessagesCount: windowedMessages.filter(m => m.role !== 'system').length,
          promptConstructionMs,
          generationMs,
          totalMs,
          mode: activeMode,
          executionMode: execMode,
          model: activeModel,
          reasoningEnabled: execMode === 'reasoning',
          promptTemplate: getBaseSystemPrompt(activeMode)
        };
        res.write(`data: ${JSON.stringify({ done: true, metrics })}\n\n`);
        res.end();
      });

      stream.on('error', (err: any) => {
        console.error('[ChatController] Ollama stream error:', err);
        res.write(`data: ${JSON.stringify({ error: err.message || 'Stream failed' })}\n\n`);
        res.end();
      });
    } catch (error: any) {
      console.error('[ChatController] Stream init error:', error.message);
      res.write(`data: ${JSON.stringify({ error: error.message || 'Server failed to start streaming' })}\n\n`);
      res.end();
    }
  }

  /**
   * Retrieve current system and Ollama status.
   */
  public static async handleStatus(_req: Request, res: Response): Promise<void> {
    try {
      const status = await OllamaService.getSystemStatus();
      res.status(200).json(status);
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message || 'Failed to retrieve system status.' });
    }
  }

  /**
   * Get list of installed Ollama models.
   */
  public static async handleGetModels(_req: Request, res: Response): Promise<void> {
    try {
      const status = await OllamaService.getSystemStatus();
      if (!status.ollamaOnline) {
        res.status(503).json({ success: false, error: 'Ollama service is offline.' });
        return;
      }
      res.status(200).json({ models: status.availableModels });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message || 'Failed to retrieve models.' });
    }
  }

  /**
   * Switch the active model.
   */
  public static async handleSelectModel(req: Request<{}, {}, { model: string }>, res: Response): Promise<void> {
    const { model } = req.body;
    if (!model) {
      res.status(400).json({ success: false, error: 'Bad Request: "model" is required.' });
      return;
    }

    try {
      if (isEmbeddingModel(model)) {
        res.status(400).json({ success: false, error: `Model '${model}' is an embedding model and cannot be selected as a chat model.` });
        return;
      }

      const status = await OllamaService.getSystemStatus();
      if (!status.ollamaOnline) {
        res.status(503).json({ success: false, error: 'Ollama service is offline.' });
        return;
      }

      const targetModel = model.toLowerCase();
      const isAvailable = status.availableModels.some(
        (n) =>
          n.toLowerCase() === targetModel ||
          n.toLowerCase().startsWith(`${targetModel}:`) ||
          targetModel.startsWith(`${n.toLowerCase()}:`)
      );

      if (!isAvailable) {
        res.status(400).json({ success: false, error: `Model '${model}' is not available locally.` });
        return;
      }

      OllamaService.setSelectedModel(model);
      res.status(200).json({ success: true, message: `Switched to ${model}`, model });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message || 'Failed to select model.' });
    }
  }

  /**
   * Delete an installed model.
   */
  public static async handleDeleteModel(req: Request<{}, {}, { model: string }>, res: Response): Promise<void> {
    const { model } = req.body;
    if (!model) {
      res.status(400).json({ success: false, error: 'Bad Request: "model" is required.' });
      return;
    }

    try {
      await OllamaService.deleteModel(model);
      res.status(200).json({ success: true, message: `Model ${model} deleted successfully.` });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message || 'Failed to delete model.' });
    }
  }
}
