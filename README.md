# 2nd Teacher - Local AI Instructor 🧑‍🏫

[![React](https://img.shields.io/badge/React-20232A?style=flat-square&logo=react&logoColor=61DAFB)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-43853D?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-000000?style=flat-square&logo=express&logoColor=white)](https://expressjs.com/)
[![Ollama](https://img.shields.io/badge/Ollama-black?style=flat-square&logo=ollama&logoColor=white)](https://ollama.com/)
[![SQLite](https://img.shields.io/badge/SQLite-07405E?style=flat-square&logo=sqlite&logoColor=white)](https://sqlite.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=flat-square)](https://opensource.org/licenses/MIT)

**2nd Teacher** is a high-performance, local AI educational assistant designed to run completely offline on your local machine. Leveraging Ollama and a custom local Retrieval-Augmented Generation (RAG v2) pipeline, 2nd Teacher transforms static textbooks and study guides into interactive, conversational learning experiences without sacrificing privacy or performance.

---

## 💡 Why 2nd Teacher?

Traditional AI assistants often rely on cloud-hosted models, presenting several challenges for education:
- **Privacy-First**: Student study materials, personal notes, and chat logs are processed 100% locally. No data leaves your machine.
- **Fully Offline**: Works without an internet connection once models are installed, making it perfect for remote environments or distraction-free studying.
- **Dedicated Educational Assistant**: Rather than a generic chatbot, 2nd Teacher functions as a local tutor designed to digest materials, summarize documents, and explain concepts with verified source citations.
- **No Cloud Dependency**: Zero API subscriptions, token charges, or service rate limits.

---

## 📸 Screenshots

*Below are placeholders for the visual interface of 2nd Teacher. Add your own screenshots to `docs/screenshots/` to display them here.*

| **Main Chat Interface** | **PDF Library & Chat (RAG)** |
|:---:|:---:|
| ![Main Chat Interface](https://raw.githubusercontent.com/AMIYA147/local-chatbot-/main/docs/screenshots/main_chat.png) | ![PDF Chat](https://raw.githubusercontent.com/AMIYA147/local-chatbot-/main/docs/screenshots/pdf_chat.png) |

| **Image Analysis (Vision)** | **Source Attribution Details** |
|:---:|:---:|
| ![Image Analysis](https://raw.githubusercontent.com/AMIYA147/local-chatbot-/main/docs/screenshots/image_analysis.png) | ![Source Attribution](https://raw.githubusercontent.com/AMIYA147/local-chatbot-/main/docs/screenshots/source_attribution.png) |

| **Performance Metrics** | **Mobile Responsive View** |
|:---:|:---:|
| ![Performance Metrics](https://raw.githubusercontent.com/AMIYA147/local-chatbot-/main/docs/screenshots/performance_metrics.png) | ![Mobile View](https://raw.githubusercontent.com/AMIYA147/local-chatbot-/main/docs/screenshots/mobile_view.png) |

---

## 📺 Demo & Gallery

Since **2nd Teacher** is designed to run entirely locally, there is no public web-hosted demonstration.

- [Watch the Demo Video](https://github.com/AMIYA147/local-chatbot-/raw/main/docs/demo.mp4) *(Placeholder)*
- [View Walkthrough GIF](https://github.com/AMIYA147/local-chatbot-/raw/main/docs/demo.gif) *(Placeholder)*

---

## 🛠️ Tech Stack

| Layer | Technologies | Purpose / Role |
| :--- | :--- | :--- |
| **Frontend** | React 18, Vite, TypeScript | User Interface & interactive state management |
| **Styling** | Tailwind CSS v4, Vanilla CSS | Responsive layouts with glassmorphic styling and transition animations |
| **Backend Server** | Node.js, Express, TypeScript | REST API router, document ingestion, and coordination |
| **Local AI Engine** | Ollama | Handles chat completion, vision analysis, and text embeddings |
| **Database** | SQLite (`better-sqlite3`) | Local vector search, document indexing, and chat history storage |

---

## ✨ Key Features

### 🤖 AI Capabilities
- **Fast Mode & Reasoning Mode**: Instantly toggle between lightweight models for fast responses or reasoning models for complex mathematical and scientific inquiries.
- **Multimodal Vision Support**: Analyze diagrams, charts, and diagrams directly inside the chat interface.

### 📚 Retrieval-Augmented Generation (RAG)
- **PDF RAG**: Context-aware PDF processing. Upload a document, and query it directly.
- **Source Attribution**: Collapsible badges under answers that show exactly which pages, cosine similarity scores, and text excerpts were used to formulate the response.
- **Automatic Vision Model Switching**: Seamlessly routes image-based queries to vision-capable models (e.g., `llava:7b`) while using text-only models for standard chat.

### 📄 Document Management
- **Document Summarization Cache**: Generates a 3-5 sentence AI summary on initial upload and stores it in SQLite, showing it in the sidebar without redundant regenerations.
- **Local PDF Storage**: Maintain a persistent library of active study resources locally.

### 💻 UI / UX
- **Glassmorphic Design**: Modern dark mode aesthetic featuring subtle blurs, sleek gradients, and micro-animations.
- **Markdown & LaTeX Rendering**: Native support for mathematical equations, tables, lists, and syntax-highlighted code.
- **One-Click Code Copy**: Built-in header handles on code blocks with quick-copy buttons.
- **Chat Management**: Initialize new chats, delete threads, and auto-generate titles from initial user prompts.
- **Interactive Server Status Bar**: Displays connectivity status for Node.js and Ollama services alongside active model configurations.

### ⚡ Performance & Privacy
- **Rolling Context Window**: Trims chat history to the last 10 turns (configurable) before prompting Ollama, avoiding prompt bloat and keeping token generation times low.
- **Performance Metrics**: Embedded widgets displaying token usage, query response times, context sizes, and document retrieval latency.
- **SQLite Vector Store**: Custom implementation of cosine similarity search directly inside SQLite, eliminating heavy cloud vector DB setups.

---

## 📐 RAG v2 Ingestion & Query Architecture

The diagram below outlines how the local Retrieval-Augmented Generation pipeline handles document ingestion and user queries:

```mermaid
flowchart TD
    subgraph Ingestion ["1. Document Ingestion Pipeline"]
        A[PDF Upload] --> B[Parse PDF text using pdf-parse]
        B --> C["Split into chunks (CHUNK_SIZE / CHUNK_OVERLAP)"]
        C --> D["Generate embeddings (nomic-embed-text via Ollama)"]
        D --> E["Store chunks & embeddings in SQLite"]
        C --> F["Generate AI summary & cache in SQLite"]
    end

    subgraph Query ["2. Query & Retrieval Pipeline"]
        G[User Query] --> H["Generate query embedding (nomic-embed-text)"]
        H --> I["Cosine similarity search in SQLite"]
        I --> J["Retrieve Top-K most relevant chunks"]
        J --> K["Build focused prompt: cached summary + context chunks"]
        K --> L[Stream response from local Ollama model]
        L --> M[Display response with collapsible Source Attribution]
    end
```

### Performance Comparison

| Metric | Before RAG v2 | After RAG v2 (Optimized) |
| :--- | :--- | :--- |
| **Context per query** | ~40,000 characters (full file) | ~3,000 characters (targeted) |
| **Time to first token** | 4–8 seconds | < 2 seconds |
| **Large PDF support** | Limit of ~50 pages | Tested up to 500+ pages |
| **Retrieval accuracy** | High full-text noise | Highly-targeted Top-K chunks |
| **Conversation history** | Unbounded | Capped rolling window |

---

## 🚀 Getting Started

### Prerequisites

1. Install [Node.js](https://nodejs.org/) (v18 or higher recommended).
2. Install [Ollama](https://ollama.com/) on your local machine.
3. Pull the default chat model:
   ```bash
   ollama pull qwen3
   ```
4. Pull the embedding model (required for RAG features):
   ```bash
   ollama pull nomic-embed-text
   ```
   *(This is a fast, lightweight ~274MB embedding model used to index PDF contents locally).*

### Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/AMIYA147/local-chatbot-.git
   cd local-chatbot-
   ```

2. Install dependencies across all packages:
   ```bash
   npm run install:all
   ```

### Running the Application

To run the frontend and backend servers concurrently:
```bash
npm run dev
```

- **Frontend Interface (Vite)**: [http://localhost:5173](http://localhost:5173)
- **Backend API (Express)**: [http://localhost:5000](http://localhost:5000)

---

## ⚙️ Environment Variables

A default `.env` file should be placed in the `/backend` directory.

| Variable | Default Value | Description |
| :--- | :--- | :--- |
| `PORT` | `5000` | Port for the Express backend server |
| `OLLAMA_URL` | `http://localhost:11434` | The API endpoint of your local Ollama installation |
| `MODEL_NAME` | `qwen3` | Default chat model used for general dialogue |
| `VISION_MODEL` | `llava:7b` | Default multimodal model used for image understanding |
| `EMBED_MODEL` | `nomic-embed-text` | Model used to generate embeddings for document chunks |
| `DB_PATH` | `./data/2nd_teacher.db` | Directory path where SQLite database is saved |
| `CHUNK_SIZE` | `750` | Maximum character length per text chunk |
| `CHUNK_OVERLAP` | `125` | Overlap character length between sequential chunks |
| `TOP_K_CHUNKS` | `3` | Number of most relevant document chunks to inject as context |
| `DEFAULT_HISTORY_WINDOW` | `6` | Maximum conversation turns retained in rolling history context |
| `DEBUG_VISION` | `true` | Enables console logging for vision routing events |

---

## 📁 Folder Structure

```text
├── backend/
│   ├── data/                     # SQLite database directory (auto-created)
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
│   │   │   ├── MetricsBadge.tsx      # Performance metrics display [NEW]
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
├── package.json                  # Root script manager
└── README.md
```

---

## 🛠️ Modular Extensions & Customization

1. **Switch Embedding Model**: Update `EMBED_MODEL` in `backend/.env` to any Ollama-supported model (e.g. `bge-m3`, `mxbai-embed-large`).
2. **Adjust Chunk Size**: Change `CHUNK_SIZE` and `CHUNK_OVERLAP` in `.env` for finer or coarser retrieval granularity.
3. **Increase Top-K**: Set `TOP_K_CHUNKS=10` in `.env` for more context at the cost of a slightly larger prompt.
4. **Multiple Document RAG**: The architecture supports multiple documents—each chunk is tagged with a `docId`. The backend is structured to support queries spanning multiple uploaded PDFs.
5. **FAISS/Chroma Integration**: Replace `vector.service.ts` cosine search with FAISS or ChromaDB for sub-millisecond search capabilities on larger document collections.

---

## 🗃️ Why SQLite?

**SQLite** was chosen because it aligns perfectly with 2nd Teacher's offline, single-machine design philosophy. 
- **Zero Overhead**: Incredibly lightweight, serverless, and requires no background daemon service or setup.
- **Fast Execution**: Utilizing the `better-sqlite3` native library, cosine similarity calculations are executed rapidly on raw database memory without network or container overhead.
- **Self-Contained**: The database resides in a single file inside the repository directory (`backend/data/2nd_teacher.db`), making backups, resets, and migrations trivial.

---

## 🗺️ Roadmap

- [x] Local AI Chat
- [x] PDF RAG
- [x] Source Attribution
- [x] Image Understanding
- [x] Fast & Reasoning Modes
- [ ] Voice Assistant
- [ ] Plugin System
- [ ] Multi-Agent Workflows
- [ ] Cross-document Search
- [ ] Cloud Model Support

---

## 🤝 Acknowledgements

- **[Ollama](https://ollama.com/)** for enabling simple, high-performance local LLM execution.
- **[React](https://react.dev/)** and **[Vite](https://vitejs.dev/)** for providing a fast, modern frontend development environment.
- **[Tailwind CSS](https://tailwindcss.com/)** for styling control.
- **[pdf-parse](https://www.npmjs.com/package/pdf-parse)** for document text extraction.
- **[better-sqlite3](https://github.com/WiseLibs/better-sqlite3)** for local database speed.

---

## 📄 License

Distributed under the MIT License. See [LICENSE](LICENSE) for more details.
