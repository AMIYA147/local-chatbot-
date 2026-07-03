import { Conversation } from '../types';

const DB_NAME = '2nd_teacher_vision_db';
const DB_VERSION = 2;
const CONV_STORE = 'conversations';
const IMAGE_STORE = 'images';

class IndexedDBService {
  private db: IDBDatabase | null = null;

  private openDB(): Promise<IDBDatabase> {
    if (this.db) return Promise.resolve(this.db);

    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(CONV_STORE)) {
          db.createObjectStore(CONV_STORE, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(IMAGE_STORE)) {
          db.createObjectStore(IMAGE_STORE, { keyPath: 'id' });
        }
      };

      request.onsuccess = () => {
        this.db = request.result;
        resolve(request.result);
      };

      request.onerror = () => {
        reject(request.error);
      };
    });
  }

  // --- Conversations Operations ---

  public async getAllConversations(): Promise<Conversation[]> {
    const db = await this.openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(CONV_STORE, 'readonly');
      const store = transaction.objectStore(CONV_STORE);
      const request = store.getAll();

      request.onsuccess = () => {
        const results = request.result as Conversation[];
        // Sort conversations by creation time (most recent first)
        results.sort((a, b) => b.createdAt - a.createdAt);
        resolve(results || []);
      };

      request.onerror = () => {
        reject(request.error);
      };
    });
  }

  public async saveConversation(conversation: Conversation): Promise<void> {
    const db = await this.openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(CONV_STORE, 'readwrite');
      const store = transaction.objectStore(CONV_STORE);
      const request = store.put(conversation);

      request.onsuccess = () => {
        resolve();
      };

      request.onerror = () => {
        reject(request.error);
      };
    });
  }

  public async deleteConversation(id: string): Promise<void> {
    const db = await this.openDB();
    
    // First, find if the conversation exists to see if there are any associated images to clean up
    let imageIdsToDelete: string[] = [];
    try {
      const conv = await this.getConversation(id);
      if (conv) {
        conv.messages.forEach(m => {
          if (m.imageIds) {
            imageIdsToDelete.push(...m.imageIds);
          }
        });
      }
    } catch (e) {
      console.warn('Could not read conversation details for cleanup:', e);
    }

    // Delete conversation record
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(CONV_STORE, 'readwrite');
      const store = transaction.objectStore(CONV_STORE);
      const request = store.delete(id);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });

    // Clean up orphaned images
    if (imageIdsToDelete.length > 0) {
      for (const imgId of imageIdsToDelete) {
        try {
          await this.deleteImage(imgId);
        } catch (e) {
          console.warn(`Failed to clean up image ${imgId}:`, e);
        }
      }
    }
  }

  private async getConversation(id: string): Promise<Conversation | null> {
    const db = await this.openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(CONV_STORE, 'readonly');
      const store = transaction.objectStore(CONV_STORE);
      const request = store.get(id);

      request.onsuccess = () => {
        resolve((request.result as Conversation) || null);
      };

      request.onerror = () => {
        reject(request.error);
      };
    });
  }

  public async clearConversations(): Promise<void> {
    const db = await this.openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([CONV_STORE, IMAGE_STORE], 'readwrite');
      
      const convStore = transaction.objectStore(CONV_STORE);
      const imageStore = transaction.objectStore(IMAGE_STORE);
      
      convStore.clear();
      imageStore.clear();

      transaction.oncomplete = () => {
        resolve();
      };

      transaction.onerror = () => {
        reject(transaction.error);
      };
    });
  }

  // --- Images Operations ---

  public async saveImage(id: string, data: Blob): Promise<void> {
    const db = await this.openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(IMAGE_STORE, 'readwrite');
      const store = transaction.objectStore(IMAGE_STORE);
      const request = store.put({
        id,
        data,
        createdAt: Date.now()
      });

      request.onsuccess = () => {
        resolve();
      };

      request.onerror = () => {
        reject(request.error);
      };
    });
  }

  public async getImage(id: string): Promise<Blob | null> {
    const db = await this.openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(IMAGE_STORE, 'readonly');
      const store = transaction.objectStore(IMAGE_STORE);
      const request = store.get(id);

      request.onsuccess = () => {
        const result = request.result;
        resolve(result ? (result.data as Blob) : null);
      };

      request.onerror = () => {
        reject(request.error);
      };
    });
  }

  public async deleteImage(id: string): Promise<void> {
    const db = await this.openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(IMAGE_STORE, 'readwrite');
      const store = transaction.objectStore(IMAGE_STORE);
      const request = store.delete(id);

      request.onsuccess = () => {
        resolve();
      };

      request.onerror = () => {
        reject(request.error);
      };
    });
  }
}

export const dbService = new IndexedDBService();
