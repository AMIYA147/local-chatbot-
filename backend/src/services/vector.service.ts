/**
 * VectorService
 * SQLite-backed vector store for chunk embeddings and document metadata.
 * Uses better-sqlite3 for synchronous, high-performance local storage.
 * Implements in-process cosine similarity for nearest-neighbor search.
 */

import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';
import { EmbeddedChunk, RetrievedChunk, DocumentMeta } from '../types/rag.types.js';

dotenv.config();

const DB_PATH = process.env.DB_PATH || './data/2nd_teacher.db';

export class VectorService {
  private static db: Database.Database;

  /**
   * Initialize the SQLite database and create tables if they don't exist.
   * Must be called once at server startup.
   */
  public static initialize(): void {
    const dbDir = path.dirname(DB_PATH);
    if (!fs.existsSync(dbDir)) {
      fs.mkdirSync(dbDir, { recursive: true });
    }

    this.db = new Database(DB_PATH);

    // Enable WAL mode for better concurrent read performance
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS documents (
        id          TEXT    PRIMARY KEY,
        name        TEXT    NOT NULL,
        size        INTEGER NOT NULL,
        page_count  INTEGER NOT NULL DEFAULT 1,
        chunk_count INTEGER NOT NULL DEFAULT 0,
        summary     TEXT,
        created_at  INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS chunks (
        id          TEXT    PRIMARY KEY,
        doc_id      TEXT    NOT NULL,
        doc_name    TEXT    NOT NULL,
        chunk_index INTEGER NOT NULL,
        page_num    INTEGER NOT NULL DEFAULT 1,
        text        TEXT    NOT NULL,
        embedding   TEXT    NOT NULL,
        FOREIGN KEY (doc_id) REFERENCES documents(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_chunks_doc_id ON chunks(doc_id);
    `);

    console.log('[VectorService] SQLite database initialized at:', DB_PATH);
  }

  /**
   * Health check utility to verify database connectivity.
   */
  public static checkHealth(): boolean {
    try {
      if (!this.db) return false;
      const row = this.db.prepare('SELECT 1 as result').get() as { result: number } | undefined;
      return !!row && row.result === 1;
    } catch (e) {
      console.error('[VectorService] Health check failed:', e);
      return false;
    }
  }

  /**
   * Store document metadata in the database.
   */
  public static storeDocument(meta: DocumentMeta & { summary?: string }): void {
    const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO documents (id, name, size, page_count, chunk_count, summary, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      meta.id,
      meta.name,
      meta.size,
      meta.pageCount,
      meta.chunkCount,
      meta.summary ?? null,
      Date.now()
    );
  }

  /**
   * Store all embedded chunks for a document in a single transaction.
   */
  public static storeChunks(chunks: EmbeddedChunk[]): void {
    const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO chunks (id, doc_id, doc_name, chunk_index, page_num, text, embedding)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const insertAll = this.db.transaction((items: EmbeddedChunk[]) => {
      for (const chunk of items) {
        stmt.run(
          chunk.id,
          chunk.docId,
          chunk.docName,
          chunk.chunkIndex,
          chunk.pageNum,
          chunk.text,
          JSON.stringify(chunk.embedding)
        );
      }
    });

    insertAll(chunks);
  }

  /**
   * Update the AI-generated summary for a document.
   */
  public static updateSummary(docId: string, summary: string): void {
    this.db.prepare('UPDATE documents SET summary = ? WHERE id = ?').run(summary, docId);
  }

  /**
   * Perform cosine similarity search across all chunks of a given document.
   * Returns top-K chunks sorted by descending similarity score.
   */
  public static search(queryEmbedding: number[], docId: string, topK = 5): RetrievedChunk[] {
    const rows = this.db
      .prepare('SELECT id, doc_id, doc_name, chunk_index, page_num, text, embedding FROM chunks WHERE doc_id = ?')
      .all(docId) as Array<{
        id: string;
        doc_id: string;
        doc_name: string;
        chunk_index: number;
        page_num: number;
        text: string;
        embedding: string;
      }>;

    if (rows.length === 0) return [];

    const scored: RetrievedChunk[] = rows.map((row) => {
      const embedding = JSON.parse(row.embedding) as number[];
      const score = VectorService.cosineSimilarity(queryEmbedding, embedding);
      return {
        id: row.id,
        docId: row.doc_id,
        docName: row.doc_name,
        chunkIndex: row.chunk_index,
        pageNum: row.page_num,
        text: row.text,
        score
      };
    });

    return scored.sort((a, b) => b.score - a.score).slice(0, topK);
  }

  /**
   * Delete all chunks and metadata for a document.
   */
  public static deleteDocument(docId: string): boolean {
    const deleteChunks = this.db.prepare('DELETE FROM chunks WHERE doc_id = ?');
    const deleteDoc = this.db.prepare('DELETE FROM documents WHERE id = ?');

    const deleteTx = this.db.transaction(() => {
      deleteChunks.run(docId);
      deleteDoc.run(docId);
    });

    deleteTx();
    return true;
  }

  /**
   * List all stored documents (without chunk data or embeddings).
   */
  public static listDocuments(): DocumentMeta[] {
    const rows = this.db
      .prepare('SELECT id, name, size, page_count, chunk_count, summary FROM documents ORDER BY created_at DESC')
      .all() as Array<{
        id: string;
        name: string;
        size: number;
        page_count: number;
        chunk_count: number;
        summary: string | null;
      }>;

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      size: row.size,
      pageCount: row.page_count,
      chunkCount: row.chunk_count,
      summary: row.summary ?? undefined
    }));
  }

  /**
   * Get a single document's metadata.
   */
  public static getDocument(docId: string): DocumentMeta | null {
    const row = this.db
      .prepare('SELECT id, name, size, page_count, chunk_count, summary FROM documents WHERE id = ?')
      .get(docId) as {
        id: string;
        name: string;
        size: number;
        page_count: number;
        chunk_count: number;
        summary: string | null;
      } | undefined;

    if (!row) return null;

    return {
      id: row.id,
      name: row.name,
      size: row.size,
      pageCount: row.page_count,
      chunkCount: row.chunk_count,
      summary: row.summary ?? undefined
    };
  }

  /**
   * Compute cosine similarity between two equal-length vectors.
   */
  private static cosineSimilarity(a: number[], b: number[]): number {
    if (a.length !== b.length || a.length === 0) return 0;
    let dot = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }
    const denom = Math.sqrt(normA) * Math.sqrt(normB);
    return denom === 0 ? 0 : dot / denom;
  }
}
