import { Router } from 'express';
import { ChatController } from '../controllers/chat.controller.js';
import { DiagnosticsController } from '../controllers/diagnostics.controller.js';

const router = Router();

// Route: GET /api/diagnostics - run diagnostic suite
router.get('/diagnostics', DiagnosticsController.handleDiagnostics);

// Route: POST /api/chat - handles generating response from Ollama
router.post('/chat', ChatController.handleChat);

// Route: POST /api/chat/stream - handles streaming response from Ollama
router.post('/chat/stream', ChatController.handleChatStream);

// Route: GET /api/status - check local system and Ollama server status
router.get('/status', ChatController.handleStatus);

// Route: GET /api/models - retrieve installed Ollama models list
router.get('/models', ChatController.handleGetModels);

// Route: POST /api/models/select - switch the active model in memory
router.post('/models/select', ChatController.handleSelectModel);

// Route: DELETE /api/models - delete an installed model
router.delete('/models', ChatController.handleDeleteModel);

export default router;
