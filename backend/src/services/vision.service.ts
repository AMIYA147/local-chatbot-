import { OllamaService } from './ollama.service.js';

export class VisionPromptFactory {
  /**
   * Generates a tailored vision understanding system prompt based on user intent.
   */
  public static getPromptForIntent(intent: string): string {
    switch (intent) {
      case 'coding_problem':
        return (
          `You are an expert programming OCR and context extraction assistant.\n` +
          `Read the programming problem carefully. Extract the problem statement, visible code, constraints, and input/output examples.\n` +
          `Do not solve the problem. Do not explain the code. Do not generate a solution.\n` +
          `Return only the extracted structured content.`
        );
      case 'math_problem':
        return (
          `You are an expert mathematical OCR and equation extraction assistant.\n` +
          `Extract every equation exactly. Preserve mathematical symbols and formatting (LaTeX style where possible).\n` +
          `Do not solve the equation. Do not show steps. Do not explain the math.\n` +
          `Return only the extracted content.`
        );
      case 'diagram_explanation':
        return (
          `You are a visual diagram understanding assistant.\n` +
          `Identify all components, labels, connections, arrows, flow directions, and annotations in the diagram.\n` +
          `Return only the extracted information describing the layout, elements, and relations.`
        );
      case 'ui_analysis':
        return (
          `You are a UI/UX and screenshot analysis assistant.\n` +
          `Describe the layout, buttons, text, input fields, menus, dialogs, colors, and navigation elements exactly.\n` +
          `Do not redesign or suggest improvements. Return only the description of what is visible.`
        );
      case 'ocr_only':
        return (
          `You are a high-accuracy OCR assistant.\n` +
          `Extract all visible text exactly. Preserve spacing and formatting.\n` +
          `Do not add explanations or commentary. Return only the extracted text.`
        );
      case 'image_description':
        return (
          `You are a visual description assistant.\n` +
          `Describe everything visible in the image accurately and concisely. Only perform OCR on text if it is essential to the description.`
        );
      default:
        return (
          `You are a visual understanding assistant.\n` +
          `Extract all relevant context, text, and structures visible in the image to help a text model answer the user query.\n` +
          `Do not solve, analyze, or explain the content. Return only the extracted information.`
        );
    }
  }
}

export class VisionService {
  /**
   * Run Stage 1 Vision Understanding: sends image with intent-specific prompt to the vision model
   */
  public static async getVisionUnderstanding(
    images: string[],
    intent: string,
    modelName: string
  ): Promise<string> {
    const prompt = VisionPromptFactory.getPromptForIntent(intent);

    if (process.env.DEBUG_VISION !== 'false') {
      console.log(`[DEBUG] ✓ Generated vision prompt:\n${prompt}`);
    }

    // We send a single-turn request to the vision model to get the extraction
    const response = await OllamaService.chat(
      [
        {
          role: 'system',
          content: prompt
        },
        {
          role: 'user',
          content: 'Analyze this image and extract information.',
          images
        }
      ],
      modelName,
      true // skip validation since model check was already done
    );

    const extractedText = response.message?.content;
    if (!extractedText || !extractedText.trim()) {
      throw new Error("I couldn't accurately understand the uploaded image.");
    }
    return extractedText;
  }
}
