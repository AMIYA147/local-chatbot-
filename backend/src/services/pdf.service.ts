/**
 * PdfService (v2)
 * Handles PDF parsing and text chunking for the RAG v2 pipeline.
 * Storage is delegated to VectorService (SQLite).
 *
 * pdf-parse@2.x API:
 *   - No default callable function — exports a CLASS: `PDFParse`
 *   - Usage: new PDFParse({ data: Buffer }) → await parser.getText()
 *   - getText() returns: { text: string, total: number, pages: [...] }
 */

import crypto from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

// 1 token ≈ 4 characters (rough estimate for English text)
// Default: ~180 tokens → 750 chars per chunk; ~30 token overlap → 125 chars
const CHUNK_SIZE    = parseInt(process.env.CHUNK_SIZE    ?? '750', 10);
const CHUNK_OVERLAP = parseInt(process.env.CHUNK_OVERLAP ?? '125',  10);

/**
 * Dynamically import PDFParse from pdf-parse@2.x.
 * pdf-parse@2.x exports a named class { PDFParse } — NOT a default callable function.
 * Dynamic import is used to correctly resolve ESM named exports at runtime.
 */
async function getPdfParse(): Promise<new (opts: { data: Buffer | Uint8Array }) => any> {
  const mod = await import('pdf-parse');

  // ── Diagnostic logging (aids debugging import shape mismatches) ──────────
  console.log('[PdfService] pdf-parse module keys:', Object.keys(mod));
  console.log('[PdfService] typeof mod.PDFParse:', typeof (mod as any).PDFParse);
  console.log('[PdfService] typeof mod.default:', typeof (mod as any).default);

  // pdf-parse@2.x ESM exports: { PDFParse, VerbosityLevel, ... }
  const PDFParse = (mod as any).PDFParse
    ?? (mod as any).default?.PDFParse
    ?? (mod as any).default;

  if (typeof PDFParse !== 'function') {
    throw new Error(
      `[PdfService] Could not resolve PDFParse constructor from pdf-parse. ` +
      `Module shape: ${JSON.stringify(Object.keys(mod))}. ` +
      `typeof PDFParse: ${typeof PDFParse}. ` +
      `Ensure pdf-parse@2.x is installed correctly.`
    );
  }

  return PDFParse;
}

export class PdfService {
  /**
   * Parse a PDF buffer and return its full text content and page count.
   *
   * Uses the pdf-parse@2.x class-based API:
   *   const parser = new PDFParse({ data: buffer });
   *   const result = await parser.getText();
   *   → result.text: string, result.total: number (page count)
   */
  public static async parseBuffer(buffer: Buffer): Promise<{ text: string; pageCount: number }> {
    if (!buffer || buffer.length === 0) {
      throw new Error('PDF file is empty.');
    }

    let text = '';
    let pageCount = 1;

    try {
      const PDFParse = await getPdfParse();

      // Construct parser with Buffer (pdf-parse@2.x auto-converts to Uint8Array)
      const parser = new PDFParse({ data: buffer });
      const result = await parser.getText();

      // getText() returns { text: string, total: number, pages: [...] }
      text      = (result.text ?? '').trim();
      pageCount = (result as any).total ?? (result as any).numpages ?? 1;

      // Cleanup to free memory
      if (typeof (parser as any).destroy === 'function') {
        await (parser as any).destroy();
      }
    } catch (err: any) {
      console.error('[PdfService] parseBuffer error:', err.message);
      throw new Error(err.message || 'Failed to parse PDF document.');
    }

    if (!text) {
      throw new Error(
        'Could not extract any text from the PDF. ' +
        'The file may be image-only, empty, or password-protected.'
      );
    }

    return { text, pageCount };
  }

  /**
   * Split document text into overlapping chunks.
   * Strategy: split on double newlines (paragraph boundaries) to avoid
   * cutting mid-sentence, then apply size + overlap constraints.
   *
   * @param text       - Full document text
   * @param chunkSize  - Target character count per chunk
   * @param overlap    - Overlap character count between consecutive chunks
   * @returns          Array of non-empty chunk strings
   */
  public static chunkText(
    text: string,
    chunkSize  = CHUNK_SIZE,
    overlap    = CHUNK_OVERLAP
  ): string[] {
    const paragraphs = text
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter((p) => p.length > 0);

    const chunks: string[] = [];
    let current = '';

    for (const para of paragraphs) {
      // If this paragraph alone exceeds chunkSize, split it on single newlines
      if (para.length > chunkSize) {
        const lines = para.split(/\n/).filter((l) => l.trim().length > 0);
        for (const line of lines) {
          if (current.length + line.length + 1 > chunkSize && current.length > 0) {
            chunks.push(current.trim());
            current = current.slice(-overlap) + '\n' + line;
          } else {
            current = current ? current + '\n' + line : line;
          }
        }
        continue;
      }

      if (current.length + para.length + 2 > chunkSize && current.length > 0) {
        chunks.push(current.trim());
        // Preserve overlap context from the end of the previous chunk
        const overlapText = current.slice(-overlap);
        current = overlapText + '\n\n' + para;
      } else {
        current = current ? current + '\n\n' + para : para;
      }
    }

    if (current.trim().length > 0) {
      chunks.push(current.trim());
    }

    // Fallback: simple character-level split if paragraph splitting produced nothing
    if (chunks.length === 0 && text.trim().length > 0) {
      for (let i = 0; i < text.length; i += chunkSize - overlap) {
        const chunk = text.slice(i, i + chunkSize);
        if (chunk.trim()) chunks.push(chunk);
      }
    }

    return chunks.filter((c) => c.trim().length > 0);
  }

  /**
   * Estimate the approximate page number for a chunk based on its position.
   */
  public static estimatePageNum(
    chunkIndex: number,
    totalChunks: number,
    totalPages: number
  ): number {
    if (totalChunks === 0) return 1;
    return Math.ceil(((chunkIndex + 1) / totalChunks) * totalPages) || 1;
  }

  /**
   * Generate a cryptographically random UUID for documents or chunks.
   */
  public static generateId(): string {
    return crypto.randomUUID();
  }
}
