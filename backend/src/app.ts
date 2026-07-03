import cors               from 'cors';
import express, { Application, Request, Response, NextFunction } from 'express';
import { VectorService }  from './services/vector.service.js';
import chatRoutes         from './routes/chat.routes.js';
import pdfRoutes          from './routes/pdf.routes.js';

// ── Initialize SQLite vector database before any routes are registered ─────
VectorService.initialize();

const app: Application = express();

// ── Middlewares ────────────────────────────────────────────────────────────
app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json({ limit: '10mb' }));

// Simple request logger
app.use((req: Request, _res: Response, next: NextFunction) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// ── Routes ─────────────────────────────────────────────────────────────────
app.use('/api', chatRoutes);
app.use('/api', pdfRoutes);

// Health check
app.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({ status: 'OK', service: '2nd-teacher-backend', rag: 'v2' });
});

// ── Global error handler ───────────────────────────────────────────────────
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[Server] Unhandled Error:', err);
  res.status(500).json({ success: false, error: 'Internal Server Error: ' + err.message });
});

export default app;
