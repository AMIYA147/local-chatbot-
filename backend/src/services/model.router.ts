import { isVisionModel } from './ollama.service.js';

export interface RoutingParams {
  hasImages: boolean;
  preferredModel: string;
  pdfMode: boolean;
  responseMode?: 'fast' | 'reasoning' | 'coding' | 'teacher';
  availableModels?: string[];
  userPrompt?: string;
}

export class ModelRouter {
  /**
   * Resolves the active vision model (vision provider) based on available models or environment.
   */
  public static getVisionModel(availableModels: string[], preferredModel: string): string {
    if (isVisionModel(preferredModel)) {
      return preferredModel;
    }
    const foundVisionModel = availableModels.find(m => isVisionModel(m));
    if (foundVisionModel) {
      return foundVisionModel;
    }
    
    // Check environment or fallback
    const envVision = process.env.VISION_MODEL || 'llava:7b';
    return envVision;
  }

  /**
   * Detects the user's intent from their prompt text.
   */
  public static detectIntent(userPrompt: string, responseMode?: string): string {
    const prompt = userPrompt.toLowerCase().trim();
    if (!prompt) return 'image_description';

    if (
      prompt.includes('ocr') ||
      prompt.includes('read text') ||
      prompt.includes('read the text') ||
      prompt.includes('extract text') ||
      prompt.includes('transcribe') ||
      prompt.includes('text only') ||
      prompt.includes('get text')
    ) {
      return 'ocr_only';
    }

    if (
      prompt.includes('code') ||
      prompt.includes('leetcode') ||
      prompt.includes('hackerrank') ||
      prompt.includes('programming') ||
      prompt.includes('python') ||
      prompt.includes('java') ||
      prompt.includes('javascript') ||
      prompt.includes('typescript') ||
      prompt.includes('c++') ||
      prompt.includes('rust') ||
      prompt.includes('bug') ||
      prompt.includes('error') ||
      prompt.includes('exception') ||
      prompt.includes('stack trace') ||
      prompt.includes('solve this problem') ||
      prompt.includes('fix this') ||
      prompt.includes('implementation') ||
      prompt.includes('compile')
    ) {
      return 'coding_problem';
    }

    if (
      prompt.includes('equation') ||
      prompt.includes('math') ||
      prompt.includes('calculate') ||
      prompt.includes('integral') ||
      prompt.includes('derivative') ||
      prompt.includes('formula') ||
      prompt.includes('algebra') ||
      prompt.includes('calculus') ||
      prompt.includes('matrix') ||
      prompt.includes('solve')
    ) {
      return 'math_problem';
    }

    if (
      prompt.includes('circuit') ||
      prompt.includes('schematic') ||
      prompt.includes('diagram') ||
      prompt.includes('waveform') ||
      prompt.includes('timing') ||
      prompt.includes('flowchart') ||
      prompt.includes('graph') ||
      prompt.includes('chart')
    ) {
      return 'diagram_explanation';
    }

    if (
      prompt.includes('ui') ||
      prompt.includes('ux') ||
      prompt.includes('screenshot') ||
      prompt.includes('interface') ||
      prompt.includes('layout') ||
      prompt.includes('button') ||
      prompt.includes('design') ||
      prompt.includes('css') ||
      prompt.includes('html')
    ) {
      return 'ui_analysis';
    }

    if (
      prompt.includes('document') ||
      prompt.includes('page') ||
      prompt.includes('pdf') ||
      prompt.includes('book') ||
      prompt.includes('paper') ||
      prompt.includes('article')
    ) {
      return 'document_question';
    }

    if (
      prompt.includes('what is this') ||
      prompt.includes('describe') ||
      prompt.includes('description') ||
      prompt.includes('identify') ||
      prompt.includes('what do you see') ||
      prompt.includes('who is') ||
      prompt.includes('what is shown') ||
      prompt.includes('explain this image') ||
      prompt.includes('analyze this image')
    ) {
      return 'image_description';
    }

    return 'general_visual_question';
  }

  /**
   * Determines if Stage 2 (coding/reasoning model execution) is required.
   */
  public static isSecondModelRequired(intent: string, responseMode?: string): boolean {
    const mode = responseMode || 'fast';
    switch (intent) {
      case 'image_description':
      case 'ocr_only':
        return false;
      case 'coding_problem':
      case 'math_problem':
      case 'ui_analysis':
      case 'document_question':
        return true;
      case 'diagram_explanation':
      case 'general_visual_question':
        return mode !== 'fast';
      default:
        return false;
    }
  }

  /**
   * Intelligently route user query requests to the best local model
   * based on images, PDF, and reasoning modes.
   */
  public static routeRequest(params: RoutingParams): string {
    const { hasImages, preferredModel, availableModels = [] } = params;

    // Vision Route: If images are attached, determine if a text model or vision model is final
    if (hasImages) {
      const visionModel = this.getVisionModel(availableModels, preferredModel);
      
      // If preferredModel is not available or is not vision, check available models
      const isPreferredVision = isVisionModel(preferredModel);
      const hasVisionCapability = isPreferredVision || availableModels.some(m => isVisionModel(m));
      if (!hasVisionCapability) {
        throw new Error('Vision model unavailable.');
      }

      const intent = this.detectIntent(params.userPrompt || '', params.responseMode);
      const secondModelRequired = this.isSecondModelRequired(intent, params.responseMode);

      if (secondModelRequired && !isPreferredVision) {
        return preferredModel;
      }
      return visionModel;
    }

    // Default Route: Return the student's selected preferred text model (e.g. qwen3)
    return preferredModel;
  }
}
