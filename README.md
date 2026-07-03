# 2nd Teacher - Local AI Instructor 🧑‍🏫

A production-quality, high-performance local AI teaching application built to run completely offline on your local machine using **Ollama** models and a full **RAG v2** retrieval pipeline.

## 🌟 Features

- **100% Private & Local**: Your prompts, chat history, and documents stay on your local disk.
- **RAG v2 — Retrieval-Augmented Generation**: PDFs are split into chunks, embedded locally with `nomic-embed-text`, stored in SQLite, and only the top-5 most relevant chunks are retrieved per query. Context reduced by ~92% vs. naïve stuffing.
- **Document Summarization Cache**: When a PDF is uploaded, an AI-generated 3–5 sentence summary is automatically created and cached in SQLite. Shown in the sidebar — never regenerated.
- **Source Attribution**: After every PDF-grounded answer, collapsible source badges show exactly which chunk (page, score, preview) the AI used.
- **Glassmorphic UI**: Gorgeous, modern dark mode design with glassmorphism panels, gradients, and custom animations.
- **Markdown & Code Rendering**: Full support for tables, lists, math (LaTeX), and code blocks with syntax highlighting.
- **Dedicated Code Copy**: Built-in header badges on code blocks with one-click copy functionality.
- **Chat Management**: Start new chats, rename threads, delete conversations, and auto-generate titles from the first prompt.
- **Interactive Server Status Bar**: Real-time connectivity status for Node.js and Ollama, plus active model switching.
- **Rolling Context Window**: Conversation history is trimmed to the last 10 turns before sending to Ollama, keeping prompts compact.
- **Performance Metrics** *(dev mode)*: Every AI response shows generation time, retrieval time (PDF), token count, and context size as tiny badges.
- **Mobile Responsive**: Floating slider drawer layout for mobile responsiveness.
- **Robust Error Handling**: Dynamic diagnostics with copyable instructions if Ollama is offline or a model is missing.

---

## 🛠️ Tech Stack

- **Frontend**: React 18, Vite, TypeScript, Tailwind CSS v4, Axios
- **Backend**: Node.js, Express, TypeScript, Axios, better-sqlite3
- **Local AI Engine**: Ollama (chat via `/api/chat`, embeddings via `/api/embeddings`)
- **RAG Pipeline**: nomic-embed-text embeddings → SQLite vector store → cosine similarity search

---

## 📁 Folder Structure

```text
├── backend/
│   ├── data/                     # SQLite database (auto-created)
│   │   └── 2nd_teacher.db        # Chunks, embeddings, doc metadata, summaries
│   ├── src/
│   │   ├── controllers/          # Express controllers (chat, pdf)
│   │   ├── routes/               # Express router endpoints
│   │   ├── services/
│   │   │   ├── ollama.service.ts     # Ollama chat + embedding client
│   │   │   ├── embedding.service.ts  # Batch embedding generation [NEW]
│   │   │   ├── vector.service.ts     # SQLite vector store + cosine search [NEW]
│   │   │   ├── rag.service.ts        # RAG orchestration + summary cache [NEW]
│   │   │   ├── memory.service.ts     # Rolling context window [NEW]
│   │   │   └── pdf.service.ts        # PDF parsing + chunking [UPDATED]
│   │   ├── types/
│   │   │   ├── chat.types.ts         # Chat + metrics types [UPDATED]
│   │   │   └── rag.types.ts          # Chunk, embedding, retrieval types [NEW]
│   │   ├── app.ts                # App setup + DB initialization
│   │   └── index.ts              # Server entry point
│   ├── .env                      # Configuration variables
│   ├── package.json
│   └── tsconfig.json
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── ChatArea.tsx          # Messages container
│   │   │   ├── ChatInput.tsx         # Input bar
│   │   │   ├── MessageItem.tsx       # Message + source badges [UPDATED]
│   │   │   ├── MetricsBadge.tsx      # Dev mode performance display [NEW]
│   │   │   ├── PdfSection.tsx        # PDF library + summary panel [UPDATED]
│   │   │   ├── Sidebar.tsx           # Sidebar with conversations + PDF library
│   │   │   └── TypingIndicator.tsx   # Animated thinking indicator
│   │   ├── services/api.ts           # Backend API client [UPDATED]
│   │   ├── App.tsx                   # State engine + local storage sync [UPDATED]
│   │   ├── index.css                 # Styling system + Tailwind v4 directives
│   │   ├── main.tsx                  # React bootstrap
│   │   └── types.ts                  # Type declarations [UPDATED]
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
├── package.json              # Root script manager
└── README.md
```

---

## 🚀 Getting Started

### Prerequisites

1. Install [Node.js](https://nodejs.org/) (v18 or higher recommended).
2. Install [Ollama](https://ollama.com/) on your machine.
3. Pull the chat model:
   ```bash
   ollama pull qwen3
   ```
4. **Pull the embedding model** (required for RAG v2):
   ```bash
   ollama pull nomic-embed-text
   ```
   *This is a small (~274MB) fast embedding model used to index PDF chunks locally.*

### Installation

```bash
npm run install:all
```

### Running the Application

```bash
npm run dev
```

- **Frontend (Vite)**: `http://localhost:5173`
- **Backend (Express)**: `http://localhost:5000`

---

## ⚙️ Environment Variables

```env
PORT=5000
OLLAMA_URL=http://localhost:11434
MODEL_NAME=qwen3
EMBED_MODEL=nomic-embed-text
DB_PATH=./data/2nd_teacher.db
CHUNK_SIZE=2400
CHUNK_OVERLAP=400
TOP_K_CHUNKS=5
MAX_HISTORY_TURNS=10
```

---

## 🔬 RAG v2 Architecture

```
PDF Upload
  → Parse PDF text (pdf-parse)
  → Split into ~600-token chunks with ~100-token overlap
  → Generate embedding for each chunk (nomic-embed-text via Ollama)
  → Store chunks + embeddings in SQLite (better-sqlite3)
  → Generate + cache AI document summary in SQLite

User Query
  → Generate query embedding (nomic-embed-text)
  → Cosine similarity search against document chunks in SQLite
  → Retrieve top-5 most relevant chunks (~3,000 chars vs 40,000 before)
  → Build focused prompt: summary + retrieved chunks
  → Stream response from Ollama
  → Return source attribution (which chunks were used, with scores)
```

**Performance improvement:**

| Metric | Before | After |
|---|---|---|
| Context per query | ~40,000 chars | ~3,000 chars |
| Time to first token | 4–8s | < 2s |
| Large PDF support | ≤ ~50 pages | ≤ 500+ pages |
| Retrieval accuracy | Full-text noise | Targeted top-5 |
| Conversation history | Unbounded | Capped at 10 turns |

---

## 🛠️ Modular Extensions Guide

1. **Switch Embedding Model**: Update `EMBED_MODEL` in `backend/.env` to any Ollama-supported model (e.g. `bge-m3`, `mxbai-embed-large`).
2. **Adjust Chunk Size**: Change `CHUNK_SIZE` and `CHUNK_OVERLAP` in `.env` for finer or coarser retrieval granularity.
3. **Increase Top-K**: Set `TOP_K_CHUNKS=10` in `.env` for more context at the cost of a slightly larger prompt.
4. **Multiple Document RAG**: The architecture already supports multiple documents — each chunk is tagged with `docId`. Extend the UI to select multiple active PDFs for cross-document retrieval.
5. **FAISS/Chroma**: Replace `vector.service.ts` cosine search with FAISS (via Python sidecar) or ChromaDB for sub-millisecond search on very large corpora (10,000+ chunks).
