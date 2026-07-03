/**
 * MemoryService
 * Manages conversation context trimming for efficient token usage.
 * Implements a rolling context window that keeps only the N most recent turns,
 * preventing unbounded context growth over long conversations.
 */

import { Message } from '../types/chat.types.js';
import dotenv from 'dotenv';

dotenv.config();

const DEFAULT_HISTORY_WINDOW = parseInt(process.env.DEFAULT_HISTORY_WINDOW ?? '6', 10);

export class MemoryService {
  /**
   * Trim conversation history to the last N individual messages.
   * System messages are always preserved.
   *
   * Example with maxMessages=6:
   *   [system, user1, asst1, user2, asst2, user3, asst3, user4, asst4]
   *   → [system, user2, asst2, user3, asst3, user4, asst4]  (last 6 messages)
   *
   * @param messages     - Full conversation history
   * @param maxMessages  - Maximum number of messages to retain (excluding system)
   * @returns            Trimmed messages array (system + last N messages)
   */
  public static getRollingHistory(
    messages: Message[],
    maxMessages = DEFAULT_HISTORY_WINDOW
  ): Message[] {
    const systemMessages = messages.filter((m) => m.role === 'system');
    const nonSystem     = messages.filter((m) => m.role !== 'system');

    if (nonSystem.length <= maxMessages) {
      // Already within limit — return as-is
      return messages;
    }

    const trimmed = nonSystem.slice(-maxMessages);
    return [...systemMessages, ...trimmed];
  }

  /**
   * Count approximate tokens in a messages array.
   * Uses a simple heuristic: 1 token ≈ 4 characters.
   */
  public static estimateTokenCount(messages: Message[]): number {
    const totalChars = messages.reduce((sum, m) => sum + m.content.length, 0);
    return Math.ceil(totalChars / 4);
  }
}
