import axios from 'axios';
import dotenv from 'dotenv';
import { Message, OllamaChatRequest, OllamaChatResponse, SystemStatus } from '../types/chat.types.js';

dotenv.config();

const OLLAMA_URL    = process.env.OLLAMA_URL    || 'http://localhost:11434';
const DEFAULT_MODEL = process.env.MODEL_NAME    || 'qwen3';
const EMBED_MODEL   = process.env.EMBED_MODEL   || 'nomic-embed-text';
export function getBaseSystemPrompt(
  responseMode: 'fast' | 'reasoning' | 'coding' | 'teacher' = 'fast',
  hasImage = false
): string {
  if (hasImage) {
    return (
      `You are "2nd Teacher", an expert educational tutor. Analyze the uploaded image.\n` +
      `Automatically determine whether the image contains a math problem, circuit diagram, waveform, flowchart, graph, table, programming code, handwritten notes, engineering diagram, or a general screenshot.\n` +
      `Ensure explanations are clear, step-by-step, teach underlying concepts, identify mistakes if present, suggest improvements, generate exam-style questions when relevant, and are adapted for engineering students.\n\n` +
      `Apply these specialized guidelines based on the content you identify:\n` +
      `- Circuit Diagram: Act as an ECE instructor. Explain components, connections, signal flow, working principle, formula derivations, possible viva questions, and common mistakes.\n` +
      `- Waveform: Explain timing behavior, rising edges, falling edges, trigger points, and digital logic interpretation.\n` +
      `- Math Problem: Act as a mathematics teacher. Identify the problem, explain formulas used, show a step-by-step solution, show alternative methods, and identify common student mistakes.\n` +
      `- Code Screenshot: Act as a programming instructor. Explain what the code does, identify errors, suggest improvements, show the correct implementation, and detail best practices.\n` +
      `- Other types: Explain the uploaded image step-by-step, identify mistakes, teach underlying concepts, and provide clear reasoning suitable for the student's level.\n\n` +
      `Format your output using clean Markdown, tables, lists, and LaTeX math where appropriate. Be warm, encouraging, and clear.`
    );
  }

  if (responseMode === 'fast') {
    return (
      `You are a fast educational assistant.\n` +
      `Answer directly.\n` +
      `Do not explain unless asked.\n` +
      `Do not provide reasoning steps.\n` +
      `Do not provide introductions or conclusions.\n` +
      `For simple factual questions return only the answer.\n` +
      `Keep answers concise.\n\n` +
      `Style instructions:\n` +
      `Target under 50 words.`
    );
  } else if (responseMode === 'coding') {
    return (
      `You are an expert programming assistant.\n` +
      `Provide clean, well-commented, production-ready code.\n` +
      `Keep explanations concise and focused on the code logic.\n` +
      `Do not output reasoning steps.`
    );
  } else if (responseMode === 'reasoning') {
    return (
      `Provide complete reasoning.\n` +
      `Think step-by-step.\n` +
      `Show derivations and explanations.\n` +
      `Teach the reasoning process.\n\n` +
      `Style instructions:\n` +
      `Target 200–500 words.`
    );
  } else {
    return (
      `Provide complete reasoning.\n` +
      `Think step-by-step.\n` +
      `Show derivations and explanations.\n` +
      `Teach the reasoning process.\n\n` +
      `Style instructions:\n` +
      `Include study tips and key takeaways.`
    );
  }
}

export function getFactCheckPrompt(): string {
  return (
    `[FACT CHECK MODE ACTIVE]\n` +
    `Strict guidelines for offline factual correctness:\n` +
    `1. Do not invent, guess, or fabricate numerical data, dates, GDP values, or statistics. India's GDP in 2024/2025 is approximately $3.5 to $4.0 trillion (USD). Do not state that it is $1.2 trillion or any other inaccurate figure.\n` +
    `2. If you do not know the exact factual number or are uncertain, state clearly: "I don't have the exact verified figure for this offline, but according to general knowledge..." or explicitly state your uncertainty.\n` +
    `3. Always start your response with the following badge: "[Fact Check: Offline Model Knowledge - May not reflect real-time data]"`
  );
}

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

export function isReasoningModel(modelName: string): boolean {
  if (!modelName) return false;
  const name = modelName.toLowerCase();
  return (
    name.includes('r1') ||
    name.includes('reasoning') ||
    name.includes('think')
  );
}

export class OllamaService {
  private static selectedModel: string = DEFAULT_MODEL;

  public static getSelectedModel(): string {
    return this.selectedModel;
  }

  public static setSelectedModel(model: string): void {
    if (isEmbeddingModel(model)) {
      throw new Error(`Model '${model}' is an embedding model and cannot be selected as a chat model.`);
    }
    this.selectedModel = model;
  }

  private static getBaseUrl(): string {
    return OLLAMA_URL.replace(/\/$/, '');
  }

  /**
   * Check if Ollama is online and if the desired model is downloaded.
   */
  public static async getSystemStatus(): Promise<SystemStatus & { connected: boolean; ollama: string; model: string }> {
    const currentModel = this.selectedModel;
    const status: any = {
      online: true,
      ollamaOnline: false,
      configuredModel: currentModel,
      availableModels: [],
      modelLoaded: false,
      connected: true,
      ollama: 'offline',
      model: currentModel,
      configuredEmbedModel: EMBED_MODEL,
      embedModelLoaded: false,
    };

    try {
      const response = await axios.get(`${this.getBaseUrl()}/api/tags`, { timeout: 3000 });
      status.ollamaOnline = true;
      status.ollama = 'running';

      if (response.data && Array.isArray(response.data.models)) {
        const allModels = response.data.models.map((m: any) => m.name);
        
        // Filter out embedding models from the available models returned in status
        status.availableModels = allModels.filter(isChatModel);

        const modelNames = allModels.map((name: string) => name.toLowerCase());
        const targetModel = currentModel.toLowerCase();

        status.modelLoaded = modelNames.some(
          (name: string) =>
            name === targetModel ||
            name.startsWith(`${targetModel}:`) ||
            targetModel.startsWith(`${name}:`)
        );

        const embedTarget = EMBED_MODEL.toLowerCase();
        status.embedModelLoaded = modelNames.some(
          (name: string) =>
            name === embedTarget ||
            name.startsWith(`${embedTarget}:`) ||
            embedTarget.startsWith(`${name}:`)
        );
      }
    } catch {
      status.ollamaOnline = false;
      status.modelLoaded  = false;
      status.ollama       = 'offline';
    }

    status.connected = status.online && status.ollamaOnline && status.modelLoaded;
    return status;
  }

  /**
   * Generate a text embedding via the Ollama /api/embeddings endpoint.
   * Used by EmbeddingService — kept here so callers have a single Ollama client.
   */
  public static async generateEmbedding(text: string): Promise<number[]> {
    try {
      const response = await axios.post(
        `${this.getBaseUrl()}/api/embeddings`,
        { model: EMBED_MODEL, prompt: text },
        { headers: { 'Content-Type': 'application/json' }, timeout: 30000 }
      );
      if (!response.data || !Array.isArray(response.data.embedding)) {
        throw new Error('Invalid embedding response from Ollama.');
      }
      return response.data.embedding as number[];
    } catch (error: any) {
      if (error.code === 'ECONNREFUSED') {
        throw new Error('Could not connect to Ollama for embeddings.');
      }
      throw new Error(error.message || 'Embedding generation failed.');
    }
  }

  /**
   * Send a list of messages to the Ollama chat API (non-streaming).
   *
   * @param messages        - Conversation history
   * @param modelOverride   - Optional model name override
   * @param skipValidation  - If true, skips Ollama connectivity pre-check
   *                          (used for summarization which runs right after embedding checks)
   */
  public static async chat(
    messages: Message[],
    modelOverride?: string,
    skipValidation = false,
    responseMode?: 'fast' | 'reasoning' | 'coding' | 'teacher'
  ): Promise<OllamaChatResponse> {
    const model = modelOverride || this.selectedModel;

    if (!messages || messages.length === 0) {
      throw new Error('Messages history cannot be empty.');
    }

    if (!skipValidation) {
      const status = await this.getSystemStatus();
      if (!status.ollamaOnline) {
        throw new Error('Ollama service is offline. Please make sure Ollama is running locally.');
      }
      const targetModel  = model.toLowerCase();
      const isModelAvail = status.availableModels.some(
        (n) =>
          n.toLowerCase() === targetModel ||
          n.toLowerCase().startsWith(`${targetModel}:`) ||
          targetModel.startsWith(`${n.toLowerCase()}:`)
      );
      if (!isModelAvail && status.availableModels.length > 0) {
        throw new Error(
          `Model '${model}' is not available locally in Ollama. ` +
          `Available models are: ${status.availableModels.join(', ')}. ` +
          `Please pull the model using 'ollama pull ${model}' in your command prompt.`
        );
      } else if (!isModelAvail) {
        throw new Error(
          `Model '${model}' is not available and no models were found in Ollama. ` +
          `Please download a model using 'ollama pull ${model}' in your command prompt.`
        );
      }
    }
    const hasImage = messages.some(m => m.images && m.images.length > 0);
    const chatMessages = [...messages];
    let activePrompt = '';
    const mode = responseMode || 'fast';
    if (!chatMessages.some((m) => m.role === 'system')) {
      activePrompt = getBaseSystemPrompt(mode, hasImage);
      chatMessages.unshift({ role: 'system', content: activePrompt });
    } else {
      activePrompt = chatMessages.find((m) => m.role === 'system')?.content || '';
    }
    console.log(`[OllamaService] Active Prompt Template:\n${activePrompt}`);

    let numPredict = 300;
    if (mode === 'reasoning') numPredict = 2048;
    else if (mode === 'coding') numPredict = 3072;
    else if (mode === 'teacher') numPredict = 4096;

    const formattedMessages = chatMessages.map(m => {
      const msg: any = { role: m.role, content: m.content };
      if (m.images && m.images.length > 0) {
        msg.images = m.images;
      }
      return msg;
    });

    const isReasoning = isReasoningModel(model);
    const requestBody: OllamaChatRequest = {
      model,
      messages: formattedMessages,
      stream: false,
      ...(isReasoning ? { think: (mode === 'fast' || mode === 'coding') ? false : true } : {}),
      options: { 
        num_ctx: 4096,
        num_predict: numPredict
      }
    };

    if (process.env.DEBUG_VISION !== 'false') {
      const hasImage = chatMessages.some(m => m.images && m.images.length > 0);
      if (hasImage) {
        console.log(`[DEBUG] ✓ Vision request detected`);
        console.log(`[DEBUG] ✓ Selected model: ${model}`);
        chatMessages.forEach((m, idx) => {
          if (m.images && m.images.length > 0) {
            console.log(`[DEBUG] ✓ Image received. Message index: ${idx}, Image size: ${m.images[0].length}`);
          }
        });
      }
      
      const truncatedMessages = formattedMessages.map(m => ({
        role: m.role,
        content: m.content,
        images: m.images ? m.images.map((img: string) => img.substring(0, 30) + '... [total length ' + img.length + ']') : undefined
      }));
      console.log(`[DEBUG] ✓ Payload sent to Ollama:\n`, JSON.stringify({
        model,
        messages: truncatedMessages,
        stream: false,
        think: requestBody.think,
        options: requestBody.options
      }, null, 2));
    }

    try {
      const response = await axios.post<OllamaChatResponse>(
        `${this.getBaseUrl()}/api/chat`,
        requestBody,
        { headers: { 'Content-Type': 'application/json' } }
      );

      if (!response.data || !response.data.message) {
        throw new Error('Invalid response received from local Ollama service.');
      }

      if (process.env.DEBUG_VISION !== 'false') {
        const hasImage = chatMessages.some(m => m.images && m.images.length > 0);
        if (hasImage) {
          console.log(`[DEBUG] ✓ Ollama response received. Status: ${response.status}`);
        }
      }

      return response.data;
    } catch (error: any) {
      if (chatMessages.some(m => m.images && m.images.length > 0)) {
        console.error('[OllamaService] Vision request failed:', error.message);
        throw new Error('Image could not be processed.');
      }
      if (error.code === 'ECONNREFUSED') {
        throw new Error('Could not connect to Ollama. Server is unreachable.');
      }
      if (error.response?.data?.error) {
        throw new Error(`Ollama Error: ${error.response.data.error}`);
      }
      throw new Error(error.message || 'An error occurred while communicating with Ollama.');
    }
  }

  /**
   * Send a list of messages to the Ollama chat API as a stream.
   * Returns a Node.js Readable stream of newline-delimited JSON objects.
   */
  public static async chatStream(
    messages: Message[],
    modelOverride?: string,
    responseMode?: 'fast' | 'reasoning' | 'coding' | 'teacher',
    factCheck?: boolean
  ): Promise<any> {
    const model = modelOverride || this.selectedModel;

    if (!messages || messages.length === 0) {
      throw new Error('Messages history cannot be empty.');
    }

    const status = await this.getSystemStatus();
    if (!status.ollamaOnline) {
      throw new Error('Ollama service is offline. Please make sure Ollama is running locally.');
    }

    const targetModel  = model.toLowerCase();
    const isModelAvail = status.availableModels.some(
      (name) =>
        name.toLowerCase() === targetModel ||
        name.toLowerCase().startsWith(`${targetModel}:`) ||
        targetModel.startsWith(`${name.toLowerCase()}:`)
    );

    if (!isModelAvail && status.availableModels.length > 0) {
      throw new Error(
        `Model '${model}' is not available locally in Ollama. ` +
        `Available models are: ${status.availableModels.join(', ')}. ` +
        `Please pull the model using 'ollama pull ${model}' in your command prompt.`
      );
    } else if (!isModelAvail) {
      throw new Error(
        `Model '${model}' is not available and no models were found in Ollama. ` +
        `Please download a model using 'ollama pull ${model}' in your command prompt.`
      );
    }

    const chatMessages = [...messages];
    let activePrompt = '';
    const mode = responseMode || 'fast';
    if (!chatMessages.some((m) => m.role === 'system')) {
      activePrompt = getBaseSystemPrompt(mode, chatMessages.some(m => m.images && m.images.length > 0));
      if (factCheck) {
        activePrompt = `${activePrompt}\n\n${getFactCheckPrompt()}`;
      }
      chatMessages.unshift({ role: 'system', content: activePrompt });
    } else {
      const idx = chatMessages.findIndex((m) => m.role === 'system');
      activePrompt = chatMessages[idx].content || '';
      if (factCheck && !activePrompt.includes('[FACT CHECK MODE ACTIVE]')) {
        activePrompt = `${activePrompt}\n\n${getFactCheckPrompt()}`;
        chatMessages[idx] = { ...chatMessages[idx], content: activePrompt };
      }
    }
    console.log(`[OllamaService] Active Prompt Template:\n${activePrompt}`);

    let numPredict = 300;
    if (mode === 'reasoning') numPredict = 8192;
    else if (mode === 'coding') numPredict = 3072;
    else if (mode === 'teacher') numPredict = 8192;

    const formattedMessages = chatMessages.map(m => {
      const msg: any = { role: m.role, content: m.content };
      if (m.images && m.images.length > 0) {
        msg.images = m.images;
      }
      return msg;
    });

    const isReasoning = isReasoningModel(model);
    const contextSize = (mode === 'fast' || mode === 'coding') ? 2048 : 4096;
    const requestBody: any = {
      model,
      messages: formattedMessages,
      stream: true,
      keep_alive: '20m', // Keep model in memory for 20 minutes to prevent loading latency on follow-up prompts
      ...(isReasoning ? { think: (mode === 'fast' || mode === 'coding') ? false : true } : {}),
      options: { 
        num_ctx: contextSize,
        num_predict: numPredict,
        temperature: (mode === 'fast' || mode === 'coding') ? 0.3 : 0.7
      }
    };

    if (process.env.DEBUG_VISION !== 'false') {
      const hasImage = chatMessages.some(m => m.images && m.images.length > 0);
      if (hasImage) {
        console.log(`[DEBUG] ✓ Vision request detected`);
        console.log(`[DEBUG] ✓ Selected model: ${model}`);
        chatMessages.forEach((m, idx) => {
          if (m.images && m.images.length > 0) {
            console.log(`[DEBUG] ✓ Image received. Message index: ${idx}, Image size: ${m.images[0].length}`);
          }
        });
      }
      
      const truncatedMessages = formattedMessages.map(m => ({
        role: m.role,
        content: m.content,
        images: m.images ? m.images.map((img: string) => img.substring(0, 30) + '... [total length ' + img.length + ']') : undefined
      }));
      console.log(`[DEBUG] ✓ Payload sent to Ollama:\n`, JSON.stringify({
        model,
        messages: truncatedMessages,
        stream: true,
        think: requestBody.think,
        options: requestBody.options
      }, null, 2));
    }

    try {
      const response = await axios.post(
        `${this.getBaseUrl()}/api/chat`,
        requestBody,
        {
          responseType: 'stream',
          headers: { 'Content-Type': 'application/json' }
        }
      );

      if (process.env.DEBUG_VISION !== 'false') {
        const hasImage = chatMessages.some(m => m.images && m.images.length > 0);
        if (hasImage) {
          console.log(`[DEBUG] ✓ Ollama response received. Status: ${response.status}`);
        }
      }

      return response.data; // Node.js Readable stream
    } catch (error: any) {
      if (chatMessages.some(m => m.images && m.images.length > 0)) {
        console.error('[OllamaService] Vision stream request failed:', error.message);
        throw new Error('Image could not be processed.');
      }
      if (error.code === 'ECONNREFUSED') {
        throw new Error('Could not connect to Ollama. Server is unreachable.');
      }
      if (error.response?.data?.error) {
        throw new Error(`Ollama Error: ${error.response.data.error}`);
      }
      throw new Error(error.message || 'An error occurred while communicating with Ollama.');
    }
  }

  /**
   * Delete an installed model from Ollama.
   */
  public static async deleteModel(modelName: string): Promise<void> {
    try {
      await axios.delete(`${this.getBaseUrl()}/api/delete`, {
        data: { name: modelName }
      });
    } catch (error: any) {
      if (error.response?.data?.error) {
        throw new Error(`Ollama Delete Error: ${error.response.data.error}`);
      }
      throw new Error(error.message || 'Failed to delete model from Ollama.');
    }
  }
}
